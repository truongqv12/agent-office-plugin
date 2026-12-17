// Pure honor board rules: who finished what, and the tokens recorded for it. A token count is shown
// only when a session has a recorded count (Orca's history, or Antigravity's own usage records);
// otherwise the figure stays null ("no data").
import type { AgentTokenCoverage, HonorBoard, HonorEntry, HonorRank, TokenFigure } from './protocol'
import type { BotWorkItem } from './orca-cli'
import { normalizePath, type WorkspaceListRow } from './office-roster'

export type AgentSession = {
  sessionId: string
  agent: string
  title: string
  workspaceId: string | null
  createdAt: number | null
  updatedAt: number
  messageCount: number
  totalTokens: number
  running: boolean
}

export type HonorBot = { key: string; name: string; workspaceId: string; agent: string | null }

export type HonorInput = {
  workspaces: WorkspaceListRow[]
  bots: HonorBot[]
  /** Normalized worker path -> bot name, or null when Orca's links are unavailable. */
  workerBots: Map<string, string> | null
  /** Bot name -> its work items, or null when the CLI is unavailable. */
  workItems: Map<string, BotWorkItem[]> | null
  /** Orca's most recent sessions, newest first. */
  sessions: AgentSession[]
  sessionsSource: HonorBoard['sources']['sessions']
  /** Orca had more sessions than the board read. */
  sessionsTruncated: boolean
  /** Where Antigravity token counts came from; see `HonorBoard.sources.antigravityTokens`. */
  antigravitySource: HonorBoard['sources']['antigravityTokens']
  now: number
}

const MAX_ENTRIES = 40
const MATCH_WINDOW_MS = 10 * 60 * 1000
const NO_DATA: TokenFigure = { tokens: null, sessionsWithData: 0, sessionsTotal: 0 }

export function tokenFigure(sessions: Iterable<AgentSession>): TokenFigure {
  let sum = 0
  let withData = 0
  let total = 0
  for (const s of sessions) {
    total += 1
    if (s.totalTokens > 0) {
      sum += s.totalTokens
      withData += 1
    }
  }
  return { tokens: withData > 0 ? sum : null, sessionsWithData: withData, sessionsTotal: total }
}

function normTitle(t: string): string {
  return t
    .toLowerCase()
    .replace(/(\.\.\.|…)\s*$/, '')
    .replace(/\s+/g, ' ')
    .trim()
}

/**
 * The session that ran a work item: same title (Orca names the session after it), else, unless
 * `titleOnly`, the session that started closest to the item.
 */
export function matchSession(item: BotWorkItem, sessions: AgentSession[], titleOnly = false): AgentSession | null {
  const want = normTitle(item.title)
  if (want) {
    const byTitle = sessions.find((s) => {
      const got = normTitle(s.title)
      return got.length > 0 && (got.startsWith(want) || want.startsWith(got))
    })
    if (byTitle) return byTitle
  }
  if (titleOnly || item.startedAt === null) return null
  let best: AgentSession | null = null
  let bestGap = Infinity
  for (const s of sessions) {
    if (s.createdAt === null) continue
    const gap = Math.abs(s.createdAt - item.startedAt)
    if (gap <= MATCH_WINDOW_MS && gap < bestGap) {
      best = s
      bestGap = gap
    }
  }
  return best
}

function displayName(ws: WorkspaceListRow): string {
  const generic = /^(main|master|develop|dev|trunk|head)$/i.test(ws.name)
  return generic && ws.project ? `${ws.project} · ${ws.name}` : ws.name
}

export function buildHonorBoard(input: HonorInput): HonorBoard {
  const { workspaces, bots, workerBots, workItems, sessions } = input
  const botHomeIds = new Set(bots.map((b) => b.workspaceId))
  const knownIds = new Set(workspaces.map((w) => w.id))
  const sessionsByWs = new Map<string, AgentSession[]>()
  // Sessions whose workspace is gone: worker worktrees are removed once their work is merged.
  const orphans: AgentSession[] = []
  for (const s of sessions) {
    if (!s.workspaceId || !knownIds.has(s.workspaceId)) {
      orphans.push(s)
      continue
    }
    const list = sessionsByWs.get(s.workspaceId) ?? []
    list.push(s)
    sessionsByWs.set(s.workspaceId, list)
  }

  const botOfWorkspace = new Map<string, string>()
  if (workerBots) {
    for (const ws of workspaces) {
      const bot = workerBots.get(normalizePath(ws.path))
      if (bot && !botHomeIds.has(ws.id)) botOfWorkspace.set(ws.id, bot)
    }
  }

  // Sessions whose tokens count for a bot: its own chat plus the workers it dispatched.
  const botSessions = new Map<string, Set<AgentSession>>()
  for (const bot of bots) {
    const set = new Set<AgentSession>(sessionsByWs.get(bot.workspaceId) ?? [])
    for (const [wsId, name] of botOfWorkspace) {
      if (name.toLowerCase() !== bot.name.toLowerCase()) continue
      for (const s of sessionsByWs.get(wsId) ?? []) set.add(s)
    }
    botSessions.set(bot.key, set)
  }

  const entries: HonorEntry[] = []
  const doneByBot = new Map<string, number>()

  // Work a bot handed out and Orca marked completed.
  if (workItems) {
    for (const bot of bots) {
      for (const item of workItems.get(bot.name) ?? []) {
        if (item.state !== 'completed') continue
        doneByBot.set(bot.key, (doneByBot.get(bot.key) ?? 0) + 1)
        const candidates = workspaces.filter((ws) => ws.name === item.workspace && !botHomeIds.has(ws.id))
        const ws =
          candidates.find((c) => botOfWorkspace.get(c.id)?.toLowerCase() === bot.name.toLowerCase()) ??
          candidates[0] ??
          null
        const match =
          (ws ? matchSession(item, sessionsByWs.get(ws.id) ?? []) : null) ?? matchSession(item, orphans, true)
        if (match) botSessions.get(bot.key)?.add(match)
        entries.push({
          id: `work:${item.id}`,
          title: item.title,
          who: ws ? displayName(ws) : (item.workspace ?? bot.name),
          whoKind: item.workspace ? 'worker' : 'bot',
          bot: bot.name,
          agent: item.agent ?? match?.agent ?? null,
          at: match?.updatedAt ?? item.startedAt,
          pr: item.pr,
          token: match ? tokenFigure([match]) : NO_DATA
        })
      }
    }
  }

  // Finished sessions in workspaces whose bot work is not listed, or that no bot dispatched.
  const rankedOthers: HonorRank[] = []
  for (const ws of workspaces) {
    if (botHomeIds.has(ws.id)) continue
    if (workItems && botOfWorkspace.has(ws.id)) continue
    const list = sessionsByWs.get(ws.id) ?? []
    if (list.length === 0) continue
    const finished = list.filter((s) => !s.running)
    const who = displayName(ws)
    const kind = botOfWorkspace.has(ws.id) ? 'worker' : 'workspace'
    // Recent work lists what bots and their workers finished; other workspaces only rank.
    for (const s of kind === 'worker' ? finished : []) {
      entries.push({
        id: `session:${s.sessionId}`,
        title: s.title || '(không có tiêu đề)',
        who,
        whoKind: kind,
        bot: botOfWorkspace.get(ws.id) ?? null,
        agent: s.agent,
        at: s.updatedAt,
        pr: null,
        token: tokenFigure([s])
      })
    }
    rankedOthers.push({
      key: `${kind}:${ws.id}`,
      name: who,
      kind,
      agent: list[0]?.agent ?? null,
      done: finished.length,
      token: tokenFigure(list)
    })
  }

  const rankedBots: HonorRank[] = bots.map((bot) => ({
    key: bot.key,
    name: bot.name,
    kind: 'bot',
    agent: bot.agent,
    done: doneByBot.get(bot.key) ?? 0,
    token: tokenFigure(botSessions.get(bot.key) ?? [])
  }))

  // Bots and their workers rank first; workspaces no bot dispatched follow.
  const group = (r: HonorRank): number => (r.kind === 'workspace' ? 1 : 0)
  const ranking = [...rankedBots, ...rankedOthers]
    .filter((r) => r.done > 0 || r.token.sessionsTotal > 0)
    .sort((a, b) => {
      if (group(a) !== group(b)) return group(a) - group(b)
      if (b.done !== a.done) return b.done - a.done
      const ta = a.token.tokens ?? -1
      const tb = b.token.tokens ?? -1
      if (tb !== ta) return tb - ta
      return a.name.localeCompare(b.name)
    })

  entries.sort((a, b) => (b.at ?? 0) - (a.at ?? 0))

  const coverageMap = new Map<string, AgentTokenCoverage>()
  let since: number | null = null
  for (const s of sessions) {
    const c = coverageMap.get(s.agent) ?? { agent: s.agent, sessionsWithData: 0, sessionsTotal: 0 }
    c.sessionsTotal += 1
    if (s.totalTokens > 0) c.sessionsWithData += 1
    coverageMap.set(s.agent, c)
    if (since === null || s.updatedAt < since) since = s.updatedAt
  }

  return {
    generatedAt: input.now,
    entries: entries.slice(0, MAX_ENTRIES),
    ranking,
    coverage: [...coverageMap.values()].sort((a, b) => b.sessionsTotal - a.sessionsTotal),
    window: { sessions: sessions.length, since, truncated: input.sessionsTruncated },
    sources: {
      sessions: input.sessionsSource,
      work: workItems ? 'cli' : 'unavailable',
      antigravityTokens: input.antigravitySource
    }
  }
}
