// Agent Office worker tests: one character per bot, workers only while they run and seated with
// the bot that dispatched them, seats that ignore focus and survive restarts, the honor board's
// token figures (a number only when Orca or Antigravity recorded one), click-to-focus and coalesced
// live updates.
import { afterEach, assert, hostError, mockHost, mountWorker, test } from 'orca/testing'
import * as main from './worker'
import type { HonorBoard, OfficeSnapshot } from './protocol'
import { assignSeats } from './office-roster'
import { buildHonorBoard, matchSession, type AgentSession } from './honor-board'
import { decodeGenerationUsage, generationTotal } from './antigravity-usage'

type Ws = {
  id: string
  kind: 'worktree' | 'folder'
  name: string
  project: string | null
  projectId: string | null
  path: string
  branch: string | null
  hostId: string
  status: { state: 'working' | 'permission' | 'done' | 'active' | 'inactive'; unread: boolean; terminalCount: number; lastActivityAt: number }
}

function ws(id: string, name: string, path: string, state: Ws['status']['state'], extra: Partial<Ws> = {}): Ws {
  return {
    id,
    kind: path.includes('/.orca/bots/') ? 'folder' : 'worktree',
    name,
    project: null,
    projectId: null,
    path,
    branch: null,
    hostId: 'local',
    status: { state, unread: false, terminalCount: 1, lastActivityAt: 1000 },
    ...extra
  }
}

function agent(state: 'working' | 'blocked' | 'waiting' | 'done', at: number, title = 'chat') {
  return { terminalId: `t-${title}-${at}`, title, agent: 'claude', state, stateStartedAt: at }
}

const BOTS: Record<string, { id: string; name: string; agent: string } | null> = {
  '/home/u/.orca/bots/qa': { id: 'bot-qa', name: 'QA', agent: 'antigravity' },
  '/home/u/.orca/bots/dev': { id: 'bot-dev', name: 'DEV', agent: 'claude' },
  '/home/u/.orca/bots/group-team-766': null
}

const WORKSPACES = [
  ws('folder:qa', 'QA', '/home/u/.orca/bots/qa', 'done'),
  ws('folder:dev', 'DEV', '/home/u/.orca/bots/dev', 'working'),
  ws('folder:group', 'Team 766', '/home/u/.orca/bots/group-team-766', 'active'),
  ws('wt:qa-audit', 'qa-audit', '/repo/wt/qa-audit', 'working', { project: 'app', branch: 'qa-audit' }),
  ws('wt:old', 'old-fix', '/repo/wt/old-fix', 'done', { project: 'app', branch: 'old-fix' }),
  ws('wt:free', 'free-task', '/repo/wt/free-task', 'working', { project: 'app', branch: 'free-task' })
]

const AGENTS: Record<string, ReturnType<typeof agent>[]> = {
  // Old finished chats in a bot home must not become extra characters.
  'folder:qa': [agent('done', 10, 'a'), agent('done', 20, 'b'), agent('done', 30, 'c')],
  'folder:dev': [agent('working', 40, 'dev'), agent('done', 5, 'old')],
  'folder:group': [agent('working', 50, 'group')],
  'wt:qa-audit': [agent('working', 60, 'audit')],
  'wt:old': [agent('done', 70, 'old')],
  'wt:free': [agent('waiting', 80, 'free')]
}

const LINKS = [
  { path: '/home/u/.orca/bots/qa', displayName: 'QA', bot: 'QA', botHome: true },
  { path: '/repo/wt/qa-audit', displayName: 'qa-audit', bot: 'QA', botHome: false },
  { path: '/repo/wt/old-fix', displayName: 'old-fix', bot: 'DEV', botHome: false }
]

function fakeCli(work: Record<string, unknown[]> = {}) {
  return async (args: string[]): Promise<unknown> => {
    if (args[0] === 'worktree' && args[1] === 'ps') return { worktrees: LINKS }
    if (args[0] === 'bot' && args[1] === 'work') return { items: work[args[args.indexOf('--bot') + 1]] ?? [] }
    throw new Error(`unexpected cli call ${args.join(' ')}`)
  }
}

function officeHost(focused: string, overrides: Record<string, unknown> = {}, storage: Record<string, never> = {}) {
  return mockHost({
    storage,
    results: {
      'workspace.readContext': { workspaceId: focused, branch: '', displayName: focused, terminals: [] },
      'workspace.list': { workspaces: WORKSPACES, truncated: false },
      'agents.list': (params: { workspaceId?: string } | undefined) => ({ agents: AGENTS[params?.workspaceId ?? ''] ?? [] }),
      ...overrides
    }
  })
}

function useFixtures(work?: Record<string, unknown[]>) {
  main.setCliRunner(fakeCli(work))
  main.setBotInfoReader(async (path) => BOTS[path.replace(/\\/g, '/')] ?? undefined)
  main.setAntigravityTokenReader(async () => new Map())
}

// Kanban polling has its own tests; here it stays off so only office pushes are seen.
main.setKanbanPollMs(0)

afterEach(() => {
  main.setRefreshDebounceMs(250)
  main.setCliRunner(null)
  main.setBotInfoReader(undefined)
  main.setAntigravityTokenReader(undefined)
})

test('one character per real bot; group chats and finished workers stay out', async () => {
  useFixtures()
  const worker = await mountWorker(main, { host: officeHost('folder:dev') })
  const snap = (await worker.request('office.snapshot')) as OfficeSnapshot

  const ids = snap.occupants.map((o) => o.id).sort()
  assert.deepEqual(ids, ['bot:bot-dev', 'bot:bot-qa', 'worker:wt:free', 'worker:wt:qa-audit'])
  assert.equal(new Set(ids).size, ids.length)
  assert.equal(snap.counts.bots, 2)
  assert.equal(snap.counts.workers, 2)
  assert.equal(snap.counts.finishedHidden, 1)
  assert.equal(snap.links, 'cli')

  const qa = snap.occupants.find((o) => o.id === 'bot:bot-qa')
  assert.equal(qa?.activity, 'idle')
  assert.equal(qa?.slot, 0)
  const dev = snap.occupants.find((o) => o.id === 'bot:bot-dev')
  assert.equal(dev?.activity, 'working')
  await worker.deactivate()
})

test('a worker sits in the pod of the bot that dispatched it; others get a project pod', async () => {
  useFixtures()
  const worker = await mountWorker(main, { host: officeHost('folder:dev') })
  const snap = (await worker.request('office.snapshot')) as OfficeSnapshot
  const audit = snap.occupants.find((o) => o.id === 'worker:wt:qa-audit')
  assert.equal(audit?.teamId, 'bot:bot-qa')
  assert.equal(audit?.ownerBot, 'QA')
  assert.equal(audit?.slot, 1)
  const free = snap.occupants.find((o) => o.id === 'worker:wt:free')
  assert.equal(free?.teamId, 'project:app')
  assert.equal(free?.activity, 'attention')
  const project = snap.teams.find((t) => t.id === 'project:app')
  const botSeats = snap.teams.filter((t) => t.kind === 'bot').map((t) => t.seat)
  assert.ok(project && project.seat > Math.max(...botSeats))
  await worker.deactivate()
})

test('switching the focused session changes nobody and no seat', async () => {
  useFixtures()
  let focus = 'folder:dev'
  const host = officeHost(focus, {
    'workspace.readContext': () => ({ workspaceId: focus, branch: '', displayName: focus, terminals: [] })
  })
  const first = await mountWorker(main, { host })
  const a = (await first.request('office.snapshot')) as OfficeSnapshot
  focus = 'wt:free'
  await first.emit('workspace.changed', {
    context: { workspaceId: 'wt:free', branch: 'free-task', displayName: 'free-task', terminals: [] }
  })
  const b = (await first.request('office.snapshot')) as OfficeSnapshot
  const seat = (s: OfficeSnapshot) => s.occupants.map((o) => `${o.id}@${o.teamId}#${o.slot}`)
  assert.deepEqual(seat(b), seat(a))
  assert.deepEqual(
    b.teams.map((t) => `${t.id}@${t.seat}`),
    a.teams.map((t) => `${t.id}@${t.seat}`)
  )
  assert.equal(b.occupants.find((o) => o.id === 'worker:wt:free')?.isFocused, true)
  await first.deactivate()
})

test('bot seats are saved and reused after a restart', async () => {
  useFixtures()
  const host = officeHost('folder:dev')
  const first = await mountWorker(main, { host })
  const a = (await first.request('office.snapshot')) as OfficeSnapshot
  await first.deactivate()
  const saved = host.data().storage['agentOffice.seats.v1'] as { bots: Record<string, number> }
  assert.ok(saved && typeof saved.bots['bot:bot-qa'] === 'number')

  // A restart with the saved seats, where the QA bot sorts differently, keeps every pod in place.
  useFixtures()
  const swapped = { bots: { 'bot:bot-qa': 0, 'bot:bot-dev': 1 } }
  const second = await mountWorker(main, { host: officeHost('folder:qa', {}, { 'agentOffice.seats.v1': swapped as never }) })
  const b = (await second.request('office.snapshot')) as OfficeSnapshot
  assert.equal(b.teams.find((t) => t.id === 'bot:bot-qa')?.seat, 0)
  assert.equal(b.teams.find((t) => t.id === 'bot:bot-dev')?.seat, 1)
  assert.ok(a.teams.length > 0)
  await second.deactivate()
})

test('seat assignment keeps existing seats and fills the lowest free one', () => {
  const next = assignSeats({ a: 0, c: 2 }, ['c', 'b', 'd'])
  assert.equal(next.c, 2)
  assert.equal(next.b, 1)
  assert.equal(next.d, 3)
  assert.equal(next.a, 0)
  const limited = assignSeats({}, ['x', 'y', 'z'], 2)
  assert.deepEqual(Object.keys(limited).sort(), ['x', 'y'])
})

test('without the Orca CLI, workers still show but in project pods', async () => {
  main.setCliRunner(null)
  main.setBotInfoReader(async (path) => BOTS[path.replace(/\\/g, '/')] ?? undefined)
  const worker = await mountWorker(main, { host: officeHost('folder:dev') })
  const snap = (await worker.request('office.snapshot')) as OfficeSnapshot
  assert.equal(snap.links, 'none')
  assert.equal(snap.occupants.find((o) => o.id === 'worker:wt:qa-audit')?.teamId, 'project:app')
  await worker.deactivate()
})

const session = (id: string, workspaceId: string | null, title: string, agentName: string, tokens: number, at: number) => ({
  sessionId: id,
  agent: agentName,
  title,
  workspaceId,
  hostId: 'local',
  branch: null,
  createdAt: at,
  updatedAt: at + 100,
  messageCount: 4,
  totalTokens: tokens,
  running: false
})

test('honor board: token counts only where Orca recorded them', async () => {
  useFixtures({
    QA: [
      { id: 'w1', title: 'Audit login flow...', agent: 'antigravity', state: 'completed', workspace: 'qa-audit', startedAt: 1000, pr: null },
      { id: 'w2', title: 'Still going', agent: 'antigravity', state: 'working', workspace: 'qa-audit', startedAt: 2000, pr: null }
    ],
    DEV: [{ id: 'w3', title: 'Fix old bug', agent: 'claude', state: 'completed', workspace: 'old-fix', startedAt: 3000, pr: { number: 7, url: 'https://example.test/pr/7' } }]
  })
  const host = officeHost('folder:dev', {
    'agent.listSessions': {
      sessions: [
        session('s1', 'wt:qa-audit', 'Audit login flow and report', 'antigravity', 0, 1000),
        session('s2', null, 'Fix old bug', 'claude', 120_000, 3000),
        session('s3', 'folder:dev', 'dev chat', 'claude', 30_000, 500),
        session('s4', 'wt:free', 'free work', 'codex', 0, 400)
      ],
      truncated: true
    }
  })
  const worker = await mountWorker(main, { host })
  const board = (await worker.request('office.honors')) as HonorBoard

  assert.equal(board.sources.sessions, 'ok')
  assert.equal(board.sources.work, 'cli')
  assert.equal(board.sources.antigravityTokens, 'local_db')
  assert.equal(board.window.truncated, true)
  // One call for the whole window, not one per workspace.
  assert.equal(host.callsOf('agent.listSessions').length, 1)

  const audit = board.entries.find((e) => e.id === 'work:w1')
  assert.equal(audit?.token.tokens, null)
  assert.equal(audit?.bot, 'QA')
  const fix = board.entries.find((e) => e.id === 'work:w3')
  assert.equal(fix?.token.tokens, 120_000)
  assert.equal(fix?.pr?.number, 7)
  assert.ok(!board.entries.some((e) => e.id === 'work:w2'))

  const qa = board.ranking.find((r) => r.key === 'bot:bot-qa')
  assert.equal(qa?.done, 1)
  assert.equal(qa?.token.tokens, null)
  const dev = board.ranking.find((r) => r.key === 'bot:bot-dev')
  assert.equal(dev?.done, 1)
  assert.equal(dev?.token.tokens, 150_000)
  const free = board.ranking.find((r) => r.key === 'workspace:wt:free')
  assert.equal(free?.kind, 'workspace')
  assert.equal(free?.token.tokens, null)

  const coverage = Object.fromEntries(board.coverage.map((c) => [c.agent, `${c.sessionsWithData}/${c.sessionsTotal}`]))
  assert.deepEqual(coverage, { claude: '2/2', antigravity: '0/1', codex: '0/1' })
  await worker.deactivate()
})

test('honor board says why tokens are missing when history:read is refused', async () => {
  useFixtures()
  const host = officeHost('folder:dev', {
    'agent.listSessions': () => {
      throw hostError('not_permitted', 'history:read not approved')
    }
  })
  const worker = await mountWorker(main, { host })
  const board = (await worker.request('office.honors')) as HonorBoard
  assert.equal(board.sources.sessions, 'not_permitted')
  for (const r of board.ranking) assert.equal(r.token.tokens, null)
  await worker.deactivate()
})

test('a work item matches its session by title, else by start time in the same workspace', () => {
  const s = (id: string, title: string, createdAt: number): AgentSession => ({
    sessionId: id,
    agent: 'claude',
    title,
    workspaceId: 'w',
    createdAt,
    updatedAt: createdAt,
    messageCount: 1,
    totalTokens: 1,
    running: false
  })
  const item = { id: 'i', title: 'Viết test cho module…', agent: null, state: 'completed', workspace: 'w', startedAt: 100_000, pr: null }
  assert.equal(matchSession(item, [s('a', 'other', 0), s('b', 'Viết test cho module thanh toán', 0)])?.sessionId, 'b')
  assert.equal(matchSession({ ...item, title: 'x' }, [s('c', 'y', 100_500), s('d', 'z', 900_000)])?.sessionId, 'c')
  assert.equal(matchSession({ ...item, title: 'x' }, [s('c', 'y', 100_500)], true), null)
  const empty = buildHonorBoard({
    workspaces: [],
    bots: [],
    workerBots: null,
    workItems: null,
    sessions: [],
    sessionsSource: 'ok',
    sessionsTruncated: false,
    antigravitySource: 'not_needed',
    now: 1
  })
  assert.deepEqual(empty.ranking, [])
  assert.equal(empty.sources.work, 'unavailable')
})

test('Antigravity tokens come from its own usage records when Orca has none', async () => {
  useFixtures({
    QA: [{ id: 'w1', title: 'Audit login flow...', agent: 'antigravity', state: 'completed', workspace: 'qa-audit', startedAt: 1000, pr: null }]
  })
  const asked: string[][] = []
  main.setAntigravityTokenReader(async (ids) => {
    asked.push(ids)
    return new Map([['s1', 45_000]])
  })
  const host = officeHost('folder:dev', {
    'agent.listSessions': {
      sessions: [
        session('s1', 'wt:qa-audit', 'Audit login flow and report', 'antigravity', 0, 1000),
        session('s5', 'folder:qa', 'qa chat', 'antigravity', 0, 800),
        session('s6', 'folder:qa', 'qa chat counted by Orca', 'antigravity', 9_000, 700),
        session('s2', null, 'Fix old bug', 'claude', 0, 3000)
      ],
      truncated: false
    }
  })
  const worker = await mountWorker(main, { host })
  const board = (await worker.request('office.honors')) as HonorBoard

  // Only Antigravity sessions Orca left at zero are looked up; Orca's own counts are kept.
  assert.deepEqual(asked, [['s1', 's5']])
  assert.equal(board.sources.antigravityTokens, 'local_db')
  assert.equal(board.entries.find((e) => e.id === 'work:w1')?.token.tokens, 45_000)
  assert.equal(board.ranking.find((r) => r.key === 'bot:bot-qa')?.token.tokens, 54_000)
  const coverage = Object.fromEntries(board.coverage.map((c) => [c.agent, `${c.sessionsWithData}/${c.sessionsTotal}`]))
  assert.deepEqual(coverage, { antigravity: '2/3', claude: '0/1' })
  await worker.deactivate()
})

test('Antigravity tokens stay "no data" when its records cannot be read', async () => {
  useFixtures()
  main.setAntigravityTokenReader(async () => null)
  const host = officeHost('folder:dev', {
    'agent.listSessions': { sessions: [session('s1', 'wt:qa-audit', 'Audit', 'antigravity', 0, 1000)], truncated: false }
  })
  const worker = await mountWorker(main, { host })
  const board = (await worker.request('office.honors')) as HonorBoard
  assert.equal(board.sources.antigravityTokens, 'unavailable')
  for (const r of board.ranking) assert.equal(r.token.tokens, null)
  await worker.deactivate()
})

/** Protobuf encoding helpers for a hand-built `gen_metadata` row. */
function varintBytes(n: number): number[] {
  const out: number[] = []
  while (n >= 0x80) {
    out.push((n % 0x80) | 0x80)
    n = Math.floor(n / 0x80)
  }
  out.push(n)
  return out
}
const pbInt = (field: number, n: number) => [...varintBytes(field * 8), ...varintBytes(n)]
const pbMsg = (field: number, body: number[]) => [...varintBytes(field * 8 + 2), ...varintBytes(body.length), ...body]

test('decodes one Antigravity model call: uncached input + output + cache read', () => {
  const usage = [...pbInt(1, 1525), ...pbInt(2, 2871), ...pbInt(3, 315), ...pbInt(5, 33_493), ...pbInt(6, 24), ...pbInt(9, 128), ...pbInt(10, 187)]
  const meta = [...pbMsg(2, [0x61, 0x62]), 0x1d, 1, 2, 3, 4, ...pbMsg(4, usage), ...pbInt(7, 3_000_000_000)]
  const row = new Uint8Array([...pbMsg(1, meta), ...pbMsg(3, [0x7a])])
  const decoded = decodeGenerationUsage(row)
  assert.deepEqual(decoded, { input: 2871, output: 315, cacheRead: 33_493 })
  assert.equal(generationTotal(decoded!), 36_679)
  assert.equal(decodeGenerationUsage(new Uint8Array(pbMsg(1, pbInt(2, 5)))), null)
  assert.equal(decodeGenerationUsage(new Uint8Array([0x0a, 0x50, 1])), null)
})

test('office.focus prefers terminal.focus and falls back to workspace.open', async () => {
  const host = mockHost({
    results: {
      'terminal.focus': (params: { terminalId: string }) => {
        if (params.terminalId === 't-ok') return { focused: true }
        throw hostError('action_failed', 'terminal closed')
      },
      'workspace.open': { opened: true }
    }
  })
  const worker = await mountWorker(main, { host })
  const ok = await worker.request('office.focus', { workspaceId: 'ws-1', terminalId: 't-ok' })
  assert.deepEqual(ok, { ok: true, method: 'terminal.focus' })
  const fallback = await worker.request('office.focus', { workspaceId: 'ws-2', terminalId: 't-gone' })
  assert.deepEqual(fallback, { ok: true, method: 'workspace.open' })
  assert.deepEqual(host.callsOf('workspace.open')[0], { workspaceId: 'ws-2' })
  const missing = await worker.request('office.focus', { workspaceId: '' })
  assert.equal(missing.ok, false)
  await worker.deactivate()
})

test('bursts of workspace and agent events coalesce into one office.updated', async () => {
  useFixtures()
  let devState: 'working' | 'blocked' = 'working'
  const host = officeHost('folder:dev', {
    'agents.list': (params: { workspaceId?: string } | undefined) => {
      if (params?.workspaceId === 'folder:dev') return { agents: [agent(devState, 40, 'dev')] }
      return { agents: AGENTS[params?.workspaceId ?? ''] ?? [] }
    }
  })
  main.setRefreshDebounceMs(200)
  const worker = await mountWorker(main, { host })

  devState = 'blocked'
  await worker.emit('agent.status.changed', { workspaceId: 'folder:dev', paneKey: 'p', state: 'blocked', receivedAt: 5100 })
  await worker.emit('workspace.created', { workspaceId: 'wt:new', kind: 'worktree', path: '/repo/wt/new', branch: 'new' })
  await worker.emit('workspace.changed', {
    context: { workspaceId: 'folder:qa', branch: '', displayName: 'QA', terminals: [] }
  })
  assert.equal(worker.posts.length, 0)

  await main.flushPendingRefresh()
  assert.equal(worker.posts.length, 1)
  assert.equal(worker.posts[0].event, 'office.updated')
  const payload = worker.posts[0].payload as OfficeSnapshot
  const dev = payload.occupants.find((o) => o.id === 'bot:bot-dev')
  assert.equal(dev?.activity, 'attention')
  assert.equal(dev?.rawState, 'blocked')
  assert.deepEqual(worker.refusals, [])
  await worker.deactivate()
})
