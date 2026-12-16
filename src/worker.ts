// Agent Office worker: discovers all Orca bots and worktree agents, handles focus navigation,
// and broadcasts debounced live snapshots when workspaces or agent states change.
import type { OrcaWorkerApi } from 'orca/worker'
import type {
  OccupantActivity,
  OccupantKind,
  OccupantRawState,
  OfficeCounts,
  OfficeFocusInput,
  OfficeFocusResult,
  OfficeOccupant,
  OfficeSnapshot
} from './protocol'

const MAX_AGENT_QUERIES = 24
const AGENT_QUERY_BATCH_SIZE = 6
const DEFAULT_REFRESH_DEBOUNCE_MS = 250

type WorkspaceListRow = {
  id: string
  kind: 'worktree' | 'folder'
  name: string
  project?: string | null
  projectId?: string | null
  path: string
  branch: string | null
  hostId: string | null
  status?: {
    state: 'working' | 'permission' | 'done' | 'active' | 'inactive'
    unread: boolean
    terminalCount: number
    lastActivityAt: number | null
  }
}

type AgentListRow = {
  terminalId: string | null
  title: string | null
  agent: string | null
  state: 'working' | 'blocked' | 'waiting' | 'done'
  stateStartedAt: number
  sessionId?: string | null
  task?: { title: string } | null
}

let activeOrca: OrcaWorkerApi | null = null
let cachedFocusedWorkspaceId: string | null = null
let refreshDebounceMs = DEFAULT_REFRESH_DEBOUNCE_MS
let refreshTimer: ReturnType<typeof setTimeout> | null = null
let refreshInFlight: Promise<void> | null = null
let refreshQueued = false
let disposables: Array<{ dispose(): void }> = []

export function setRefreshDebounceMs(ms: number): void {
  refreshDebounceMs = Math.max(0, ms)
}

export function mapAgentStateToActivity(state: AgentListRow['state']): OccupantActivity {
  if (state === 'working') return 'working'
  if (state === 'blocked' || state === 'waiting') return 'attention'
  return 'idle'
}

export function mapWorkspaceStateToActivity(
  state: NonNullable<WorkspaceListRow['status']>['state'] | undefined
): OccupantActivity {
  if (state === 'working') return 'working'
  if (state === 'permission') return 'attention'
  return 'idle'
}

function classifyWorkspaceKind(ws: WorkspaceListRow): OccupantKind {
  return ws.kind === 'folder' ? 'bot' : 'worker'
}

function workspaceQueryPriority(ws: WorkspaceListRow, focusedId: string | null): number {
  const st = ws.status?.state
  if (st === 'permission') return 0
  if (st === 'working') return 1
  if (ws.id === focusedId) return 2
  if (ws.status?.unread) return 3
  if ((ws.status?.terminalCount ?? 0) > 0) return 4
  if (st === 'done' || st === 'active') return 5
  return 6
}

function shouldQueryWorkspaceAgents(ws: WorkspaceListRow, focusedId: string | null): boolean {
  if (ws.id === focusedId) return true
  if (!ws.status) return true
  if (ws.status.terminalCount > 0) return true
  if (ws.status.unread) return true
  return ws.status.state !== 'inactive'
}

function activitySortRank(activity: OccupantActivity): number {
  if (activity === 'attention') return 0
  if (activity === 'working') return 1
  return 2
}

function sortOccupants(occupants: OfficeOccupant[]): OfficeOccupant[] {
  return [...occupants].sort((a, b) => {
    const actDiff = activitySortRank(a.activity) - activitySortRank(b.activity)
    if (actDiff !== 0) return actDiff
    if (a.kind !== b.kind) return a.kind === 'bot' ? -1 : 1
    const nameDiff = a.name.localeCompare(b.name)
    if (nameDiff !== 0) return nameDiff
    return a.id.localeCompare(b.id)
  })
}

function computeCounts(occupants: OfficeOccupant[]): OfficeCounts {
  let bots = 0
  let workers = 0
  let working = 0
  let attention = 0
  let idle = 0
  for (const occ of occupants) {
    if (occ.kind === 'bot') bots += 1
    else workers += 1
    if (occ.activity === 'working') working += 1
    else if (occ.activity === 'attention') attention += 1
    else idle += 1
  }
  return {
    total: occupants.length,
    bots,
    workers,
    working,
    attention,
    idle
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
  const supportsStatus = orca.api.minor >= 7
  if (supportsStatus) {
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

  // Host API < 1.10 only supports listing agents in the currently focused workspace.
  if (orca.api.minor < 10) {
    if (!focusedId) return result
    try {
      const res = await orca.host.call('agents.list')
      if (res.agents?.length) {
        result.set(focusedId, res.agents)
      }
    } catch {
      // Ignore transient errors.
    }
    return result
  }

  const candidates = workspaces
    .filter((ws) => shouldQueryWorkspaceAgents(ws, focusedId))
    .sort((a, b) => {
      const prioDiff = workspaceQueryPriority(a, focusedId) - workspaceQueryPriority(b, focusedId)
      if (prioDiff !== 0) return prioDiff
      const aTime = a.status?.lastActivityAt ?? 0
      const bTime = b.status?.lastActivityAt ?? 0
      return bTime - aTime
    })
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

function normalizeWorkspaceOccupants(
  ws: WorkspaceListRow,
  agents: AgentListRow[] | undefined,
  focusedId: string | null
): OfficeOccupant[] {
  const kind = classifyWorkspaceKind(ws)
  const isFocused = focusedId !== null && ws.id === focusedId
  const unread = Boolean(ws.status?.unread)
  const terminalCount = ws.status?.terminalCount ?? (agents ? agents.length : 0)

  if (agents && agents.length > 0) {
    const multiple = agents.length > 1
    return agents.map((agent, index) => {
      const cleanTitle = agent.title?.trim() || null
      const taskTitle =
        agent.task?.title?.trim() || (cleanTitle && cleanTitle !== ws.name ? cleanTitle : null)
      const displayName =
        multiple && cleanTitle && cleanTitle !== ws.name
          ? `${ws.name} · ${cleanTitle}`
          : multiple && agent.agent
            ? `${ws.name} (${agent.agent})`
            : ws.name

      return {
        id: `${ws.id}::${agent.terminalId ?? index}`,
        workspaceId: ws.id,
        terminalId: agent.terminalId ?? null,
        name: displayName,
        kind,
        project: ws.project ?? null,
        branch: ws.branch ?? null,
        agentKind: agent.agent ?? null,
        activity: mapAgentStateToActivity(agent.state),
        rawState: agent.state as OccupantRawState,
        taskTitle,
        unread,
        sinceMs:
          typeof agent.stateStartedAt === 'number' && agent.stateStartedAt > 0
            ? agent.stateStartedAt
            : (ws.status?.lastActivityAt ?? null),
        isFocused,
        terminalCount,
        hostId: ws.hostId ?? null
      }
    })
  }

  const rawState: OccupantRawState = ws.status?.state ?? 'inactive'
  return [
    {
      id: ws.id,
      workspaceId: ws.id,
      terminalId: null,
      name: ws.name,
      kind,
      project: ws.project ?? null,
      branch: ws.branch ?? null,
      agentKind: null,
      activity: mapWorkspaceStateToActivity(ws.status?.state),
      rawState,
      taskTitle: null,
      unread,
      sinceMs: ws.status?.lastActivityAt ?? null,
      isFocused,
      terminalCount,
      hostId: ws.hostId ?? null
    }
  ]
}

export async function buildOfficeSnapshot(orca: OrcaWorkerApi): Promise<OfficeSnapshot> {
  const [focusedWorkspaceId, { workspaces, truncated }] = await Promise.all([
    readFocusedWorkspaceId(orca),
    listAllWorkspaces(orca)
  ])

  const agentsByWorkspace = await fetchAgentsForWorkspaces(orca, workspaces, focusedWorkspaceId)

  const occupants: OfficeOccupant[] = []
  for (const ws of workspaces) {
    occupants.push(
      ...normalizeWorkspaceOccupants(ws, agentsByWorkspace.get(ws.id), focusedWorkspaceId)
    )
  }

  const sorted = sortOccupants(occupants)
  return {
    occupants: sorted,
    counts: computeCounts(sorted),
    focusedWorkspaceId,
    truncated,
    generatedAt: Date.now()
  }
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
      orca.log(
        `terminal.focus failed for ${terminalId}, falling back to workspace.open: ${String(err)}`
      )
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
  disposables = []

  disposables.push(
    orca.panels.handle('office.snapshot', async () => {
      return buildOfficeSnapshot(orca)
    })
  )

  disposables.push(
    orca.panels.handle('office.focus', async (input) => {
      return handleFocus(orca, input)
    })
  )

  disposables.push(
    orca.events.on('agent.status.changed', () => {
      scheduleSnapshotBroadcast(orca)
    })
  )

  disposables.push(
    orca.events.on('workspace.created', () => {
      scheduleSnapshotBroadcast(orca)
    })
  )

  disposables.push(
    orca.events.on('workspace.removed', () => {
      scheduleSnapshotBroadcast(orca)
    })
  )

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
