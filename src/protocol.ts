// Shared panel <-> worker contract for Agent Office.
export type OccupantKind = 'bot' | 'worker'
export type OccupantActivity = 'working' | 'attention' | 'idle'
export type OccupantRawState =
  | 'working'
  | 'blocked'
  | 'waiting'
  | 'permission'
  | 'done'
  | 'active'
  | 'inactive'

/** One character in the office: exactly one per real bot, and one per worker workspace while it runs. */
export interface OfficeOccupant {
  /** Stable identity: `bot:<bot id>` or `worker:<workspace id>`. Never derived from list order. */
  id: string
  workspaceId: string
  terminalId: string | null
  name: string
  kind: OccupantKind
  /** Team (pod) the occupant sits in: its own bot's team, or a project team for unassigned workers. */
  teamId: string
  /** Desk slot inside the team pod: 0 is the bot desk, 1.. are worker desks. Stable while it stays. */
  slot: number
  /** Name of the bot that dispatched this worker, when Orca records it. */
  ownerBot: string | null
  project: string | null
  branch: string | null
  agentKind: string | null
  activity: OccupantActivity
  rawState: OccupantRawState
  taskTitle: string | null
  unread: boolean
  sinceMs: number | null
  isFocused: boolean
  /** Agents in this workspace that are working or waiting on a person. */
  liveAgents: number
  hostId: string | null
}

export interface OfficeTeam {
  id: string
  name: string
  kind: 'bot' | 'project'
  /** Pod position in the office; bot teams keep theirs across restarts. */
  seat: number
  agentKind: string | null
  /** Workers that did not fit the pod's desks. */
  overflow: number
}

export interface OfficeCounts {
  total: number
  bots: number
  workers: number
  working: number
  attention: number
  idle: number
  /** Worker workspaces left out because nothing runs in them any more. */
  finishedHidden: number
}

export interface OfficeSnapshot {
  occupants: OfficeOccupant[]
  teams: OfficeTeam[]
  counts: OfficeCounts
  focusedWorkspaceId: string | null
  truncated: boolean
  /** Whether worker -> bot links came from Orca (`cli`) or are unknown (`none`). */
  links: 'cli' | 'none'
  generatedAt: number
}

export interface OfficeFocusInput {
  workspaceId: string
  terminalId?: string | null
}

export interface OfficeFocusResult {
  ok: boolean
  method: 'terminal.focus' | 'workspace.open' | 'none'
  error?: string
}

/** Token figure: a number only when Orca recorded one; otherwise null with the reason. */
export interface TokenFigure {
  tokens: number | null
  /** Sessions that had a recorded token count, out of the sessions counted. */
  sessionsWithData: number
  sessionsTotal: number
}

/** `workspace`: a workspace no bot dispatched (for example the owner's own checkout). */
export type HonorKind = OccupantKind | 'workspace'

export interface HonorEntry {
  id: string
  title: string
  /** Who did the work: the worker workspace name, or the bot when it worked in its own chat. */
  who: string
  whoKind: HonorKind
  bot: string | null
  agent: string | null
  at: number | null
  pr: { number: number; url: string } | null
  token: TokenFigure
}

export interface HonorRank {
  key: string
  name: string
  kind: HonorKind
  agent: string | null
  done: number
  token: TokenFigure
}

export interface AgentTokenCoverage {
  agent: string
  sessionsWithData: number
  sessionsTotal: number
}

export interface HonorBoard {
  generatedAt: number
  entries: HonorEntry[]
  ranking: HonorRank[]
  coverage: AgentTokenCoverage[]
  /** Session history the board read: Orca's most recent sessions, newest first. */
  window: { sessions: number; since: number | null; truncated: boolean }
  sources: {
    /** `agent.listSessions`: `ok`, `unavailable` (older Orca) or `not_permitted` (history:read not approved). */
    sessions: 'ok' | 'unavailable' | 'not_permitted'
    /** Bot work items from the Orca CLI (`orca bot work list`). */
    work: 'cli' | 'unavailable'
    /**
     * Antigravity sessions, for which Orca records no tokens: `local_db` (read from Antigravity's own
     * conversation databases), `unavailable` (those could not be read) or `not_needed`.
     */
    antigravityTokens: 'local_db' | 'unavailable' | 'not_needed'
  }
}

/** Kanban columns, in board order; `done` holds only items closed in the last days. */
export type KanbanColumnId = 'needs_you' | 'planned' | 'in_progress' | 'waiting' | 'done'

export interface KanbanPr {
  number: number
  ref: string | null
  /** Only http(s) URLs; anything else is dropped. */
  url: string | null
  state: string | null
  /** As Orca records it: `pending`, `success`, `failure`… */
  checks: string | null
  review: string | null
  title: string | null
}

export type KanbanLink =
  | { kind: 'pr'; ref: string | null; pr: KanbanPr | null }
  | { kind: 'url'; ref: string | null; url: string | null }
  | {
      kind: 'dispatch'
      ref: string | null
      title: string | null
      state: string | null
      agent: string | null
      /** Subject of the worker's final report. */
      report: string | null
      pr: KanbanPr | null
      /** The Orca workspace the worker ran in, when it could be matched. */
      workspaceId: string | null
    }
  | { kind: 'automation'; ref: string | null; name: string | null; active: boolean }
  | { kind: 'other'; ref: string | null; label: string }

/** One bot item as a card. Read-only: the board never changes an item. */
export interface KanbanCard {
  uid: string
  number: number
  title: string
  /** Orca's status, normalized (`needs_you`, `in_progress`, …). */
  status: string
  column: KanbanColumnId | null
  /** The bot doing the work: the assignee when it is a bot, else the owner. */
  botId: string
  botName: string
  ownerName: string
  assigneeKind: 'bot' | 'owner' | null
  prs: KanbanPr[]
  waitText: string | null
  waitAt: number | null
  hasQuestion: boolean
  /** When the item entered its current status; null when Orca's records do not say. */
  statusSince: number | null
  createdAt: number | null
  updatedAt: number | null
  closedAt: number | null
  lastEventId: string | null
}

export interface KanbanBoard {
  generatedAt: number
  /** `cli`: read from `orca bot item list`; `unavailable`: no bot could be read. */
  source: 'cli' | 'unavailable'
  error: string | null
  /** Bots whose last read failed; their cards are from the read before. */
  failedBots: string[]
  doneWindowMs: number
  cards: KanbanCard[]
  counts: Record<KanbanColumnId, number>
  bots: { id: string; name: string; cards: number; ok: boolean }[]
}

export interface KanbanQuestion {
  context: string | null
  questions: { prompt: string; options: { label: string; detail: string | null }[]; recommended: number | null }[]
}

export interface KanbanEvent {
  id: string
  /** `made`, `status`, `commented`, `linked`, `wait_ended`, `edited`… */
  kind: string
  at: number | null
  /** `bot`, `owner` or `orca`. */
  actor: string | null
  actorBotId: string | null
  from: string | null
  to: string | null
  text: string | null
  images: string[]
}

export interface KanbanItemDetail {
  card: KanbanCard
  description: string | null
  doneMeans: string | null
  closeNote: string | null
  /** The open question for the owner, when the item needs you. */
  question: KanbanQuestion | null
  links: KanbanLink[]
  /** Newest first, at most the last 15. */
  events: KanbanEvent[]
  eventsTotal: number
  fetchedAt: number
}

declare module 'orca' {
  interface PluginRequests {
    /** Fetches the deduplicated office roster: one character per bot, one per running worker. */
    'office.snapshot': { input: { force?: boolean } | undefined; output: OfficeSnapshot }
    /** Focuses a specific agent terminal or opens its workspace in Orca. */
    'office.focus': { input: OfficeFocusInput; output: OfficeFocusResult }
    /** Finished work and token use per bot and worker, from Orca's and Antigravity's own records only. */
    'office.honors': { input: { force?: boolean } | undefined; output: HonorBoard }
    /** The latest Kanban board of bot items; `force` reads the CLI again first. */
    'kanban.board': { input: { force?: boolean } | undefined; output: KanbanBoard }
    /** One item with its activity (`orca bot item show`), read fresh. */
    'kanban.item': { input: { number: number }; output: KanbanItemDetail }
  }
  interface PluginPanelEvents {
    /** Pushed to open Agent Office panels after workspace or agent activity changes. */
    'office.updated': OfficeSnapshot
    /** Pushed when a poll finds the Kanban board changed. */
    'kanban.updated': KanbanBoard
  }
}
