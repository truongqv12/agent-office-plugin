// Unit tests for the Agent Office worker: snapshot discovery & normalization,
// bot vs worker grouping, click-to-focus with fallback, and debounced live updates.
import { afterEach, assert, hostError, mockHost, mountWorker, test } from 'orca/testing'
import * as main from './worker'

afterEach(() => {
  main.setRefreshDebounceMs(250)
})

test('normalizes bots and worktree agents with accurate activity mapping and counts', async () => {
  const host = mockHost({
    results: {
      'workspace.readContext': {
        workspaceId: 'ws-bot-arch',
        branch: '',
        displayName: 'Architect',
        terminals: [{ id: 'term-arch', title: 'Architect' }]
      },
      'workspace.list': {
        workspaces: [
          {
            id: 'ws-bot-arch',
            kind: 'folder',
            name: 'Architect',
            project: 'Bots',
            projectId: 'proj-bots',
            path: '/bots/architect',
            branch: null,
            hostId: 'local',
            status: {
              state: 'working',
              unread: false,
              terminalCount: 1,
              lastActivityAt: 1000
            }
          },
          {
            id: 'ws-bot-reviewer',
            kind: 'folder',
            name: 'Reviewer',
            project: 'Bots',
            projectId: 'proj-bots',
            path: '/bots/reviewer',
            branch: null,
            hostId: 'local',
            status: {
              state: 'permission',
              unread: true,
              terminalCount: 1,
              lastActivityAt: 2000
            }
          },
          {
            id: 'ws-wt-feat',
            kind: 'worktree',
            name: 'pixel-office',
            project: 'agent-office',
            projectId: 'proj-ao',
            path: '/worktrees/pixel-office',
            branch: 'feat/pixel-office',
            hostId: 'local',
            status: {
              state: 'working',
              unread: false,
              terminalCount: 2,
              lastActivityAt: 3000
            }
          },
          {
            id: 'ws-wt-blocked',
            kind: 'worktree',
            name: 'fix-auth',
            project: 'web-app',
            projectId: 'proj-web',
            path: '/worktrees/fix-auth',
            branch: 'fix/auth',
            hostId: 'local',
            status: {
              state: 'permission',
              unread: true,
              terminalCount: 0,
              lastActivityAt: 2500
            }
          },
          {
            id: 'ws-wt-idle',
            kind: 'worktree',
            name: 'docs-cleanup',
            project: 'web-app',
            projectId: 'proj-web',
            path: '/worktrees/docs',
            branch: 'docs/cleanup',
            hostId: 'local',
            status: {
              state: 'inactive',
              unread: false,
              terminalCount: 0,
              lastActivityAt: 500
            }
          }
        ],
        truncated: false
      },
      'agents.list': (params: { workspaceId?: string } | undefined) => {
        if (params?.workspaceId === 'ws-bot-arch') {
          return {
            agents: [
              {
                terminalId: 'term-arch',
                title: 'Architect',
                agent: 'antigravity',
                state: 'working',
                stateStartedAt: 1100,
                task: { title: 'Draft architecture spec' }
              }
            ]
          }
        }
        if (params?.workspaceId === 'ws-bot-reviewer') {
          return {
            agents: [
              {
                terminalId: 'term-rev',
                title: 'PR Review',
                agent: 'claude',
                state: 'waiting',
                stateStartedAt: 2100,
                task: { title: 'Confirm merge strategy' }
              }
            ]
          }
        }
        if (params?.workspaceId === 'ws-wt-feat') {
          return {
            agents: [
              {
                terminalId: 'term-feat-1',
                title: 'Canvas',
                agent: 'codex',
                state: 'working',
                stateStartedAt: 3100,
                task: { title: 'Implement sprite animation' }
              },
              {
                terminalId: 'term-feat-2',
                title: 'Tests',
                agent: 'claude',
                state: 'done',
                stateStartedAt: 3200,
                task: null
              }
            ]
          }
        }
        return { agents: [] }
      }
    }
  })

  const worker = await mountWorker(main, { host })
  const snapshot = await worker.request('office.snapshot')

  assert.equal(snapshot.focusedWorkspaceId, 'ws-bot-arch')
  assert.equal(snapshot.truncated, false)
  // 1 arch bot + 1 reviewer bot + 2 agents in ws-wt-feat + 1 blocked worktree + 1 idle worktree = 6
  assert.deepEqual(snapshot.counts, {
    total: 6,
    bots: 2,
    workers: 4,
    working: 2,
    attention: 2,
    idle: 2
  })

  // Attention occupants come first (bot before worker)
  assert.equal(snapshot.occupants[0].name, 'Reviewer')
  assert.equal(snapshot.occupants[0].kind, 'bot')
  assert.equal(snapshot.occupants[0].activity, 'attention')
  assert.equal(snapshot.occupants[0].rawState, 'waiting')
  assert.equal(snapshot.occupants[0].taskTitle, 'Confirm merge strategy')

  assert.equal(snapshot.occupants[1].name, 'fix-auth')
  assert.equal(snapshot.occupants[1].kind, 'worker')
  assert.equal(snapshot.occupants[1].activity, 'attention')
  assert.equal(snapshot.occupants[1].rawState, 'permission')

  // Working occupants next (bot before worker)
  const arch = snapshot.occupants.find((o) => o.workspaceId === 'ws-bot-arch')
  assert.ok(arch)
  assert.equal(arch.kind, 'bot')
  assert.equal(arch.activity, 'working')
  assert.equal(arch.isFocused, true)
  assert.equal(arch.agentKind, 'antigravity')
  assert.equal(arch.taskTitle, 'Draft architecture spec')

  // Multi-agent worktree creates distinct occupants with differentiated names
  const featAgents = snapshot.occupants.filter((o) => o.workspaceId === 'ws-wt-feat')
  assert.equal(featAgents.length, 2)
  assert.ok(featAgents.some((o) => o.name === 'pixel-office · Canvas' && o.activity === 'working'))
  assert.ok(featAgents.some((o) => o.name === 'pixel-office · Tests' && o.activity === 'idle' && o.rawState === 'done'))

  // Inactive workspace with 0 terminals did not trigger an unnecessary agents.list call
  const agentCalls = host.callsOf('agents.list') as Array<{ workspaceId?: string }>
  assert.ok(!agentCalls.some((c) => c?.workspaceId === 'ws-wt-idle'))

  assert.deepEqual(worker.refusals, [])
  await worker.deactivate()
})

test('caps per-workspace agents.list queries at 24 active workspaces', async () => {
  const manyWorkspaces = Array.from({ length: 30 }, (_, i) => ({
    id: `ws-${i}`,
    kind: 'worktree' as const,
    name: `worker-${i}`,
    project: 'big-repo',
    projectId: 'proj-big',
    path: `/wt/${i}`,
    branch: `feat/task-${i}`,
    hostId: 'local',
    status: {
      state: 'working' as const,
      unread: false,
      terminalCount: 1,
      lastActivityAt: 1000 + i
    }
  }))

  const host = mockHost({
    results: {
      'workspace.readContext': null,
      'workspace.list': { workspaces: manyWorkspaces, truncated: false },
      'agents.list': { agents: [] }
    }
  })

  const worker = await mountWorker(main, { host })
  const snapshot = await worker.request('office.snapshot')

  assert.equal(snapshot.counts.total, 30)
  assert.equal(host.callsOf('agents.list').length, 24)
  assert.deepEqual(worker.refusals, [])
  await worker.deactivate()
})

test('office.focus prefers terminal.focus and falls back to workspace.open', async () => {
  const host = mockHost({
    results: {
      'terminal.focus': (params: { terminalId: string }) => {
        if (params.terminalId === 'term-ok') return { focused: true }
        if (params.terminalId === 'term-stale') return { focused: false }
        throw hostError('action_failed', 'terminal closed')
      },
      'workspace.open': { opened: true }
    }
  })

  const worker = await mountWorker(main, { host })

  // 1. Direct terminal focus succeeds
  const res1 = await worker.request('office.focus', {
    workspaceId: 'ws-1',
    terminalId: 'term-ok'
  })
  assert.deepEqual(res1, { ok: true, method: 'terminal.focus' })
  assert.equal(host.callsOf('terminal.focus').length, 1)
  assert.equal(host.callsOf('workspace.open').length, 0)

  // 2. terminal.focus returns focused: false -> falls back to workspace.open
  const res2 = await worker.request('office.focus', {
    workspaceId: 'ws-2',
    terminalId: 'term-stale'
  })
  assert.deepEqual(res2, { ok: true, method: 'workspace.open' })
  assert.deepEqual(host.callsOf('workspace.open')[0], { workspaceId: 'ws-2' })

  // 3. terminal.focus throws -> falls back to workspace.open
  const res3 = await worker.request('office.focus', {
    workspaceId: 'ws-3',
    terminalId: 'term-closed'
  })
  assert.deepEqual(res3, { ok: true, method: 'workspace.open' })
  assert.deepEqual(host.callsOf('workspace.open')[1], { workspaceId: 'ws-3' })

  // 4. No terminalId -> goes straight to workspace.open
  const res4 = await worker.request('office.focus', {
    workspaceId: 'ws-4',
    terminalId: null
  })
  assert.deepEqual(res4, { ok: true, method: 'workspace.open' })
  assert.deepEqual(host.callsOf('workspace.open')[2], { workspaceId: 'ws-4' })

  assert.deepEqual(worker.refusals, [])
  await worker.deactivate()
})

test('live workspace and agent events coalesce and broadcast office.updated snapshots', async () => {
  let agentState: 'working' | 'blocked' = 'working'
  const host = mockHost({
    results: {
      'workspace.readContext': {
        workspaceId: 'ws-bot-1',
        branch: '',
        displayName: 'Helper Bot',
        terminals: [{ id: 't-1', title: 'Helper' }]
      },
      'workspace.list': () => ({
        workspaces: [
          {
            id: 'ws-bot-1',
            kind: 'folder',
            name: 'Helper Bot',
            project: 'Bots',
            projectId: 'bots',
            path: '/bots/helper',
            branch: null,
            hostId: 'local',
            status: {
              state: agentState === 'blocked' ? 'permission' : 'working',
              unread: agentState === 'blocked',
              terminalCount: 1,
              lastActivityAt: 5000
            }
          }
        ],
        truncated: false
      }),
      'agents.list': () => ({
        agents: [
          {
            terminalId: 't-1',
            title: 'Helper',
            agent: 'claude',
            state: agentState,
            stateStartedAt: 5000,
            task: { title: 'Checking PR' }
          }
        ]
      })
    }
  })

  main.setRefreshDebounceMs(200)
  const worker = await mountWorker(main, { host })

  // Burst of multiple events should coalesce into a single broadcast
  agentState = 'blocked'
  await worker.emit('agent.status.changed', {
    workspaceId: 'ws-bot-1',
    paneKey: 'pane-1',
    terminalId: 't-1',
    state: 'blocked',
    receivedAt: 5100
  })
  await worker.emit('workspace.created', {
    workspaceId: 'ws-new',
    kind: 'worktree',
    path: '/wt/new',
    branch: 'feat/new'
  })
  await worker.emit('workspace.changed', {
    context: {
      workspaceId: 'ws-bot-1',
      branch: '',
      displayName: 'Helper Bot',
      terminals: [{ id: 't-1', title: 'Helper' }]
    }
  })

  // Before flush/debounce elapses, nothing has been spammed yet
  assert.equal(worker.posts.length, 0)

  // Flush debounced refresh and verify exactly one coalesced snapshot broadcast
  await main.flushPendingRefresh()
  assert.equal(worker.posts.length, 1)
  assert.equal(worker.posts[0].event, 'office.updated')
  const payload = worker.posts[0].payload as {
    counts: { attention: number; bots: number }
    occupants: Array<{ activity: string; rawState: string }>
  }
  assert.equal(payload.counts.bots, 1)
  assert.equal(payload.counts.attention, 1)
  assert.equal(payload.occupants[0].activity, 'attention')
  assert.equal(payload.occupants[0].rawState, 'blocked')

  assert.deepEqual(worker.refusals, [])
  await worker.deactivate()
})
