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

export interface OfficeOccupant {
  id: string
  workspaceId: string
  terminalId: string | null
  name: string
  kind: OccupantKind
  project: string | null
  branch: string | null
  agentKind: string | null
  activity: OccupantActivity
  rawState: OccupantRawState
  taskTitle: string | null
  unread: boolean
  sinceMs: number | null
  isFocused: boolean
  terminalCount: number
  hostId: string | null
}

export interface OfficeCounts {
  total: number
  bots: number
  workers: number
  working: number
  attention: number
  idle: number
}

export interface OfficeSnapshot {
  occupants: OfficeOccupant[]
  counts: OfficeCounts
  focusedWorkspaceId: string | null
  truncated: boolean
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

declare module 'orca' {
  interface PluginRequests {
    /** Fetches the normalized list of all Orca bots and worktree agents. */
    'office.snapshot': { input?: { force?: boolean }; output: OfficeSnapshot }
    /** Focuses a specific agent terminal or opens its workspace in Orca. */
    'office.focus': { input: OfficeFocusInput; output: OfficeFocusResult }
  }
  interface PluginPanelEvents {
    /** Pushed to open Agent Office panels after workspace or agent activity changes. */
    'office.updated': OfficeSnapshot
  }
}
