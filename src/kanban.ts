// Kanban of bot items: reads each bot's items from the Orca CLI (`orca bot item list|show`), merges
// them into one read-only board and keeps it current by polling. The plugin host API has no item
// methods or events, so the CLI is the only source; a failed read keeps the last good data for that
// bot and says so, never inventing items.
import type { CliRunner } from './orca-cli'
import type {
  KanbanBoard,
  KanbanCard,
  KanbanColumnId,
  KanbanEvent,
  KanbanItemDetail,
  KanbanLink,
  KanbanPr,
  KanbanQuestion
} from './protocol'

/** Items closed longer ago than this leave the "done" column. */
export const DONE_WINDOW_MS = 7 * 24 * 60 * 60_000
/** Open items are read page by page; this caps one bot's read at 5 * 100 items. */
const OPEN_PAGE_LIMIT = 100
const MAX_OPEN_PAGES = 5
/** Only the newest page of done items is read; older history stays out of the board. */
const DONE_PAGE_LIMIT = 50
const BOT_LIST_TTL_MS = 5 * 60_000
const CLI_CONCURRENCY = 3
const DETAIL_EVENTS = 15
const COMMENT_MAX = 1500

export const COLUMN_ORDER: KanbanColumnId[] = ['needs_you', 'planned', 'in_progress', 'waiting', 'done']

type Row = Record<string, unknown>

export type KanbanBot = { id: string; name: string }

function str(v: unknown): string | null {
  return typeof v === 'string' && v.trim() ? v.trim() : null
}

function num(v: unknown): number | null {
  return typeof v === 'number' && Number.isFinite(v) ? v : null
}

function obj(v: unknown): Row | null {
  return v && typeof v === 'object' && !Array.isArray(v) ? (v as Row) : null
}

function arr(v: unknown): unknown[] {
  return Array.isArray(v) ? v : []
}

/** `needs-you`, `in progress` and `in_progress` are the same status. */
export function normalizeStatus(v: unknown): string {
  return (str(v) ?? 'unknown').toLowerCase().replace(/[\s-]+/g, '_')
}

export function columnFor(status: string): KanbanColumnId | null {
  return (COLUMN_ORDER as string[]).includes(status) ? (status as KanbanColumnId) : null
}

function isHttpUrl(v: string | null): v is string {
  return Boolean(v && /^https?:\/\//i.test(v))
}

export function parsePr(v: unknown): KanbanPr | null {
  const pr = obj(v)
  const number = num(pr?.number)
  if (!pr || number === null) return null
  const url = str(pr.url)
  return {
    number,
    ref: str(pr.ref),
    url: isHttpUrl(url) ? url : null,
    state: str(pr.state),
    checks: str(pr.checks),
    review: str(pr.review),
    title: str(pr.title)
  }
}

export function parseLink(v: unknown): KanbanLink | null {
  const link = obj(v)
  const kind = str(link?.kind)
  if (!link || !kind) return null
  const ref = str(link.ref)
  if (kind === 'pr') {
    const pr = parsePr(link.pr)
    if (link.pr && obj(link.pr)?.shown === false) return null
    return pr ? { kind: 'pr', ref, pr } : { kind: 'pr', ref, pr: null }
  }
  if (kind === 'url') return { kind: 'url', ref, url: isHttpUrl(ref) ? ref : null }
  if (kind === 'dispatch') {
    const report = obj(link.report)
    return {
      kind: 'dispatch',
      ref,
      title: str(link.title),
      state: str(link.state),
      agent: str(link.agent),
      report: str(report?.subject),
      pr: parsePr(link.pr),
      workspaceId: null
    }
  }
  if (kind === 'automation') return { kind: 'automation', ref, name: str(link.name), active: link.active === true }
  return { kind: 'other', ref, label: kind }
}

/** The questions a bot asked its owner, from an item's `question` or a comment's `ask`. */
export function parseQuestion(v: unknown): KanbanQuestion | null {
  const text = str(v)
  if (text) return { context: null, questions: [{ prompt: text, options: [], recommended: null }] }
  const q = obj(v)
  if (!q) return null
  const list = Array.isArray(q.questions) ? q.questions : [q]
  const questions = list
    .map((raw) => {
      const one = obj(raw)
      const prompt = str(one?.prompt) ?? str(one?.question) ?? str(one?.text)
      if (!one || !prompt) return null
      const options = arr(one.options)
        .map((o) => {
          const opt = obj(o)
          const label = str(opt?.label) ?? str(o)
          return label ? { label, detail: str(opt?.detail) } : null
        })
        .filter((o): o is { label: string; detail: string | null } => o !== null)
      return { prompt, options, recommended: num(one.recommended) }
    })
    .filter((x): x is KanbanQuestion['questions'][number] => x !== null)
  const context = str(q.context)
  if (questions.length === 0 && !context) return null
  return { context, questions }
}

function personName(v: unknown): { name: string | null; botId: string | null; kind: string | null } {
  const p = obj(v)
  return { name: str(p?.name), botId: str(p?.botId), kind: str(p?.kind) }
}

/** One item row from `orca bot item list` as a card. `statusSince` is filled in later. */
export function parseCard(raw: unknown, listedBot: KanbanBot): KanbanCard | null {
  const row = obj(raw)
  const number = num(row?.number)
  if (!row || number === null) return null
  const status = normalizeStatus(row.status)
  const owner = personName(row.owner)
  const assignee = personName(row.assignee)
  // The card belongs to the bot that does the work: the assignee when it is a bot, else the owner.
  const botId = (assignee.kind === 'bot' && assignee.botId) || owner.botId || listedBot.id
  const botName = (assignee.kind === 'bot' && assignee.name) || owner.name || listedBot.name
  const wait = obj(row.wait)
  const links = arr(row.links)
    .map(parseLink)
    .filter((l): l is KanbanLink => l !== null)
  const prs = links.flatMap((l) => (l.kind === 'pr' && l.pr ? [l.pr] : []))
  return {
    uid: str(row.uid) ?? `${listedBot.id}:${number}`,
    number,
    title: str(row.title) ?? `Item #${number}`,
    status,
    column: columnFor(status),
    botId,
    botName,
    ownerName: owner.name ?? listedBot.name,
    assigneeKind: assignee.kind === 'bot' || assignee.kind === 'owner' ? assignee.kind : null,
    prs,
    waitText: str(wait?.text),
    waitAt: num(wait?.at),
    hasQuestion: Boolean(parseQuestion(row.question)),
    statusSince: null,
    createdAt: num(row.createdAt),
    updatedAt: num(row.updatedAt) ?? num(row.lastActivityAt),
    closedAt: num(row.closedAt),
    lastEventId: str(row.lastEventId)
  }
}

/** When the item entered its current status: the last status event that moved it there. */
export function statusSinceFromEvents(events: unknown[], status: string, createdAt: number | null): number | null {
  for (let i = events.length - 1; i >= 0; i -= 1) {
    const ev = obj(events[i])
    const data = obj(ev?.data)
    if (!ev) continue
    if (ev.kind === 'status' && normalizeStatus(data?.to) === status) return num(ev.at)
    if (ev.kind === 'made' && normalizeStatus(data?.status) === status) return num(ev.at)
  }
  return createdAt
}

function eventText(ev: Row, data: Row | null): string | null {
  if (ev.kind === 'commented') return str(data?.text)
  if (ev.kind === 'status') return str(data?.note) ?? str(data?.reason)
  if (ev.kind === 'linked') return arr(data?.links).map(String).join(', ') || null
  if (ev.kind === 'made') return str(data?.title)
  if (ev.kind === 'wait_ended') return str(data?.name)
  if (ev.kind === 'edited') return Object.keys(obj(data?.fields) ?? {}).join(', ') || null
  return null
}

export function parseEvent(raw: unknown): KanbanEvent | null {
  const ev = obj(raw)
  const kind = str(ev?.kind)
  if (!ev || !kind) return null
  const data = obj(ev.data)
  const actor = obj(ev.actor)
  let text = eventText(ev, data)
  if (text && text.length > COMMENT_MAX) text = `${text.slice(0, COMMENT_MAX)}…`
  return {
    id: str(ev.id) ?? '',
    kind,
    at: num(ev.at),
    actor: str(actor?.kind),
    actorBotId: str(actor?.botId),
    from: kind === 'status' ? normalizeStatus(data?.from) : null,
    to: kind === 'status' ? normalizeStatus(data?.to) : null,
    text,
    images: arr(data?.images).flatMap((img) => {
      const name = str(obj(img)?.name)
      return name ? [name] : []
    })
  }
}

/**
 * `orca bot item show <n>`: the item and its activity. The open question is the item's own
 * `question`, else, while it needs you, the newest comment that asked one.
 */
export function parseItemDetail(raw: unknown, now: number): KanbanItemDetail | null {
  const res = obj(raw)
  const item = obj(res?.item)
  const owner = personName(item?.owner)
  const card = parseCard(item, { id: owner.botId ?? '', name: owner.name ?? '' })
  if (!item || !card) return null
  const events = arr(res?.events)
  card.statusSince = card.status === 'waiting' && card.waitAt ? card.waitAt : statusSinceFromEvents(events, card.status, card.createdAt)
  let question = parseQuestion(item.question)
  if (!question && card.status === 'needs_you') {
    for (let i = events.length - 1; i >= 0; i -= 1) {
      const ev = obj(events[i])
      if (ev?.kind === 'status' && normalizeStatus(obj(ev.data)?.to) !== 'needs_you') break
      const ask = ev?.kind === 'commented' ? obj(ev.data)?.ask : null
      if (ask) {
        question = parseQuestion(ask)
        break
      }
    }
  }
  const parsed = events.map(parseEvent).filter((e): e is KanbanEvent => e !== null)
  return {
    card,
    description: str(item.description),
    doneMeans: str(item.doneMeans),
    closeNote: str(item.closeNote),
    question,
    links: arr(item.links)
      .map(parseLink)
      .filter((l): l is KanbanLink => l !== null),
    events: parsed.slice(-DETAIL_EVENTS).reverse(),
    eventsTotal: parsed.length,
    fetchedAt: now
  }
}

export async function fetchKanbanBots(run: CliRunner): Promise<KanbanBot[]> {
  const result = obj(await run(['bot', 'list']))
  return arr(result?.bots).flatMap((raw) => {
    const row = obj(raw)
    const id = str(row?.id)
    const name = str(row?.name)
    return id && name ? [{ id, name }] : []
  })
}

type ListPage = { items: unknown[]; counts: Record<string, number>; nextCursor: string | null }

async function listPage(run: CliRunner, args: string[]): Promise<ListPage> {
  const result = obj(await run(args))
  const counts: Record<string, number> = {}
  for (const [k, v] of Object.entries(obj(result?.counts) ?? {})) if (typeof v === 'number') counts[normalizeStatus(k)] = v
  return { items: arr(result?.items), counts, nextCursor: str(result?.nextCursor) }
}

/** Open items (Needs you, In progress, Waiting, Planned), every page, plus the bot's counts. */
export async function fetchOpenItems(run: CliRunner, botId: string): Promise<{ items: unknown[]; counts: Record<string, number> }> {
  const items: unknown[] = []
  let counts: Record<string, number> = {}
  let cursor: string | null = null
  for (let page = 0; page < MAX_OPEN_PAGES; page += 1) {
    const args = ['bot', 'item', 'list', '--bot', botId, '--limit', String(OPEN_PAGE_LIMIT)]
    if (cursor) args.push('--cursor', cursor)
    const res = await listPage(run, args)
    if (page === 0) counts = res.counts
    items.push(...res.items)
    cursor = res.nextCursor
    if (!cursor) break
  }
  return { items, counts }
}

/** The newest page of done items only: history keeps growing and the board shows the last days. */
export async function fetchRecentDone(run: CliRunner, botId: string): Promise<unknown[]> {
  const res = await listPage(run, ['bot', 'item', 'list', '--bot', botId, '--status', 'done', '--limit', String(DONE_PAGE_LIMIT)])
  return res.items
}

export async function mapLimit<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length)
  let next = 0
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const i = next
      next += 1
      out[i] = await fn(items[i])
    }
  })
  await Promise.all(workers)
  return out
}

type BotState = {
  bot: KanbanBot
  open: KanbanCard[]
  done: KanbanCard[]
  /** `counts.done` when the done page was last read; a change means something closed. */
  doneCount: number | null
  ok: boolean
}

/** Cards in column order, then most recently changed first. */
export function sortCards(cards: KanbanCard[]): KanbanCard[] {
  const rank = (c: KanbanCard) => (c.column ? COLUMN_ORDER.indexOf(c.column) : COLUMN_ORDER.length)
  return [...cards].sort((a, b) => {
    const r = rank(a) - rank(b)
    if (r !== 0) return r
    const ta = a.column === 'done' ? a.closedAt ?? 0 : a.updatedAt ?? 0
    const tb = b.column === 'done' ? b.closedAt ?? 0 : b.updatedAt ?? 0
    return tb - ta || b.number - a.number
  })
}

/** What the panel compares to decide whether anything changed (generatedAt left out). */
export function boardSignature(board: KanbanBoard): string {
  return JSON.stringify({ ...board, generatedAt: 0 })
}

export type KanbanPollerOptions = {
  /** The CLI to read with; null means the Orca CLI is not available. */
  cli: () => CliRunner | null
  now?: () => number
  log?: (message: string) => void
}

/**
 * Reads every bot's items into one board. One read at a time: a poll that starts while another
 * runs gets the running one's result. `item show` runs only for items whose last event changed,
 * and the done page only when a bot's done count changes.
 */
export class KanbanPoller {
  private bots: { at: number; list: KanbanBot[] } | null = null
  private states = new Map<string, BotState>()
  private since = new Map<string, { lastEventId: string | null; status: string; at: number | null }>()
  private inFlight: Promise<KanbanBoard> | null = null
  private board: KanbanBoard | null = null

  constructor(private readonly opts: KanbanPollerOptions) {}

  get current(): KanbanBoard | null {
    return this.board
  }

  get polling(): boolean {
    return this.inFlight !== null
  }

  poll(): Promise<KanbanBoard> {
    if (this.inFlight) return this.inFlight
    this.inFlight = this.read().finally(() => {
      this.inFlight = null
    })
    return this.inFlight
  }

  private now(): number {
    return this.opts.now ? this.opts.now() : Date.now()
  }

  private log(message: string): void {
    this.opts.log?.(message)
  }

  private async read(): Promise<KanbanBoard> {
    const run = this.opts.cli()
    const now = this.now()
    if (!run) {
      this.board = this.compose(now, 'unavailable', [], 'Không tìm thấy Orca CLI')
      return this.board
    }

    let bots: KanbanBot[]
    try {
      if (!this.bots || now - this.bots.at > BOT_LIST_TTL_MS) this.bots = { at: now, list: await fetchKanbanBots(run) }
      bots = this.bots.list
    } catch (err) {
      this.log(`orca bot list failed: ${String(err)}`)
      if (!this.bots) {
        this.board = this.compose(now, 'unavailable', [], `orca bot list lỗi: ${String(err)}`)
        return this.board
      }
      bots = this.bots.list
    }

    const failed: string[] = []
    await mapLimit(bots, CLI_CONCURRENCY, async (bot) => {
      const prev = this.states.get(bot.id)
      try {
        const { items, counts } = await fetchOpenItems(run, bot.id)
        const open = items
          .map((raw) => parseCard(raw, bot))
          .filter((c): c is KanbanCard => c !== null && c.column !== null && c.column !== 'done')
        const doneCount = counts.done ?? 0
        let done = doneCount > 0 ? prev?.done ?? [] : []
        if (doneCount > 0 && prev?.doneCount !== doneCount) {
          done = (await fetchRecentDone(run, bot.id))
            .map((raw) => parseCard(raw, bot))
            .filter((c): c is KanbanCard => c !== null && c.column === 'done')
        }
        this.states.set(bot.id, { bot, open, done, doneCount, ok: true })
      } catch (err) {
        this.log(`orca bot item list failed for ${bot.name}: ${String(err)}`)
        failed.push(bot.name)
        if (prev) prev.ok = false
        else this.states.set(bot.id, { bot, open: [], done: [], doneCount: null, ok: false })
      }
    })
    const known = new Set(bots.map((b) => b.id))
    for (const id of [...this.states.keys()]) if (!known.has(id)) this.states.delete(id)

    await this.fillStatusSince(run)
    const source = failed.length === bots.length && bots.length > 0 ? 'unavailable' : 'cli'
    this.board = this.compose(now, source, failed, null)
    return this.board
  }

  /** Time in the current status: wait.at for Waiting, closedAt for done, else from the item's events. */
  private async fillStatusSince(run: CliRunner): Promise<void> {
    const open = [...this.states.values()].flatMap((s) => s.open)
    const need = open.filter((c) => {
      if (c.status === 'waiting' && c.waitAt) return false
      const hit = this.since.get(c.uid)
      return !hit || hit.lastEventId !== c.lastEventId || hit.status !== c.status
    })
    await mapLimit(need, CLI_CONCURRENCY, async (card) => {
      try {
        const res = obj(await run(['bot', 'item', 'show', String(card.number)]))
        this.since.set(card.uid, {
          lastEventId: card.lastEventId,
          status: card.status,
          at: statusSinceFromEvents(arr(res?.events), card.status, card.createdAt)
        })
      } catch (err) {
        this.log(`orca bot item show ${card.number} failed: ${String(err)}`)
      }
    })
    const openIds = new Set(open.map((c) => c.uid))
    for (const id of [...this.since.keys()]) if (!openIds.has(id)) this.since.delete(id)
    for (const card of open) {
      if (card.status === 'waiting' && card.waitAt) card.statusSince = card.waitAt
      else card.statusSince = this.since.get(card.uid)?.at ?? null
    }
    for (const s of this.states.values()) for (const card of s.done) card.statusSince = card.closedAt
  }

  private compose(now: number, source: KanbanBoard['source'], failed: string[], error: string | null): KanbanBoard {
    const seen = new Set<string>()
    const cards: KanbanCard[] = []
    for (const s of this.states.values()) {
      for (const card of [...s.open, ...s.done]) {
        if (seen.has(card.uid)) continue
        if (card.column === 'done' && (!card.closedAt || now - card.closedAt > DONE_WINDOW_MS)) continue
        seen.add(card.uid)
        cards.push(card)
      }
    }
    const sorted = sortCards(cards)
    const counts = Object.fromEntries(COLUMN_ORDER.map((c) => [c, 0])) as Record<KanbanColumnId, number>
    for (const c of sorted) if (c.column) counts[c.column] += 1
    const bots = [...this.states.values()]
      .map((s) => ({
        id: s.bot.id,
        name: s.bot.name,
        cards: sorted.filter((c) => c.botId === s.bot.id).length,
        ok: s.ok
      }))
      .sort((a, b) => b.cards - a.cards || a.name.localeCompare(b.name))
    return {
      generatedAt: now,
      source,
      error,
      failedBots: [...failed].sort(),
      doneWindowMs: DONE_WINDOW_MS,
      cards: sorted,
      counts,
      bots
    }
  }
}
