// Pure roster rules: turn Orca workspaces and agents into one character per real bot and one per
// running worker, each with a seat that depends only on identity (never on list order or focus).
import type {
  OccupantActivity,
  OccupantRawState,
  OfficeCounts,
  OfficeOccupant,
  OfficeTeam
} from './protocol'

export type WorkspaceStatusState = 'working' | 'permission' | 'done' | 'active' | 'inactive'

export type WorkspaceListRow = {
  id: string
  kind: 'worktree' | 'folder'
  name: string
  project?: string | null
  projectId?: string | null
  path: string
  branch: string | null
  hostId: string | null
  status?: {
    state: WorkspaceStatusState
    unread: boolean
    terminalCount: number
    lastActivityAt: number | null
  }
}

export type AgentState = 'working' | 'blocked' | 'waiting' | 'done'

export type AgentListRow = {
  terminalId: string | null
  title: string | null
  agent: string | null
  state: AgentState
  stateStartedAt: number
  sessionId?: string | null
  task?: { title: string } | null
}

/** What a bot's own `bot.json` says, when the worker could read it. */
export type BotInfo = { id: string; name: string; agent: string | null }

/** Persistent seat registry: bot key -> pod seat. Workers' desk slots are kept per team. */
export type SeatRegistry = {
  bots: Record<string, number>
  workers: Record<string, Record<string, number>>
}

export type RosterInput = {
  workspaces: WorkspaceListRow[]
  agentsByWorkspace: Map<string, AgentListRow[]>
  /** workspace id -> bot.json contents; missing for folders whose bot.json was unreadable. */
  botInfo: Map<string, BotInfo | null>
  /** Normalized workspace path -> name of the bot that started it (from Orca). */
  workerBots: Map<string, string> | null
  focusedId: string | null
  seats: SeatRegistry
}

export type Roster = {
  occupants: OfficeOccupant[]
  teams: OfficeTeam[]
  counts: OfficeCounts
  seats: SeatRegistry
}

/** Worker desks per pod besides the bot desk. */
export const WORKER_SLOTS_PER_TEAM = 3
/** Worker desks in a pod that has no bot (all four desks are hot desks). */
export const WORKER_SLOTS_PROJECT_TEAM = 4

const BOT_HOME_RE = /[\\/]\.orca[\\/]bots[\\/]([^\\/]+)[\\/]?$/i
const GENERIC_BRANCH_NAMES = new Set(['main', 'master', 'develop', 'dev', 'trunk', 'head'])

export function normalizePath(p: string): string {
  return p.replace(/\\/g, '/').replace(/\/+$/, '').toLowerCase()
}

/** The bot home folder slug (`~/.orca/bots/<slug>`), or null when the path is not a bot home. */
export function botHomeSlug(ws: Pick<WorkspaceListRow, 'kind' | 'path'>): string | null {
  if (ws.kind !== 'folder') return null
  const m = BOT_HOME_RE.exec(ws.path)
  return m ? m[1] : null
}

/**
 * A bot home is a folder under `~/.orca/bots/` that holds a `bot.json`. Group chat folders
 * (`group-*`) have none and are not bots. When bot.json could not be read (remote host), fall back
 * to the folder name.
 */
export function isBotWorkspace(ws: WorkspaceListRow, info: BotInfo | null | undefined): boolean {
  const slug = botHomeSlug(ws)
  if (!slug) return false
  if (info) return true
  if (info === null) return false
  return !slug.toLowerCase().startsWith('group-')
}

export function mapAgentStateToActivity(state: AgentState): OccupantActivity {
  if (state === 'working') return 'working'
  if (state === 'blocked' || state === 'waiting') return 'attention'
  return 'idle'
}

export function mapWorkspaceStateToActivity(state: WorkspaceStatusState | undefined): OccupantActivity {
  if (state === 'working') return 'working'
  if (state === 'permission') return 'attention'
  return 'idle'
}

/** Only workspaces Orca reports as not inactive can hold a running agent; focus plays no part. */
export function shouldQueryAgents(ws: WorkspaceListRow): boolean {
  if (!ws.status) return true
  return ws.status.state !== 'inactive'
}

function activityRank(a: OccupantActivity): number {
  if (a === 'attention') return 0
  if (a === 'working') return 1
  return 2
}

type LiveSummary = {
  activity: OccupantActivity
  rawState: OccupantRawState
  liveAgents: number
  lead: AgentListRow | null
}

/** Summarize a workspace's agents: finished agents never count, a person-needed state wins. */
function summarizeAgents(ws: WorkspaceListRow, agents: AgentListRow[] | undefined): LiveSummary {
  const live = (agents ?? []).filter((a) => a.state !== 'done')
  if (live.length > 0) {
    const lead = [...live].sort((a, b) => {
      const diff = activityRank(mapAgentStateToActivity(a.state)) - activityRank(mapAgentStateToActivity(b.state))
      if (diff !== 0) return diff
      return (b.stateStartedAt ?? 0) - (a.stateStartedAt ?? 0)
    })[0]
    return {
      activity: mapAgentStateToActivity(lead.state),
      rawState: lead.state,
      liveAgents: live.length,
      lead
    }
  }
  const st = ws.status?.state
  const activity = mapWorkspaceStateToActivity(st)
  return {
    activity,
    rawState: (st ?? 'inactive') as OccupantRawState,
    liveAgents: activity === 'idle' ? 0 : 1,
    lead: null
  }
}

function taskTitleOf(lead: AgentListRow | null, wsName: string): string | null {
  if (!lead) return null
  const task = lead.task?.title?.trim()
  if (task) return task
  const title = lead.title?.trim()
  return title && title !== wsName ? title : null
}

function workerDisplayName(ws: WorkspaceListRow): string {
  const name = ws.name.trim()
  if (GENERIC_BRANCH_NAMES.has(name.toLowerCase()) && ws.project) return `${ws.project} · ${name}`
  return name
}

function botKey(ws: WorkspaceListRow, info: BotInfo | null | undefined): string {
  return info?.id ? `bot:${info.id}` : `bot:${ws.id}`
}

/** Give each key the seat it already has; newcomers take the lowest free seat. Gone keys free theirs. */
export function assignSeats(prev: Record<string, number>, keys: string[], limit = Infinity): Record<string, number> {
  const next: Record<string, number> = {}
  const taken = new Set<number>()
  const wanted = new Set(keys)
  for (const key of keys) {
    const seat = prev[key]
    if (typeof seat === 'number' && seat < limit && !taken.has(seat)) {
      next[key] = seat
      taken.add(seat)
    }
  }
  // Remember seats of bots that are absent right now (e.g. a remote host offline) so they come back
  // to the same place; workers pass a finite limit and are forgotten once they stop.
  if (limit === Infinity) {
    for (const [key, seat] of Object.entries(prev)) {
      if (!wanted.has(key) && !taken.has(seat)) {
        next[key] = seat
        taken.add(seat)
      }
    }
  }
  let free = 0
  for (const key of [...keys].sort()) {
    if (key in next) continue
    while (taken.has(free)) free += 1
    if (free >= limit) break
    next[key] = free
    taken.add(free)
  }
  return next
}

export function buildRoster(input: RosterInput): Roster {
  const { workspaces, agentsByWorkspace, botInfo, workerBots, focusedId } = input

  const bots: OfficeOccupant[] = []
  const botTeamByName = new Map<string, string>()
  const botTeams: OfficeTeam[] = []
  const workerRows: Array<{ ws: WorkspaceListRow; summary: LiveSummary; ownerBot: string | null }> = []
  let finishedHidden = 0

  for (const ws of workspaces) {
    const info = botInfo.get(ws.id)
    const agents = agentsByWorkspace.get(ws.id)
    if (botHomeSlug(ws)) {
      if (!isBotWorkspace(ws, info)) continue
      const summary = summarizeAgents(ws, agents)
      const key = botKey(ws, info)
      const name = info?.name?.trim() || ws.name
      const agentKind = summary.lead?.agent ?? info?.agent ?? null
      botTeamByName.set(name.toLowerCase(), key)
      botTeams.push({ id: key, name, kind: 'bot', seat: 0, agentKind, overflow: 0 })
      bots.push({
        id: key,
        workspaceId: ws.id,
        terminalId: summary.lead?.terminalId ?? null,
        name,
        kind: 'bot',
        teamId: key,
        slot: 0,
        ownerBot: null,
        project: ws.project ?? null,
        branch: null,
        agentKind,
        activity: summary.activity,
        rawState: summary.rawState,
        taskTitle: taskTitleOf(summary.lead, ws.name),
        unread: Boolean(ws.status?.unread),
        sinceMs: summary.lead?.stateStartedAt || ws.status?.lastActivityAt || null,
        isFocused: focusedId !== null && ws.id === focusedId,
        liveAgents: summary.liveAgents,
        hostId: ws.hostId ?? null
      })
      continue
    }

    const summary = summarizeAgents(ws, agents)
    if (summary.liveAgents === 0) {
      if ((agents?.length ?? 0) > 0 || ws.status?.state === 'done') finishedHidden += 1
      continue
    }
    const ownerBot = workerBots?.get(normalizePath(ws.path)) ?? null
    workerRows.push({ ws, summary, ownerBot })
  }

  // Bot pods keep their seat across restarts and session switches.
  const botSeats = assignSeats(input.seats.bots, botTeams.map((t) => t.id))
  for (const team of botTeams) team.seat = botSeats[team.id]

  // Workers that no bot claims sit in a project pod after every bot pod, so bots never move.
  const projectTeams = new Map<string, OfficeTeam>()
  const maxBotSeat = Object.values(botSeats).reduce((m, s) => Math.max(m, s), -1)
  const workersByTeam = new Map<string, typeof workerRows>()
  for (const row of workerRows) {
    const teamId = (row.ownerBot && botTeamByName.get(row.ownerBot.toLowerCase())) || `project:${row.ws.project || 'other'}`
    if (teamId.startsWith('project:') && !projectTeams.has(teamId)) {
      projectTeams.set(teamId, {
        id: teamId,
        name: row.ws.project || 'Khác',
        kind: 'project',
        seat: 0,
        agentKind: null,
        overflow: 0
      })
    }
    const list = workersByTeam.get(teamId) ?? []
    list.push(row)
    workersByTeam.set(teamId, list)
  }
  const sortedProjectTeams = [...projectTeams.values()].sort((a, b) => a.name.localeCompare(b.name))
  sortedProjectTeams.forEach((team, i) => {
    team.seat = maxBotSeat + 1 + i
  })

  const teams = [...botTeams, ...sortedProjectTeams].sort((a, b) => a.seat - b.seat)
  const teamById = new Map(teams.map((t) => [t.id, t]))

  const workerSeats: SeatRegistry['workers'] = {}
  const workers: OfficeOccupant[] = []
  for (const [teamId, rows] of workersByTeam) {
    const team = teamById.get(teamId)
    if (!team) continue
    const limit = team.kind === 'bot' ? WORKER_SLOTS_PER_TEAM : WORKER_SLOTS_PROJECT_TEAM
    const keys = rows.map((r) => `worker:${r.ws.id}`)
    const slots = assignSeats(input.seats.workers[teamId] ?? {}, keys, limit)
    workerSeats[teamId] = slots
    for (const row of rows) {
      const id = `worker:${row.ws.id}`
      const slot = slots[id]
      if (slot === undefined) {
        team.overflow += 1
        continue
      }
      workers.push({
        id,
        workspaceId: row.ws.id,
        terminalId: row.summary.lead?.terminalId ?? null,
        name: workerDisplayName(row.ws),
        kind: 'worker',
        teamId,
        slot: team.kind === 'bot' ? slot + 1 : slot,
        ownerBot: row.ownerBot,
        project: row.ws.project ?? null,
        branch: row.ws.branch ?? null,
        agentKind: row.summary.lead?.agent ?? null,
        activity: row.summary.activity,
        rawState: row.summary.rawState,
        taskTitle: taskTitleOf(row.summary.lead, row.ws.name),
        unread: Boolean(row.ws.status?.unread),
        sinceMs: row.summary.lead?.stateStartedAt || row.ws.status?.lastActivityAt || null,
        isFocused: focusedId !== null && row.ws.id === focusedId,
        liveAgents: row.summary.liveAgents,
        hostId: row.ws.hostId ?? null
      })
    }
  }

  // Occupant order follows seats only, so a re-render never reshuffles anyone.
  const seatOf = (o: OfficeOccupant): number => (teamById.get(o.teamId)?.seat ?? 0) * 10 + o.slot
  const occupants = [...bots, ...workers].sort((a, b) => seatOf(a) - seatOf(b))

  return {
    occupants,
    teams,
    counts: computeCounts(occupants, finishedHidden),
    seats: { bots: botSeats, workers: workerSeats }
  }
}

export function computeCounts(occupants: OfficeOccupant[], finishedHidden = 0): OfficeCounts {
  const counts: OfficeCounts = {
    total: occupants.length,
    bots: 0,
    workers: 0,
    working: 0,
    attention: 0,
    idle: 0,
    finishedHidden
  }
  for (const occ of occupants) {
    if (occ.kind === 'bot') counts.bots += 1
    else counts.workers += 1
    if (occ.activity === 'working') counts.working += 1
    else if (occ.activity === 'attention') counts.attention += 1
    else counts.idle += 1
  }
  return counts
}
