// Kanban tests: reading and merging bot items from the Orca CLI (mocked here), polling that never
// overlaps and only re-reads what changed, panel pushes only on change, the status bar count, and
// the item detail with its open question and the workspace of a dispatched worker.
import { afterEach, assert, mockHost, mountWorker, test } from 'orca/testing'
import * as main from './worker'
import type { KanbanBoard, KanbanItemDetail } from './protocol'
import { DONE_WINDOW_MS, KanbanPoller, parseCard, parseItemDetail, statusSinceFromEvents } from './kanban'

const NOW = Date.now()
const HOUR = 60 * 60_000

type Item = Record<string, unknown>

function item(number: number, status: string, bot: { id: string; name: string }, extra: Item = {}): Item {
  return {
    uid: `uid-${number}`,
    number,
    owner: { botId: bot.id, name: bot.name },
    assignee: { kind: 'bot', botId: bot.id, name: bot.name },
    title: `Item ${number}`,
    status,
    wait: null,
    question: null,
    links: [],
    lastEventId: `e${number}-1`,
    createdAt: NOW - 10 * HOUR,
    updatedAt: NOW - HOUR,
    closedAt: null,
    ...extra
  }
}

const PM = { id: 'bot-pm', name: 'PM' }
const QA = { id: 'bot-qa', name: 'QA' }
const DEV = { id: 'bot-dev', name: 'DEV' }

const PR7 = {
  kind: 'pr',
  ref: 'acme/766#7',
  pr: { shown: true, number: 7, url: 'https://github.com/acme/766/pull/7', state: 'open', checks: 'pending', review: null, title: 'Phase 2' }
}

type Model = {
  bots: { id: string; name: string }[]
  open: Record<string, Item[]>
  done: Record<string, Item[]>
  events: Record<number, unknown[]>
  failBots?: Set<string>
}

function model(): Model {
  return {
    bots: [PM, QA, DEV],
    open: {
      'bot-pm': [
        item(28, 'waiting', PM, { links: [PR7], wait: { text: 'Chờ QA kiểm lại PR #7', at: NOW - 2 * HOUR } }),
        item(55, 'planned', PM)
      ],
      'bot-qa': [item(81, 'in_progress', QA, { links: [PR7] }), item(90, 'needs_you', QA, { title: 'Merge PR #7?' })],
      'bot-dev': []
    },
    done: {
      'bot-dev': [
        item(70, 'done', DEV, { closedAt: NOW - 3 * HOUR }),
        item(12, 'done', DEV, { closedAt: NOW - DONE_WINDOW_MS - HOUR })
      ]
    },
    events: {
      55: [{ id: 'e1', kind: 'made', data: { status: 'planned' }, at: NOW - 9 * HOUR }],
      81: [
        { id: 'e1', kind: 'made', data: { status: 'planned' }, at: NOW - 9 * HOUR },
        { id: 'e2', kind: 'status', data: { from: 'planned', to: 'in_progress' }, at: NOW - 4 * HOUR }
      ],
      90: [
        { id: 'e1', kind: 'made', data: { status: 'in_progress' }, at: NOW - 6 * HOUR },
        {
          id: 'e2',
          kind: 'commented',
          actor: { kind: 'bot', botId: 'bot-qa' },
          data: {
            text: 'PR #7 đạt. Merge chưa?',
            ask: { context: 'PR #7 đạt.', questions: [{ prompt: 'Merge PR #7?', options: [{ label: 'Merge' }, { label: 'Chờ', detail: 'đợi UIUX' }], recommended: 0 }] }
          },
          at: NOW - 30 * 60_000
        },
        { id: 'e3', kind: 'status', data: { from: 'in_progress', to: 'needs_you' }, at: NOW - 30 * 60_000 }
      ]
    }
  }
}

function fakeCli(m: Model) {
  const calls: string[] = []
  const run = async (args: string[]): Promise<unknown> => {
    calls.push(args.join(' '))
    if (args[0] === 'bot' && args[1] === 'list') return { bots: m.bots.map((b) => ({ ...b, agent: 'claude' })) }
    if (args[0] === 'bot' && args[1] === 'item' && args[2] === 'list') {
      const bot = args[args.indexOf('--bot') + 1]
      if (m.failBots?.has(bot)) throw new Error('cli timeout')
      const status = args.includes('--status') ? args[args.indexOf('--status') + 1] : null
      if (status === 'done') return { items: m.done[bot] ?? [], counts: {} }
      const open = m.open[bot] ?? []
      const counts: Record<string, number> = {}
      for (const i of open) counts[String(i.status)] = (counts[String(i.status)] ?? 0) + 1
      if ((m.done[bot] ?? []).length) counts.done = (m.done[bot] ?? []).length
      return { items: open, counts }
    }
    if (args[0] === 'bot' && args[1] === 'item' && args[2] === 'show') {
      const n = Number(args[3])
      const all = [...Object.values(m.open).flat(), ...Object.values(m.done).flat()]
      const found = all.find((i) => i.number === n)
      if (!found) throw new Error(`no item ${n}`)
      return { item: found, events: m.events[n] ?? [] }
    }
    if (args[0] === 'orchestration' && args[1] === 'worker-show') {
      return { dispatchId: args[3], workspace: 'repo-766::D:/orca/workspaces/766/qa-pr7-r2' }
    }
    if (args[0] === 'worktree' && args[1] === 'ps') return { worktrees: [] }
    throw new Error(`unexpected cli call ${args.join(' ')}`)
  }
  return { run, calls }
}

main.setKanbanPollMs(0)

afterEach(() => {
  main.setKanbanPollMs(0)
  main.setCliRunner(null)
})

test('an item row becomes a card in its column, owned by the bot doing the work', () => {
  const card = parseCard(
    item(28, 'needs-you', PM, {
      assignee: { kind: 'bot', botId: 'bot-qa', name: 'QA' },
      links: [PR7, { kind: 'pr', ref: 'x#1', pr: { shown: false, number: 1 } }, { kind: 'url', ref: 'javascript:alert(1)' }],
      question: 'Merge?'
    }),
    PM
  )
  assert.equal(card?.column, 'needs_you')
  assert.equal(card?.botName, 'QA')
  assert.equal(card?.ownerName, 'PM')
  assert.equal(card?.hasQuestion, true)
  assert.deepEqual(card?.prs.map((p) => [p.number, p.checks, p.url]), [[7, 'pending', 'https://github.com/acme/766/pull/7']])
  assert.equal(parseCard(item(1, 'cancelled', PM), PM)?.column, null)
})

test('time in status comes from the last move into that status, else creation', () => {
  const events = [
    { kind: 'made', data: { status: 'planned' }, at: 100 },
    { kind: 'status', data: { from: 'planned', to: 'in_progress' }, at: 200 },
    { kind: 'commented', data: { text: 'x' }, at: 250 },
    { kind: 'status', data: { from: 'waiting', to: 'in_progress' }, at: 300 }
  ]
  assert.equal(statusSinceFromEvents(events, 'in_progress', 50), 300)
  assert.equal(statusSinceFromEvents(events.slice(0, 1), 'planned', 50), 100)
  assert.equal(statusSinceFromEvents([], 'waiting', 50), 50)
})

test('one board from every bot: open items, recent done only, newest first per column', async () => {
  const m = model()
  const cli = fakeCli(m)
  const poller = new KanbanPoller({ cli: () => cli.run })
  const board = await poller.poll()

  assert.equal(board.source, 'cli')
  assert.deepEqual(board.cards.map((c) => [c.number, c.column]), [
    [90, 'needs_you'],
    [55, 'planned'],
    [81, 'in_progress'],
    [28, 'waiting'],
    [70, 'done']
  ])
  assert.deepEqual(board.counts, { needs_you: 1, planned: 1, in_progress: 1, waiting: 1, done: 1 })
  const byNumber = new Map(board.cards.map((c) => [c.number, c]))
  assert.equal(byNumber.get(28)?.statusSince, NOW - 2 * HOUR)
  assert.equal(byNumber.get(81)?.statusSince, NOW - 4 * HOUR)
  assert.equal(byNumber.get(90)?.statusSince, NOW - 30 * 60_000)
  assert.equal(byNumber.get(70)?.statusSince, NOW - 3 * HOUR)
  // Waiting items carry their own time, so only the other open items are shown.
  assert.deepEqual(cli.calls.filter((c) => c.includes('item show')).sort(), ['bot item show 55', 'bot item show 81', 'bot item show 90'])
  // Only DEV has done items, and only its newest page is read.
  assert.deepEqual(cli.calls.filter((c) => c.includes('--status done')), ['bot item list --bot bot-dev --status done --limit 50'])
})

test('a repeat poll re-reads only what changed', async () => {
  const m = model()
  const cli = fakeCli(m)
  const poller = new KanbanPoller({ cli: () => cli.run })
  await poller.poll()
  cli.calls.length = 0

  await poller.poll()
  assert.equal(cli.calls.filter((c) => c.includes('item show')).length, 0)
  assert.equal(cli.calls.filter((c) => c.includes('--status done')).length, 0)
  assert.equal(cli.calls.filter((c) => c.startsWith('bot list')).length, 0)

  // QA closes #81: its open list and done count change, so QA's done page and nothing else is read.
  m.open['bot-qa'] = m.open['bot-qa'].filter((i) => i.number !== 81)
  m.done['bot-qa'] = [item(81, 'done', QA, { closedAt: NOW - 60_000 })]
  m.open['bot-pm'][1] = { ...m.open['bot-pm'][1], lastEventId: 'e55-2', status: 'in_progress' }
  m.events[55] = [{ id: 'e2', kind: 'status', data: { from: 'planned', to: 'in_progress' }, at: NOW - 5 * 60_000 }]
  cli.calls.length = 0
  const board = await poller.poll()
  assert.deepEqual(cli.calls.filter((c) => c.includes('--status done')), ['bot item list --bot bot-qa --status done --limit 50'])
  assert.deepEqual(cli.calls.filter((c) => c.includes('item show')), ['bot item show 55'])
  const moved = board.cards.find((c) => c.number === 55)
  assert.equal(moved?.column, 'in_progress')
  assert.equal(moved?.statusSince, NOW - 5 * 60_000)
  assert.equal(board.cards.find((c) => c.number === 81)?.column, 'done')
})

test('polls never overlap: a second poll joins the one running', async () => {
  const cli = fakeCli(model())
  let release: () => void = () => {}
  const gate = new Promise<void>((resolve) => {
    release = resolve
  })
  const slow = async (args: string[]) => {
    await gate
    return cli.run(args)
  }
  const poller = new KanbanPoller({ cli: () => slow })
  const a = poller.poll()
  const b = poller.poll()
  assert.equal(poller.polling, true)
  release()
  const [ba, bb] = await Promise.all([a, b])
  assert.equal(ba, bb)
  assert.equal(cli.calls.filter((c) => c.startsWith('bot list')).length, 1)
  assert.equal(cli.calls.filter((c) => c === 'bot item list --bot bot-pm --limit 100').length, 1)
  assert.equal(poller.polling, false)
})

test('a bot that fails to read keeps its last cards and is named', async () => {
  const m = model()
  const cli = fakeCli(m)
  const poller = new KanbanPoller({ cli: () => cli.run, log: () => {} })
  await poller.poll()
  m.failBots = new Set(['bot-pm'])
  const board = await poller.poll()
  assert.equal(board.source, 'cli')
  assert.deepEqual(board.failedBots, ['PM'])
  assert.ok(board.cards.some((c) => c.number === 28))
  assert.equal(board.bots.find((b) => b.id === 'bot-pm')?.ok, false)

  m.failBots = new Set(['bot-pm', 'bot-qa', 'bot-dev'])
  const none = await new KanbanPoller({ cli: () => cli.run, log: () => {} }).poll()
  assert.equal(none.source, 'unavailable')
  assert.equal(none.cards.length, 0)
  const noCli = await new KanbanPoller({ cli: () => null }).poll()
  assert.equal(noCli.source, 'unavailable')
})

test('item detail: done-means, the open question from the asking comment, activity newest first', () => {
  const m = model()
  const raw = { item: m.open['bot-qa'][1], events: m.events[90] }
  const detail = parseItemDetail(raw, NOW)
  assert.equal(detail?.card.number, 90)
  assert.equal(detail?.question?.context, 'PR #7 đạt.')
  assert.deepEqual(detail?.question?.questions[0].options, [
    { label: 'Merge', detail: null },
    { label: 'Chờ', detail: 'đợi UIUX' }
  ])
  assert.equal(detail?.question?.questions[0].recommended, 0)
  assert.deepEqual(detail?.events.map((e) => e.id), ['e3', 'e2', 'e1'])
  assert.equal(detail?.events[0].to, 'needs_you')
})

function kanbanHost() {
  return mockHost({
    results: {
      'workspace.list': {
        workspaces: [
          { id: 'wt:qa-pr7', kind: 'worktree', name: 'qa-pr7-r2', path: 'D:\\orca\\workspaces\\766\\qa-pr7-r2', branch: null, hostId: 'local' }
        ],
        truncated: false
      },
      'agents.list': { agents: [] },
      'workspace.readContext': { workspaceId: null, branch: '', displayName: '', terminals: [] }
    }
  })
}

test('the worker pushes the board only when it changed and shows items needing you in the status bar', async () => {
  const m = model()
  const cli = fakeCli(m)
  main.setCliRunner(cli.run)
  const worker = await mountWorker(main, { host: kanbanHost() })

  await main.pollKanbanNow()
  await main.pollKanbanNow()
  const pushes = () => worker.posts.filter((p) => p.event === 'kanban.updated')
  assert.equal(pushes().length, 1)
  type Bar = { id: string; text: string; tone: string; tooltip: string }
  const bars = () => worker.host.callsOf('statusBar.update') as unknown as Bar[]
  assert.equal(bars().length, 1)
  const first = bars()[0]
  assert.deepEqual([first.id, first.text, first.tone], [main.KANBAN_STATUS_ITEM, 'Cần bạn: 1', 'warning'])
  assert.match(first.tooltip, /#90 QA: Merge PR #7\?/)

  m.open['bot-qa'] = m.open['bot-qa'].filter((i) => i.number !== 90)
  await main.pollKanbanNow()
  assert.equal(pushes().length, 2)
  const latest = pushes()[1].payload as KanbanBoard
  assert.equal(latest.counts.needs_you, 0)
  assert.deepEqual([bars()[1].text, bars()[1].tone], ['Cần bạn: 0', 'neutral'])

  const viaRequest = (await worker.request('kanban.board')) as KanbanBoard
  assert.equal(viaRequest.counts.needs_you, 0)
  assert.deepEqual(worker.refusals, [])
  await worker.deactivate()
})

test('item detail maps a dispatched worker to the Orca workspace it ran in', async () => {
  const m = model()
  m.open['bot-qa'][0] = {
    ...m.open['bot-qa'][0],
    links: [PR7, { kind: 'dispatch', ref: 'ctx_f08330244b3c', title: 'QA vòng 2', state: 'completed', agent: 'antigravity', report: { subject: 'CẦN SỬA' } }]
  }
  const cli = fakeCli(m)
  main.setCliRunner(cli.run)
  const worker = await mountWorker(main, { host: kanbanHost() })
  const detail = (await worker.request('kanban.item', { number: 81 })) as KanbanItemDetail
  const dispatch = detail.links.find((l) => l.kind === 'dispatch')
  assert.equal(dispatch?.kind === 'dispatch' ? dispatch.workspaceId : 'none', 'wt:qa-pr7')
  assert.equal(dispatch?.kind === 'dispatch' ? dispatch.report : null, 'CẦN SỬA')
  assert.ok(cli.calls.includes('orchestration worker-show --dispatch ctx_f08330244b3c'))
  assert.deepEqual(worker.refusals, [])
  await worker.deactivate()
})
