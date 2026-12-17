// Agent Office worker: builds a deduplicated office roster (one character per bot, one per running
// worker), keeps seats stable by identity, serves the honor board and the Kanban of bot items,
// handles click-to-focus, and broadcasts debounced live snapshots when workspaces or agent states
// change. The Kanban is polled from the Orca CLI and shown in the status bar as items needing you.
import type { OrcaWorkerApi } from 'orca/worker'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import type {
  HonorBoard,
  KanbanBoard,
  KanbanItemDetail,
  OfficeFocusInput,
  OfficeFocusResult,
  OfficeSnapshot
} from './protocol'
import {
  botHomeSlug,
  buildRoster,
  isBotWorkspace,
  normalizePath,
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
import { KanbanPoller, boardSignature, mapLimit, parseItemDetail } from './kanban'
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
/** Bot items have no host event, so the Kanban polls the CLI this often. */
const DEFAULT_KANBAN_POLL_MS = 15_000
/** An agent status change pulls the next poll this close, but never sooner than the gap below. */
const KANBAN_EARLY_DELAY_MS = 2_000
const KANBAN_MIN_GAP_MS = 5_000
const KANBAN_FIRST_POLL_MS = 1_500
const KANBAN_DISPATCH_LOOKUPS = 6
export const KANBAN_STATUS_ITEM = 'kanban-needs-you'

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

let kanbanPollMs = DEFAULT_KANBAN_POLL_MS
let kanbanPoller: KanbanPoller | null = null
let kanbanTimer: ReturnType<typeof setTimeout> | null = null
let kanbanDueAt = 0
let kanbanDirty = false
let kanbanLastPollAt = 0
let kanbanSignature: string | null = null
let kanbanStatusText: string | null = null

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

/** How often the Kanban polls; 0 turns automatic polling off (tests drive `pollKanbanNow`). */
export function setKanbanPollMs(ms: number): void {
  kanbanPollMs = Math.max(0, ms)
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

// ---------- Kanban ----------

function kanban(): KanbanPoller {
  if (!kanbanPoller) {
    kanbanPoller = new KanbanPoller({ cli, log: (msg) => activeOrca?.log(msg) })
  }
  return kanbanPoller
}

async function updateKanbanStatusBar(orca: OrcaWorkerApi, board: KanbanBoard): Promise<void> {
  if (!orca.host.has('statusBar.update')) return
  const needs = board.cards.filter((c) => c.column === 'needs_you')
  let update: { id: string; text: string; tone: 'neutral' | 'warning'; tooltip: string }
  if (board.source === 'unavailable') {
    update = {
      id: KANBAN_STATUS_ITEM,
      text: 'Cần bạn: ?',
      tone: 'neutral',
      tooltip: `Agent Office không đọc được item của bot${board.error ? `: ${board.error}` : ''}`
    }
  } else {
    const lines = needs.slice(0, 5).map((c) => `#${c.number} ${c.botName}: ${c.title}`)
    if (needs.length > lines.length) lines.push(`… và ${needs.length - lines.length} item khác`)
    update = {
      id: KANBAN_STATUS_ITEM,
      text: `Cần bạn: ${needs.length}`,
      tone: needs.length > 0 ? 'warning' : 'neutral',
      tooltip: needs.length > 0 ? `Item của bot cần bạn\n${lines.join('\n')}` : 'Không item nào của bot đang cần bạn'
    }
  }
  const key = JSON.stringify(update)
  if (key === kanbanStatusText) return
  try {
    await orca.host.call('statusBar.update', update)
    kanbanStatusText = key
  } catch (err) {
    orca.log(`statusBar.update failed: ${String(err)}`)
  }
}

/** Posts the board to open panels only when it changed, and keeps the status bar in step. */
async function publishKanban(orca: OrcaWorkerApi, board: KanbanBoard): Promise<void> {
  if (activeOrca !== orca) return
  const sig = boardSignature(board)
  if (sig !== kanbanSignature) {
    kanbanSignature = sig
    orca.panels.post('kanban.updated', board)
  }
  await updateKanbanStatusBar(orca, board)
}

/** Reads the board now (joining a read already running) and publishes it. */
export async function pollKanbanNow(): Promise<KanbanBoard | null> {
  const orca = activeOrca
  if (!orca) return null
  const board = await kanban().poll()
  kanbanLastPollAt = Date.now()
  await publishKanban(orca, board)
  return board
}

/** Runs the next poll after `delay`, unless one is already due sooner. */
function scheduleKanbanPoll(orca: OrcaWorkerApi, delay: number): void {
  if (kanbanPollMs === 0 || activeOrca !== orca) return
  const due = Date.now() + delay
  if (kanbanTimer !== null) {
    if (kanbanDueAt <= due) return
    clearTimeout(kanbanTimer)
  }
  kanbanDueAt = due
  kanbanTimer = setTimeout(() => {
    kanbanTimer = null
    void runScheduledKanbanPoll(orca)
  }, delay)
  ;(kanbanTimer as { unref?: () => void }).unref?.()
}

async function runScheduledKanbanPoll(orca: OrcaWorkerApi): Promise<void> {
  kanbanDirty = false
  try {
    await pollKanbanNow()
  } catch (err) {
    orca.log(`Kanban poll failed: ${String(err)}`)
  } finally {
    scheduleKanbanPoll(orca, kanbanDirty ? KANBAN_EARLY_DELAY_MS : kanbanPollMs)
  }
}

/** Agents changing state often means an item moved: poll soon, but not back to back. */
function nudgeKanban(orca: OrcaWorkerApi): void {
  if (kanbanPollMs === 0) return
  if (kanbanPoller?.polling) {
    kanbanDirty = true
    return
  }
  const gap = kanbanLastPollAt + KANBAN_MIN_GAP_MS - Date.now()
  scheduleKanbanPoll(orca, Math.max(KANBAN_EARLY_DELAY_MS, gap))
}

async function getKanbanBoard(orca: OrcaWorkerApi, force: boolean): Promise<KanbanBoard> {
  const current = kanban().current
  if (current && !force) return current
  return (await pollKanbanNow()) ?? kanban().poll()
}

/** `orca orchestration worker-show`: the workspace a dispatched worker ran in, as an Orca workspace id. */
async function resolveDispatchWorkspaces(orca: OrcaWorkerApi, detail: KanbanItemDetail): Promise<void> {
  const run = cli()
  const dispatches = detail.links.filter((l) => l.kind === 'dispatch' && l.ref).slice(0, KANBAN_DISPATCH_LOOKUPS)
  if (!run || dispatches.length === 0) return
  let byPath: Map<string, string>
  try {
    const { workspaces } = await listAllWorkspaces(orca)
    byPath = new Map(workspaces.map((ws) => [normalizePath(ws.path), ws.id]))
  } catch {
    return
  }
  await mapLimit(dispatches, CLI_CONCURRENCY, async (link) => {
    if (link.kind !== 'dispatch' || !link.ref) return
    try {
      const res = (await run(['orchestration', 'worker-show', '--dispatch', link.ref])) as { workspace?: unknown } | null
      const ws = typeof res?.workspace === 'string' ? res.workspace : ''
      // A worktree id is `<repo id>::<path>`; a folder workspace may be its path alone.
      const path = ws.includes('::') ? ws.slice(ws.lastIndexOf('::') + 2) : ws
      if (path) link.workspaceId = byPath.get(normalizePath(path)) ?? null
    } catch {
      // Unknown dispatch (cleaned up, or another computer's): no workspace to open.
    }
  })
}

async function getKanbanItem(orca: OrcaWorkerApi, input: { number: number } | undefined): Promise<KanbanItemDetail> {
  const n = Number(input?.number)
  if (!Number.isInteger(n) || n <= 0) throw new Error('Missing item number')
  const run = cli()
  if (!run) throw new Error('Orca CLI is not available')
  const detail = parseItemDetail(await run(['bot', 'item', 'show', String(n)]), Date.now())
  if (!detail) throw new Error(`Item #${n} could not be read`)
  await resolveDispatchWorkspaces(orca, detail)
  return detail
}

export default function activate(orca: OrcaWorkerApi): void {
  activeOrca = orca
  cachedFocusedWorkspaceId = null
  refreshQueued = false
  seats = null
  honorsCache = null
  disposables = []
  kanbanPoller = null
  kanbanSignature = null
  kanbanStatusText = null
  kanbanDirty = false
  kanbanLastPollAt = 0

  disposables.push(orca.panels.handle('office.snapshot', async () => buildOfficeSnapshot(orca)))
  disposables.push(orca.panels.handle('office.focus', async (input) => handleFocus(orca, input)))
  disposables.push(orca.panels.handle('office.honors', async (input) => getHonors(orca, Boolean(input?.force))))
  disposables.push(orca.panels.handle('kanban.board', async (input) => getKanbanBoard(orca, Boolean(input?.force))))
  disposables.push(orca.panels.handle('kanban.item', async (input) => getKanbanItem(orca, input)))

  disposables.push(
    orca.events.on('agent.status.changed', () => {
      honorsCache = null
      scheduleSnapshotBroadcast(orca)
      nudgeKanban(orca)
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

  // The status bar item keeps this worker running, so the Kanban stays current with no panel open.
  scheduleKanbanPoll(orca, KANBAN_FIRST_POLL_MS)
}

export function deactivate(): void {
  if (refreshTimer !== null) {
    clearTimeout(refreshTimer)
    refreshTimer = null
  }
  if (kanbanTimer !== null) {
    clearTimeout(kanbanTimer)
    kanbanTimer = null
  }
  kanbanPoller = null
  refreshQueued = false
  activeOrca = null
  cachedFocusedWorkspaceId = null
  for (const d of disposables) {
    d.dispose()
  }
  disposables = []
}
