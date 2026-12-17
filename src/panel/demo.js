// Demo office for trying the animations without Orca data. Clearly labelled in the UI; the honor
// board never uses it.

const TEAMS = [
  { id: 'bot:demo-lead', name: 'TechLead', kind: 'bot', seat: 0, agentKind: 'claude', overflow: 0 },
  { id: 'bot:demo-dev', name: 'DEV', kind: 'bot', seat: 1, agentKind: 'codex', overflow: 1 },
  { id: 'bot:demo-qa', name: 'QA', kind: 'bot', seat: 2, agentKind: 'claude', overflow: 0 },
  { id: 'bot:demo-ux', name: 'UIUX', kind: 'bot', seat: 3, agentKind: 'antigravity', overflow: 0 },
  { id: 'project:demo-app', name: 'demo-app', kind: 'project', seat: 4, agentKind: null, overflow: 0 }
]

function occ(id, name, kind, teamId, slot, activity, extra = {}) {
  return {
    id,
    workspaceId: `demo-ws-${id}`,
    terminalId: null,
    name,
    kind,
    teamId,
    slot,
    ownerBot: kind === 'worker' && teamId.startsWith('bot:') ? TEAMS.find((t) => t.id === teamId)?.name ?? null : null,
    project: 'demo-app',
    branch: kind === 'worker' ? name : null,
    agentKind: 'claude',
    activity,
    rawState: activity === 'working' ? 'working' : activity === 'attention' ? 'waiting' : 'inactive',
    taskTitle: null,
    unread: false,
    sinceMs: Date.now() - 6 * 60_000,
    isFocused: false,
    liveAgents: kind === 'worker' ? 1 : activity === 'idle' ? 0 : 1,
    hostId: 'local',
    ...extra
  }
}

function counts(occupants, finishedHidden) {
  const c = { total: occupants.length, bots: 0, workers: 0, working: 0, attention: 0, idle: 0, finishedHidden }
  for (const o of occupants) {
    if (o.kind === 'bot') c.bots += 1
    else c.workers += 1
    c[o.activity] += 1
  }
  return c
}

/** step 0..2 rotates a few states so the demo shows arrivals, departures and attention. */
export function createDemoSnapshot(step = 0) {
  const occupants = [
    occ('bot:demo-lead', 'TechLead', 'bot', 'bot:demo-lead', 0, step === 1 ? 'attention' : 'working', { taskTitle: 'Review kiến trúc' }),
    occ('bot:demo-dev', 'DEV', 'bot', 'bot:demo-dev', 0, 'idle'),
    occ('bot:demo-qa', 'QA', 'bot', 'bot:demo-qa', 0, 'idle'),
    occ('bot:demo-ux', 'UIUX', 'bot', 'bot:demo-ux', 0, step === 2 ? 'working' : 'idle'),
    occ('worker:demo-api', 'feat-api-cache', 'worker', 'bot:demo-dev', 1, 'working', { taskTitle: 'Thêm cache cho API' }),
    occ('worker:demo-db', 'fix-migration', 'worker', 'bot:demo-dev', 2, step === 2 ? 'attention' : 'working'),
    occ('worker:demo-e2e', 'qa-e2e-login', 'worker', 'bot:demo-qa', 1, 'working'),
    occ('worker:demo-docs', 'docs-quickstart', 'worker', 'project:demo-app', 0, 'working')
  ]
  if (step !== 1) occupants.push(occ('worker:demo-ui', 'ui-dark-mode', 'worker', 'bot:demo-dev', 3, 'working'))
  if (step === 1) occupants.push(occ('worker:demo-perf', 'perf-render', 'worker', 'bot:demo-qa', 2, 'working'))
  occupants.sort((a, b) => a.teamId.localeCompare(b.teamId) || a.slot - b.slot)
  return {
    occupants,
    teams: TEAMS,
    counts: counts(occupants, step === 1 ? 1 : 0),
    focusedWorkspaceId: null,
    truncated: false,
    links: 'cli',
    generatedAt: Date.now()
  }
}
