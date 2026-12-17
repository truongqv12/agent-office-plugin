// Kanban view: bot items in five columns, a multi-select bot filter and a read-only item detail.
// Everything shown comes from the worker's reads of `orca bot item list|show`; the view never
// changes an item. Links open in the browser (http/https only) or as an Orca workspace.

export const COLUMNS = [
  { id: 'needs_you', label: 'Cần bạn' },
  { id: 'planned', label: 'Đã lên kế hoạch' },
  { id: 'in_progress', label: 'Đang làm' },
  { id: 'waiting', label: 'Đang chờ' },
  { id: 'done', label: 'Xong gần đây' }
]

const STATUS_LABEL = {
  needs_you: 'Cần bạn',
  planned: 'Đã lên kế hoạch',
  in_progress: 'Đang làm',
  waiting: 'Đang chờ',
  done: 'Xong',
  cancelled: 'Đã huỷ',
  canceled: 'Đã huỷ'
}

const PR_STATE = { open: 'đang mở', merged: 'đã merge', closed: 'đã đóng', draft: 'nháp' }
const CHECKS = {
  success: { label: 'checks đạt', tone: 'ok' },
  passing: { label: 'checks đạt', tone: 'ok' },
  failure: { label: 'checks lỗi', tone: 'bad' },
  failed: { label: 'checks lỗi', tone: 'bad' },
  error: { label: 'checks lỗi', tone: 'bad' },
  pending: { label: 'checks đang chạy', tone: 'wait' },
  running: { label: 'checks đang chạy', tone: 'wait' },
  none: { label: 'không có checks', tone: 'none' }
}
const DISPATCH_STATE = {
  completed: 'đã xong',
  running: 'đang chạy',
  working: 'đang chạy',
  failed: 'lỗi',
  stopped: 'đã dừng',
  abandoned: 'bỏ dở'
}

function el(tag, className, text) {
  const node = document.createElement(tag)
  if (className) node.className = className
  if (text !== undefined && text !== null) node.textContent = text
  return node
}

export function statusLabel(status) {
  return STATUS_LABEL[status] || status
}

/** Time spent so far, short: "45 giây", "12 phút", "3 giờ 5 phút", "2 ngày". */
export function formatSince(ms, now = Date.now()) {
  if (!ms) return ''
  const sec = Math.max(0, Math.floor((now - ms) / 1000))
  if (sec < 60) return `${sec} giây`
  const min = Math.floor(sec / 60)
  if (min < 60) return `${min} phút`
  const hr = Math.floor(min / 60)
  if (hr < 24) return `${hr} giờ${min % 60 ? ` ${min % 60} phút` : ''}`
  const days = Math.floor(hr / 24)
  return `${days} ngày${hr % 24 ? ` ${hr % 24} giờ` : ''}`
}

/** Coarse "how long ago" for done cards: "vừa xong", "12 phút", "3 giờ", "2 ngày". */
function formatAgo(ms, now = Date.now()) {
  const min = Math.max(0, Math.floor((now - ms) / 60_000))
  if (min < 1) return 'vừa xong'
  if (min < 60) return `xong ${min} phút trước`
  const hr = Math.floor(min / 60)
  if (hr < 24) return `xong ${hr} giờ trước`
  return `xong ${Math.floor(hr / 24)} ngày trước`
}

function formatClock(ms) {
  if (!ms) return ''
  const d = new Date(ms)
  const sameDay = new Date().toDateString() === d.toDateString()
  const time = d.toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })
  return sameDay ? time : `${d.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit' })} ${time}`
}

function checksInfo(checks) {
  if (!checks) return null
  return CHECKS[checks.toLowerCase()] || { label: `checks ${checks}`, tone: 'none' }
}

function prLine(pr) {
  const row = el('div', 'kb-pr')
  const info = checksInfo(pr.checks)
  row.append(el('span', `kb-dot tone-${info ? info.tone : 'none'}`))
  const parts = [`PR #${pr.number}`, PR_STATE[pr.state] || pr.state, info ? info.label : null].filter(Boolean)
  row.append(el('span', null, parts.join(' · ')))
  if (pr.title) row.title = pr.title
  return row
}

/** Bots that have at least one card, most cards first. */
export function botsWithCards(board) {
  const byId = new Map()
  for (const c of board.cards) {
    const b = byId.get(c.botId) || { id: c.botId, name: c.botName, count: 0, needsYou: 0 }
    b.count += 1
    if (c.column === 'needs_you') b.needsYou += 1
    byId.set(c.botId, b)
  }
  return [...byId.values()].sort((a, b) => b.needsYou - a.needsYou || b.count - a.count || a.name.localeCompare(b.name))
}

/** An empty selection means every bot. */
export function visibleCards(board, selected) {
  if (!selected || selected.size === 0) return board.cards
  return board.cards.filter((c) => selected.has(c.botId))
}

function card(c, handlers, now) {
  const node = el('button', `kb-card col-${c.column}`)
  node.type = 'button'
  node.dataset.number = String(c.number)
  node.addEventListener('click', () => handlers.onOpenCard(c.number))

  const head = el('div', 'kb-card-head')
  head.append(el('span', 'kb-bot', c.botName), el('span', 'kb-num', `#${c.number}`))
  const since = c.column === 'done' ? (c.closedAt ? formatAgo(c.closedAt, now) : '') : formatSince(c.statusSince, now)
  if (since) {
    const t = el('span', 'kb-since', since)
    t.title = c.column === 'done' ? `Xong lúc ${formatClock(c.closedAt)}` : `Ở trạng thái này từ ${formatClock(c.statusSince)}`
    head.append(t)
  }
  node.append(head)
  node.append(el('div', 'kb-title', c.title))

  if (c.column === 'needs_you') {
    node.append(el('div', 'kb-flag', c.hasQuestion ? 'Có câu hỏi đang chờ bạn trả lời' : 'Đang chờ bạn'))
  }
  if (c.waitText && c.column === 'waiting') {
    const w = el('div', 'kb-wait')
    w.append(el('span', 'kb-wait-label', 'Chờ: '), document.createTextNode(c.waitText))
    node.append(w)
  }
  for (const pr of c.prs.slice(0, 2)) node.append(prLine(pr))
  if (c.prs.length > 2) node.append(el('div', 'kb-more', `+${c.prs.length - 2} PR khác`))
  if (c.assigneeKind === 'owner') node.append(el('div', 'kb-more', 'Giao cho bạn'))
  return node
}

function column(col, cards, handlers, now, doneWindowMs) {
  const box = el('section', `kb-col col-${col.id}${cards.length === 0 ? ' is-empty' : ''}`)
  box.dataset.col = col.id
  const head = el('header', 'kb-col-head')
  head.append(el('span', `kb-col-dot col-${col.id}`), el('span', 'kb-col-title', col.label), el('span', 'kb-col-count', String(cards.length)))
  box.append(head)
  const body = el('div', 'kb-col-body')
  if (cards.length === 0) {
    const days = Math.round(doneWindowMs / 86_400_000)
    body.append(el('div', 'kb-col-empty', col.id === 'done' ? `Không có item xong trong ${days} ngày qua` : 'Trống'))
  }
  for (const c of cards) body.append(card(c, handlers, now))
  box.append(body)
  return box
}

function toolbar(model, board, handlers) {
  const bar = el('div', 'kb-toolbar')
  const bots = botsWithCards(board)
  const selected = model.selected
  const chips = el('div', 'kb-chips')
  chips.setAttribute('role', 'group')
  chips.setAttribute('aria-label', 'Lọc theo bot')
  const all = el('button', `filter-pill${selected.size === 0 ? ' active' : ''}`)
  all.type = 'button'
  all.append(document.createTextNode('Tất cả bot '), el('span', 'filter-count', String(board.cards.length)))
  all.setAttribute('aria-pressed', String(selected.size === 0))
  all.addEventListener('click', () => handlers.onClearFilter())
  chips.append(all)
  for (const b of bots) {
    const on = selected.has(b.id)
    const chip = el('button', `filter-pill${on ? ' active' : ''}${b.needsYou ? ' has-needs' : ''}`)
    chip.type = 'button'
    chip.setAttribute('aria-pressed', String(on))
    chip.title = b.needsYou ? `${b.name}: ${b.count} item, ${b.needsYou} cần bạn` : `${b.name}: ${b.count} item`
    chip.append(document.createTextNode(`${b.name} `), el('span', 'filter-count', String(b.count)))
    chip.addEventListener('click', () => handlers.onToggleBot(b.id))
    chips.append(chip)
  }
  bar.append(chips)

  const meta = el('div', 'kb-meta')
  const days = Math.round(board.doneWindowMs / 86_400_000)
  meta.append(
    el(
      'span',
      null,
      `Cập nhật ${formatClock(board.generatedAt)} · tự đọc lại khoảng 15 giây một lần · cột Xong chỉ gồm ${days} ngày gần nhất · chỉ xem, không sửa item`
    )
  )
  if (board.failedBots.length) meta.append(el('span', 'hn-warn', `Lần đọc cuối lỗi với: ${board.failedBots.join(', ')} (đang hiện dữ liệu trước đó)`))
  if (model.status === 'error' && model.error) meta.append(el('span', 'hn-warn', `Làm mới lỗi: ${model.error}`))
  bar.append(meta)
  return bar
}

function section(title, ...children) {
  const box = el('section', 'kb-section')
  box.append(el('h4', 'kb-section-title', title))
  for (const c of children) if (c) box.append(c)
  return box
}

function para(text, className = 'kb-text') {
  return text ? el('div', className, text) : null
}

function actorName(ev, botNames) {
  if (ev.actor === 'owner') return 'Bạn'
  if (ev.actor === 'orca') return 'Orca'
  return (ev.actorBotId && botNames.get(ev.actorBotId)) || 'Bot'
}

function eventRow(ev, botNames) {
  const row = el('div', `kb-event ev-${ev.kind}`)
  const head = el('div', 'kb-event-head')
  let what
  if (ev.kind === 'status') what = `chuyển ${statusLabel(ev.from)} → ${statusLabel(ev.to)}`
  else if (ev.kind === 'commented') what = 'bình luận'
  else if (ev.kind === 'linked') what = 'gắn liên kết'
  else if (ev.kind === 'made') what = 'tạo item'
  else if (ev.kind === 'wait_ended') what = 'hết chờ'
  else if (ev.kind === 'edited') what = 'sửa'
  else what = ev.kind
  head.append(el('span', 'kb-event-who', actorName(ev, botNames)), el('span', null, what), el('span', 'kb-event-at', formatClock(ev.at)))
  row.append(head)
  if (ev.text) {
    const body = el('div', 'kb-event-text', ev.text)
    if (ev.kind === 'commented' && ev.text.length > 280) {
      body.classList.add('clamped')
      const more = el('button', 'link-btn kb-expand', 'Xem thêm')
      more.type = 'button'
      more.addEventListener('click', () => {
        const open = body.classList.toggle('clamped')
        more.textContent = open ? 'Xem thêm' : 'Thu gọn'
      })
      row.append(body, more)
    } else row.append(body)
  }
  if (ev.images.length) row.append(el('div', 'kb-more', `Đính kèm: ${ev.images.join(', ')}`))
  return row
}

function linkButton(label, onClick, title) {
  const b = el('button', 'kb-link', label)
  b.type = 'button'
  if (title) b.title = title
  b.addEventListener('click', onClick)
  return b
}

function linkRow(link, handlers) {
  const row = el('div', 'kb-link-row')
  if (link.kind === 'pr') {
    const pr = link.pr
    if (!pr) {
      row.append(el('span', 'kb-text', `PR ${link.ref || ''}`))
      return row
    }
    row.append(prLine(pr))
    if (pr.title) row.append(el('div', 'kb-sub', pr.title))
    if (pr.url) row.append(linkButton('Mở PR trên trình duyệt', () => handlers.onOpenUrl(pr.url), pr.url))
    return row
  }
  if (link.kind === 'url') {
    if (link.url) row.append(linkButton(link.url, () => handlers.onOpenUrl(link.url), link.url))
    else row.append(el('span', 'kb-text', link.ref || ''))
    return row
  }
  if (link.kind === 'dispatch') {
    const parts = [DISPATCH_STATE[link.state] || link.state, link.agent].filter(Boolean)
    row.append(el('div', 'kb-text', `Worker: ${link.title || link.ref}${parts.length ? ` (${parts.join(', ')})` : ''}`))
    if (link.report) row.append(el('div', 'kb-sub', `Báo cáo: ${link.report}`))
    const actions = el('div', 'kb-link-actions')
    if (link.workspaceId) actions.append(linkButton('Mở workspace', () => handlers.onOpenWorkspace(link.workspaceId, link.title || link.ref)))
    if (link.pr?.url) actions.append(linkButton(`Mở PR #${link.pr.number}`, () => handlers.onOpenUrl(link.pr.url), link.pr.url))
    if (actions.childNodes.length) row.append(actions)
    else if (!link.workspaceId) row.append(el('div', 'kb-sub', 'Không tìm thấy workspace của worker này trong Orca'))
    return row
  }
  if (link.kind === 'automation') {
    row.append(el('div', 'kb-text', `Tự động hoá: ${link.name || link.ref || ''} (${link.active ? 'đang bật' : 'đã tắt'})`))
    return row
  }
  row.append(el('div', 'kb-text', `${link.label}: ${link.ref || ''}`))
  return row
}

function questionBlock(q) {
  const box = el('div', 'kb-question')
  if (q.context) box.append(el('div', 'kb-text', q.context))
  for (const one of q.questions) {
    box.append(el('div', 'kb-q-prompt', one.prompt))
    if (one.options.length) {
      const list = el('ul', 'kb-q-options')
      one.options.forEach((o, i) => {
        const li = el('li', null, o.label)
        if (o.detail) li.append(el('span', 'kb-sub', ` (${o.detail})`))
        if (one.recommended === i) li.append(el('span', 'kb-rec', 'đề xuất'))
        list.append(li)
      })
      box.append(list)
    }
  }
  box.append(el('div', 'kb-sub', 'Trả lời trong chat của bot trong Orca; bảng này chỉ để xem.'))
  return box
}

function detailView(model, board, handlers, now) {
  const wrap = el('div', 'kb-detail')
  const top = el('div', 'kb-detail-top')
  const back = el('button', 'secondary-btn kb-back', '← Quay lại bảng')
  back.type = 'button'
  back.addEventListener('click', () => handlers.onCloseDetail())
  top.append(back)
  wrap.append(top)

  const d = model.detail
  const fromBoard = board?.cards.find((c) => c.number === d.number) || null
  const data = d.data
  const c = data?.card || fromBoard
  if (c) {
    const head = el('div', 'kb-detail-head')
    head.append(el('span', `kb-status-pill col-${c.column || 'other'}`, statusLabel(c.status)), el('span', 'kb-num', `#${c.number}`))
    wrap.append(head, el('h3', 'kb-detail-title', c.title))
    const meta = el('div', 'kb-detail-meta')
    const rows = [
      ['Bot nhận việc', c.assigneeKind === 'owner' ? 'Bạn' : c.botName],
      c.ownerName && c.ownerName !== c.botName ? ['Bot tạo item', c.ownerName] : null,
      c.statusSince ? ['Ở trạng thái này', `${formatSince(c.statusSince, now)} (từ ${formatClock(c.statusSince)})`] : null,
      c.createdAt ? ['Tạo lúc', formatClock(c.createdAt)] : null,
      c.closedAt ? ['Đóng lúc', formatClock(c.closedAt)] : null
    ].filter(Boolean)
    for (const [k, v] of rows) {
      const r = el('div', 'kb-meta-row')
      r.append(el('span', 'kb-meta-key', k), el('span', null, v))
      meta.append(r)
    }
    wrap.append(meta)
  }

  if (!data) {
    wrap.append(el('div', 'list-empty', d.status === 'error' ? `Không đọc được item: ${d.error}` : 'Đang đọc item từ Orca…'))
    return wrap
  }

  const botNames = new Map((board?.bots || []).map((b) => [b.id, b.name]))
  if (data.question) wrap.append(section('Câu hỏi đang chờ bạn', questionBlock(data.question)))
  if (data.card.waitText) wrap.append(section('Đang chờ', para(data.card.waitText)))
  wrap.append(section('Xong khi', para(data.doneMeans) || el('div', 'kb-sub', 'Bot chưa ghi điều kiện xong.')))
  if (data.closeNote) wrap.append(section('Ghi chú khi đóng', para(data.closeNote)))
  if (data.description) wrap.append(section('Mô tả', para(data.description)))
  if (data.links.length) {
    const box = el('div', 'kb-links')
    for (const l of data.links) box.append(linkRow(l, handlers))
    wrap.append(section('Liên kết', box))
  }
  const evBox = el('div', 'kb-events')
  for (const ev of data.events) evBox.append(eventRow(ev, botNames))
  if (data.events.length === 0) evBox.append(el('div', 'kb-sub', 'Chưa có hoạt động.'))
  const hint = data.eventsTotal > data.events.length ? ` (${data.events.length}/${data.eventsTotal} mới nhất)` : ''
  wrap.append(section(`Hoạt động gần đây${hint}`, evBox))
  if (d.status === 'error') wrap.append(el('div', 'hn-warn', `Làm mới lỗi: ${d.error}`))
  return wrap
}

function captureScroll(root) {
  const cols = {}
  for (const body of root.querySelectorAll('.kb-col')) {
    const b = body.querySelector('.kb-col-body')
    if (b) cols[body.dataset.col] = b.scrollTop
  }
  const board = root.querySelector('.kb-board')
  return { top: root.scrollTop, left: board ? board.scrollLeft : 0, cols, detail: root.querySelector('.kb-detail') !== null }
}

function restoreScroll(root, saved) {
  const board = root.querySelector('.kb-board')
  if (board) board.scrollLeft = saved.left
  for (const body of root.querySelectorAll('.kb-col')) {
    const b = body.querySelector('.kb-col-body')
    if (b && saved.cols[body.dataset.col] !== undefined) b.scrollTop = saved.cols[body.dataset.col]
  }
  root.scrollTop = saved.top
}

/**
 * model: { status: 'loading' | 'ready' | 'error' | 'offline' | 'demo', board, error, selected: Set,
 * detail: null | { number, status: 'loading' | 'ready' | 'error', data, error }, boardScroll }.
 * handlers: onToggleBot, onClearFilter, onOpenCard, onCloseDetail, onOpenUrl, onOpenWorkspace.
 */
export function renderKanban(root, model, handlers) {
  const saved = captureScroll(root)
  const showingDetail = Boolean(model.detail)
  // Opening or closing the detail starts at its top, or returns to where the board was.
  if (saved.detail !== showingDetail) {
    if (showingDetail) model.boardScroll = saved
    else Object.assign(saved, model.boardScroll || { top: 0, left: 0, cols: {} })
  }
  root.textContent = ''
  const now = Date.now()

  if (model.status === 'demo') {
    root.append(el('div', 'list-empty', 'Kanban chỉ dùng item thật của bot nên không có ở chế độ demo.'))
    return
  }
  if (model.status === 'offline') {
    root.append(el('div', 'list-empty', 'Mở panel này trong Orca để xem Kanban.'))
    return
  }
  const board = model.board
  if (showingDetail) {
    root.append(detailView(model, board, handlers, now))
    if (saved.detail) restoreScroll(root, saved)
    else root.scrollTop = 0
    return
  }
  if (!board) {
    root.append(
      el('div', 'list-empty', model.status === 'error' ? `Không tải được Kanban: ${model.error}` : 'Đang đọc item của các bot từ Orca…')
    )
    return
  }
  if (board.source === 'unavailable') {
    root.append(
      el(
        'div',
        'list-empty',
        `Không đọc được item của bot qua Orca CLI${board.error ? `: ${board.error}` : ''}. Bảng sẽ tự thử lại.`
      )
    )
    return
  }

  root.append(toolbar(model, board, handlers))
  const cards = visibleCards(board, model.selected)
  const grid = el('div', 'kb-board')
  for (const col of COLUMNS) {
    grid.append(column(col, cards.filter((c) => c.column === col.id), handlers, now, board.doneWindowMs))
  }
  root.append(grid)
  if (board.cards.length === 0) {
    root.append(el('div', 'kb-sub kb-center', 'Chưa bot nào có item. Item do bot tạo bằng “orca bot item add” sẽ hiện ở đây.'))
  }
  restoreScroll(root, saved)
}
