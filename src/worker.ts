// Agent Office worker: builds a deduplicated office roster (one character per bot, one per running
// worker), keeps seats stable by identity, serves the honor board, handles click-to-focus, and
// broadcasts debounced live snapshots when workspaces or agent states change.
import type { OrcaWorkerApi } from 'orca/worker'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { HonorBoard, OfficeFocusInput, OfficeFocusResult, OfficeSnapshot } from './protocol'
import {
  botHomeSlug,
  buildRoster,
  isBotWorkspace,
  shouldQueryAgents,
  type AgentListRow,
  type BotInfo,
  type SeatRegistry,
  type WorkspaceListRow
} from './office-roster'
import {
  createCliRunner,
  fetchBotWork,
  fetchWorktreeLinks,
  workerBotsByPath,
  type BotWorkItem,
  type CliRunner
} from './orca-cli'
import { buildHonorBoard, type AgentSession, type HonorBot } from './honor-board'
import { createAntigravityTokenReader, type AntigravityTokenReader } from './antigravity-usage'
export { mapAgentStateToActivity, mapWorkspaceStateToActivity } from './office-roster'

const MAX_AGENT_QUERIES = 40
const AGENT_QUERY_BATCH_SIZE = 8
const DEFAULT_REFRESH_DEBOUNCE_MS = 250
const LINKS_TTL_MS = 20_000
const LINKS_FIRST_WAIT_MS = 4_000
const BOT_INFO_TTL_MS = 5 * 60_000
const HONORS_TTL_MS = 60_000
/** Most sessions `agent.listSessions` returns in one call; reading per workspace is far slower. */
const SESSION_WINDOW = 200
const CLI_CONCURRENCY = 3
const SEATS_STORAGE_KEY = 'agentOffice.seats.v1'

export type BotInfoReader = (botHomePath: string) => Promise<BotInfo | null | undefined>

let activeOrca: OrcaWorkerApi | null = null
let cachedFocusedWorkspaceId: string | null = null
let refreshDebounceMs = DEFAULT_REFRESH_DEBOUNCE_MS
let refreshTimer: ReturnType<typeof setTimeout> | null = null
let refreshInFlight: Promise<void> | null = null
let refreshQueued = false
let disposables: Array<{ dispose(): void }> = []

let cliRunner: CliRunner | null | undefined
let botInfoReader: BotInfoReader = readBotJson
let antigravityReader: AntigravityTokenReader | null = null
const botInfoCache = new Map<string, { at: number; info: BotInfo | null | undefined }>()
let linksCache: { at: number; map: Map<string, string> | null } | null = null
let linksInFlight: Promise<Map<string, string> | null> | null = null
let seats: SeatRegistry | null = null
let honorsCache: { at: number; board: HonorBoard } | null = null
let honorsInFlight: Promise<HonorBoard> | null = null

export function setRefreshDebounceMs(ms: number): void {
  refreshDebounceMs = Math.max(0, ms)
}

/** Tests pass a fake CLI (or null for "no CLI"); undefined restores the real one. */
export function setCliRunner(runner: CliRunner | null | undefined): void {
  cliRunner = runner
  linksCache = null
  linksInFlight = null
  honorsCache = null
}

/** Replaces how Antigravity's own usage records are read; `undefined` restores the default. */
export function setAntigravityTokenReader(reader: AntigravityTokenReader | undefined): void {
  antigravityReader = reader ?? null
}

export function setBotInfoReader(reader: BotInfoReader | undefined): void {
  botInfoReader = reader ?? readBotJson
  botInfoCache.clear()
}

function cli(): CliRunner | null {
  if (cliRunner === undefined) cliRunner = createCliRunner()
  return cliRunner
}

/** null: the folder has no bot.json (a group chat). undefined: unknown (unreadable). */
async function readBotJson(botHomePath: string): Promise<BotInfo | null | undefined> {
  try {
    const raw = JSON.parse(await readFile(join(botHomePath, 'bot.json'), 'utf8')) as Record<string, unknown>
    const id = typeof raw.id === 'string' ? raw.id : ''
    const name = typeof raw.name === 'string' ? raw.name : ''
    if (!id || !name) return undefined
    return { id, name, agent: typeof raw.agent === 'string' ? raw.agent : null }
  } catch (err) {
    return (err as { code?: string } | null)?.code === 'ENOENT' ? null : undefined
  }
}

async function loadBotInfo(workspaces: WorkspaceListRow[]): Promise<Map<string, BotInfo | null>> {
  const result = new Map<string, BotInfo | null>()
  const now = Date.now()
  await Promise.all(
    workspaces.map(async (ws) => {
      if (!botHomeSlug(ws)) return
      // Only this machine's folders can be read; other hosts fall back to the folder name.
      if (ws.hostId && ws.hostId !== 'local') return
      const cached = botInfoCache.get(ws.path)
      let info = cached && now - cached.at < BOT_INFO_TTL_MS ? cached.info : undefined
      if (!cached || now - cached.at >= BOT_INFO_TTL_MS) {
        info = await botInfoReader(ws.path)
        botInfoCache.set(ws.path, { at: now, info })
      }
      if (info !== undefined) result.set(ws.id, info)
    })
  )
  return result
}

async function refreshLinks(): Promise<Map<string, string> | null> {
  const run = cli()
  if (!run) return null
  if (linksInFlight) return linksInFlight
  linksInFlight = (async () => {
    try {
      const map = workerBotsByPath(await fetchWorktreeLinks(run))
      linksCache = { at: Date.now(), map }
      return map
    } catch (err) {
      activeOrca?.log(`orca worktree ps failed; worker -> bot links unknown: ${String(err)}`)
      linksCache = { at: Date.now(), map: linksCache?.map ?? null }
      return linksCache.map
    } finally {
      linksInFlight = null
    }
  })()
  return linksInFlight
}

/** Serve cached links at once; refresh in the background when stale. The first call waits briefly. */
async function workerBotLinks(): Promise<Map<string, string> | null> {
  if (!cli()) return null
  if (!linksCache) {
    const timeout = new Promise<null>((resolve) => setTimeout(() => resolve(null), LINKS_FIRST_WAIT_MS))
    return Promise.race([refreshLinks(), timeout])
  }
  if (Date.now() - linksCache.at > LINKS_TTL_MS) {
    const before = linksCache.map
    void refreshLinks().then((after) => {
      if (activeOrca && !sameLinks(before, after)) scheduleSnapshotBroadcast(activeOrca)
    })
  }
  return linksCache.map
}

function sameLinks(a: Map<string, string> | null, b: Map<string, string> | null): boolean {
  if (!a || !b) return a === b
  if (a.size !== b.size) return false
  for (const [k, v] of a) if (b.get(k) !== v) return false
  return true
}

async function loadSeats(orca: OrcaWorkerApi): Promise<SeatRegistry> {
  if (seats) return seats
  let stored: unknown = null
  try {
    stored = await orca.storage.get(SEATS_STORAGE_KEY)
  } catch {
    // Without storage, seats stay stable for this worker's lifetime only.
  }
  const s = stored as Partial<SeatRegistry> | null
  seats = {
    bots: s?.bots && typeof s.bots === 'object' ? (s.bots as Record<string, number>) : {},
    workers: {}
  }
  return seats
}

async function saveSeats(orca: OrcaWorkerApi, next: SeatRegistry): Promise<void> {
  const changed = JSON.stringify(seats?.bots ?? {}) !== JSON.stringify(next.bots)
  seats = next
  if (!changed) return
  try {
    await orca.storage.set(SEATS_STORAGE_KEY, { bots: next.bots })
  } catch (err) {
    orca.log(`Could not save seats: ${String(err)}`)
  }
}

async function readFocusedWorkspaceId(orca: OrcaWorkerApi): Promise<string | null> {
  if (!orca.host.has('workspace.readContext')) return cachedFocusedWorkspaceId
  try {
    const ctx = await orca.host.call('workspace.readContext')
    cachedFocusedWorkspaceId = ctx?.workspaceId ?? null
  } catch {
    // Keep cached value if context is temporarily unavailable.
  }
  return cachedFocusedWorkspaceId
}

async function listAllWorkspaces(
  orca: OrcaWorkerApi
): Promise<{ workspaces: WorkspaceListRow[]; truncated: boolean }> {
  if (!orca.host.has('workspace.list')) {
    return { workspaces: [], truncated: false }
  }
  if (orca.api.minor >= 7) {
    try {
      const res = await orca.host.call('workspace.list', { includeStatus: true })
      return {
        workspaces: res.workspaces ?? [],
        truncated: Boolean(res.truncated || res.statusTruncated)
      }
    } catch (err) {
      const code = (err as { code?: string } | null)?.code
      if (code !== 'invalid_params') throw err
    }
  }
  const fallback = await orca.host.call('workspace.list')
  return {
    workspaces: fallback.workspaces ?? [],
    truncated: Boolean(fallback.truncated)
  }
}

async function fetchAgentsForWorkspaces(
  orca: OrcaWorkerApi,
  workspaces: WorkspaceListRow[],
  focusedId: string | null
): Promise<Map<string, AgentListRow[]>> {
  const result = new Map<string, AgentListRow[]>()
  if (!orca.host.has('agents.list')) return result

  // Host API < 1.10 only lists agents in the focused workspace.
  if (orca.api.minor < 10) {
    if (!focusedId) return result
    try {
      const res = await orca.host.call('agents.list')
      if (res.agents?.length) result.set(focusedId, res.agents)
    } catch {
      // Ignore transient errors.
    }
    return result
  }

  // The query set depends on workspace status only, sorted by id: switching the focused session
  // must not change who is in the office.
  const candidates = workspaces
    .filter(shouldQueryAgents)
    .sort((a, b) => a.id.localeCompare(b.id))
    .slice(0, MAX_AGENT_QUERIES)

  for (let i = 0; i < candidates.length; i += AGENT_QUERY_BATCH_SIZE) {
    const batch = candidates.slice(i, i + AGENT_QUERY_BATCH_SIZE)
    const settled = await Promise.allSettled(
      batch.map(async (ws) => {
        const res = await orca.host.call('agents.list', { workspaceId: ws.id })
        return { workspaceId: ws.id, agents: res.agents ?? [] }
      })
    )
    for (const item of settled) {
      if (item.status === 'fulfilled' && item.value.agents.length > 0) {
        result.set(item.value.workspaceId, item.value.agents)
      }
    }
  }
  return result
}

export async function buildOfficeSnapshot(orca: OrcaWorkerApi): Promise<OfficeSnapshot> {
  const [focusedWorkspaceId, { workspaces, truncated }, links, seatRegistry] = await Promise.all([
    readFocusedWorkspaceId(orca),
    listAllWorkspaces(orca),
    workerBotLinks(),
    loadSeats(orca)
  ])
  const [agentsByWorkspace, botInfo] = await Promise.all([
    fetchAgentsForWorkspaces(orca, workspaces, focusedWorkspaceId),
    loadBotInfo(workspaces)
  ])

  const roster = buildRoster({
    workspaces,
    agentsByWorkspace,
    botInfo,
    workerBots: links,
    focusedId: focusedWorkspaceId,
    seats: seatRegistry
  })
  await saveSeats(orca, roster.seats)

  return {
    occupants: roster.occupants,
    teams: roster.teams,
    counts: roster.counts,
    focusedWorkspaceId,
    truncated,
    links: links ? 'cli' : 'none',
    generatedAt: Date.now()
  }
}

async function mapLimit<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length)
  let next = 0
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const i = next
      next += 1
      out[i] = await fn(items[i])
    }
  })
  await Promise.all(workers)
  return out
}

/** Orca's most recent sessions across every workspace, newest first, in a single call. */
async function fetchSessions(
  orca: OrcaWorkerApi
): Promise<{ sessions: AgentSession[]; truncated: boolean; source: HonorBoard['sources']['sessions'] }> {
  if (!orca.host.has('agent.listSessions')) return { sessions: [], truncated: false, source: 'unavailable' }
  try {
    const res = await orca.host.call('agent.listSessions', { limit: SESSION_WINDOW })
    return { sessions: res.sessions ?? [], truncated: Boolean(res.truncated), source: 'ok' }
  } catch (err) {
    const code = (err as { code?: string } | null)?.code
    orca.log(`agent.listSessions failed: ${String(err)}`)
    return { sessions: [], truncated: false, source: code === 'not_permitted' ? 'not_permitted' : 'unavailable' }
  }
}

/**
 * Orca records no tokens for Antigravity sessions; fill them from Antigravity's own usage records.
 * Sessions Orca already counted keep Orca's number.
 */
async function fillAntigravityTokens(
  orca: OrcaWorkerApi,
  sessions: AgentSession[]
): Promise<{ sessions: AgentSession[]; source: HonorBoard['sources']['antigravityTokens'] }> {
  const missing = sessions.filter((s) => s.agent.toLowerCase() === 'antigravity' && !(s.totalTokens > 0))
  if (missing.length === 0) return { sessions, source: 'not_needed' }
  const reader =
    antigravityReader ?? createAntigravityTokenReader(process.env.ORCA_USER_DATA_PATH, (msg) => orca.log(msg))
  let tokens: Map<string, number> | null = null
  try {
    tokens = await reader(missing.map((s) => s.sessionId))
  } catch (err) {
    orca.log(`Antigravity usage read failed: ${String(err)}`)
  }
  if (!tokens) return { sessions, source: 'unavailable' }
  const found = tokens
  return {
    sessions: sessions.map((s) => {
      const n = found.get(s.sessionId)
      return n && !(s.totalTokens > 0) ? { ...s, totalTokens: n } : s
    }),
    source: 'local_db'
  }
}

export async function buildHonors(orca: OrcaWorkerApi): Promise<HonorBoard> {
  const { workspaces } = await listAllWorkspaces(orca)
  const [botInfo, links] = await Promise.all([loadBotInfo(workspaces), refreshLinks()])

  const bots: HonorBot[] = []
  for (const ws of workspaces) {
    if (!botHomeSlug(ws)) continue
    const info = botInfo.get(ws.id)
    if (!isBotWorkspace(ws, info)) continue
    bots.push({
      key: info?.id ? `bot:${info.id}` : `bot:${ws.id}`,
      name: info?.name?.trim() || ws.name,
      workspaceId: ws.id,
      agent: info?.agent ?? null
    })
  }

  let workItems: Map<string, BotWorkItem[]> | null = null
  const run = cli()
  if (run && links) {
    workItems = new Map()
    const results = await mapLimit(bots, CLI_CONCURRENCY, async (bot) => {
      try {
        return await fetchBotWork(run, bot.name)
      } catch (err) {
        orca.log(`orca bot work list failed for ${bot.name}: ${String(err)}`)
        return null
      }
    })
    let anyOk = false
    bots.forEach((bot, i) => {
      if (results[i]) {
        anyOk = true
        workItems?.set(bot.name, results[i] as BotWorkItem[])
      }
    })
    if (!anyOk && bots.length > 0) workItems = null
  }

  const fetched = await fetchSessions(orca)
  const { sessions, source: antigravitySource } = await fillAntigravityTokens(orca, fetched.sessions)

  return buildHonorBoard({
    workspaces,
    bots,
    workerBots: links,
    workItems,
    sessions,
    sessionsSource: fetched.source,
    sessionsTruncated: fetched.truncated,
    antigravitySource,
    now: Date.now()
  })
}

async function getHonors(orca: OrcaWorkerApi, force: boolean): Promise<HonorBoard> {
  if (!force && honorsCache && Date.now() - honorsCache.at < HONORS_TTL_MS) return honorsCache.board
  if (honorsInFlight) return honorsInFlight
  honorsInFlight = buildHonors(orca)
    .then((board) => {
      honorsCache = { at: Date.now(), board }
      return board
    })
    .finally(() => {
      honorsInFlight = null
    })
  return honorsInFlight
}

async function handleFocus(
  orca: OrcaWorkerApi,
  input: OfficeFocusInput | undefined
): Promise<OfficeFocusResult> {
  const workspaceId = typeof input?.workspaceId === 'string' ? input.workspaceId.trim() : ''
  const terminalId = typeof input?.terminalId === 'string' ? input.terminalId.trim() : ''

  if (!workspaceId && !terminalId) {
    return { ok: false, method: 'none', error: 'Missing workspaceId or terminalId' }
  }

  if (terminalId && orca.host.has('terminal.focus')) {
    try {
      const res = await orca.host.call('terminal.focus', { terminalId })
      if (res?.focused) {
        return { ok: true, method: 'terminal.focus' }
      }
    } catch (err) {
      orca.log(`terminal.focus failed for ${terminalId}, falling back to workspace.open: ${String(err)}`)
    }
  }

  if (workspaceId && orca.host.has('workspace.open')) {
    try {
      await orca.host.call('workspace.open', { workspaceId })
      return { ok: true, method: 'workspace.open' }
    } catch (err) {
      return { ok: false, method: 'workspace.open', error: String(err) }
    }
  }

  return { ok: false, method: 'none', error: 'No supported focus host method available' }
}

async function broadcastSnapshotNow(orca: OrcaWorkerApi): Promise<void> {
  if (refreshInFlight) {
    refreshQueued = true
    return refreshInFlight
  }

  const run = async (): Promise<void> => {
    try {
      const snapshot = await buildOfficeSnapshot(orca)
      if (activeOrca === orca) {
        orca.panels.post('office.updated', snapshot)
      }
    } catch (err) {
      orca.log(`Failed to refresh Agent Office snapshot: ${String(err)}`)
    } finally {
      refreshInFlight = null
      if (refreshQueued && activeOrca === orca) {
        refreshQueued = false
        await broadcastSnapshotNow(orca)
      }
    }
  }

  refreshInFlight = run()
  return refreshInFlight
}

function scheduleSnapshotBroadcast(orca: OrcaWorkerApi): void {
  if (refreshTimer !== null) {
    clearTimeout(refreshTimer)
    refreshTimer = null
  }
  if (refreshDebounceMs === 0) {
    void broadcastSnapshotNow(orca)
    return
  }
  refreshTimer = setTimeout(() => {
    refreshTimer = null
    if (activeOrca === orca) {
      void broadcastSnapshotNow(orca)
    }
  }, refreshDebounceMs)
}

export async function flushPendingRefresh(): Promise<void> {
  if (refreshTimer !== null) {
    clearTimeout(refreshTimer)
    refreshTimer = null
    if (activeOrca) {
      await broadcastSnapshotNow(activeOrca)
      return
    }
  }
  if (refreshInFlight) {
    await refreshInFlight
  }
}

export default function activate(orca: OrcaWorkerApi): void {
  activeOrca = orca
  cachedFocusedWorkspaceId = null
  refreshQueued = false
  seats = null
  honorsCache = null
  disposables = []

  disposables.push(orca.panels.handle('office.snapshot', async () => buildOfficeSnapshot(orca)))
  disposables.push(orca.panels.handle('office.focus', async (input) => handleFocus(orca, input)))
  disposables.push(orca.panels.handle('office.honors', async (input) => getHonors(orca, Boolean(input?.force))))

  disposables.push(
    orca.events.on('agent.status.changed', () => {
      honorsCache = null
      scheduleSnapshotBroadcast(orca)
    })
  )

  const onWorkspaceSetChanged = (): void => {
    // A new or removed worktree can change which bot a worker belongs to.
    if (linksCache) linksCache.at = 0
    honorsCache = null
    scheduleSnapshotBroadcast(orca)
  }
  disposables.push(orca.events.on('workspace.created', onWorkspaceSetChanged))
  disposables.push(orca.events.on('workspace.removed', onWorkspaceSetChanged))

  disposables.push(
    orca.events.on('workspace.changed', (payload) => {
      cachedFocusedWorkspaceId = payload.context?.workspaceId ?? null
      scheduleSnapshotBroadcast(orca)
    })
  )
}

export function deactivate(): void {
  if (refreshTimer !== null) {
    clearTimeout(refreshTimer)
    refreshTimer = null
  }
  refreshQueued = false
  activeOrca = null
  cachedFocusedWorkspaceId = null
  for (const d of disposables) {
    d.dispose()
  }
  disposables = []
}
