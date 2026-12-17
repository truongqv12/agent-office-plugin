// Honor board view: ranking, recently finished work and token coverage. Shows only recorded counts
// (Orca's history, Antigravity's own usage records); a missing count reads "không có số liệu" with
// the reason, never an estimate.

const KIND_LABEL = { bot: 'Bot', worker: 'Worker', workspace: 'Workspace' }

export function formatTokens(n) {
  if (n >= 1e9) return `${(n / 1e9).toLocaleString('vi-VN', { maximumFractionDigits: 2 })} tỷ`
  if (n >= 1e6) return `${(n / 1e6).toLocaleString('vi-VN', { maximumFractionDigits: 1 })}M`
  if (n >= 1e3) return `${(n / 1e3).toLocaleString('vi-VN', { maximumFractionDigits: 1 })}K`
  return n.toLocaleString('vi-VN')
}

/** Token text for a figure: the recorded number, or "không có số liệu" and why. */
export function tokenText(fig, agent) {
  if (fig.tokens === null) {
    if (fig.sessionsTotal === 0) return { main: 'không có số liệu', note: 'không tìm thấy phiên' }
    if ((agent || '').toLowerCase() === 'antigravity') return { main: 'không có số liệu', note: 'không có file usage của Antigravity' }
    return { main: 'không có số liệu', note: 'Orca không ghi token cho phiên này' }
  }
  const note = fig.sessionsWithData < fig.sessionsTotal ? `${fig.sessionsWithData}/${fig.sessionsTotal} phiên có số liệu` : ''
  return { main: `${formatTokens(fig.tokens)} token`, note }
}

export function relativeTime(ms) {
  if (!ms) return ''
  const sec = Math.max(0, Math.floor((Date.now() - ms) / 1000))
  if (sec < 60) return 'vừa xong'
  const min = Math.floor(sec / 60)
  if (min < 60) return `${min} phút trước`
  const hr = Math.floor(min / 60)
  if (hr < 24) return `${hr} giờ trước`
  return `${Math.floor(hr / 24)} ngày trước`
}

function el(tag, className, text) {
  const node = document.createElement(tag)
  if (className) node.className = className
  if (text !== undefined && text !== null) node.textContent = text
  return node
}

function tokenCell(fig, agent) {
  const t = tokenText(fig, agent)
  const cell = el('div', `hn-token${fig.tokens === null ? ' no-data' : ''}`)
  cell.append(el('span', 'hn-token-main', t.main))
  if (t.note) cell.append(el('span', 'hn-token-note', t.note))
  return cell
}

function kindBadge(kind) {
  return el('span', `kind-badge kind-${kind}`, KIND_LABEL[kind] || kind)
}

function section(title, hint) {
  const box = el('section', 'hn-section')
  const head = el('div', 'hn-section-head')
  head.append(el('h3', 'hn-title', title))
  if (hint) head.append(el('span', 'hn-hint', hint))
  box.append(head)
  return box
}

function rankRow(rank, item) {
  const row = el('div', 'hn-rank-row')
  const medal = el('span', `hn-medal${rank <= 3 ? ` m${rank}` : ''}`, String(rank))
  const body = el('div', 'hn-rank-body')
  const head = el('div', 'hn-rank-head')
  head.append(el('span', 'hn-name', item.name), kindBadge(item.kind))
  if (item.agent) head.append(el('span', 'hn-agent', item.agent))
  body.append(head)
  const doneLabel = item.kind === 'workspace' ? `${item.done} phiên đã kết thúc` : `${item.done} việc hoàn thành`
  body.append(el('div', 'hn-sub', doneLabel))
  row.append(medal, body, tokenCell(item.token, item.agent))
  return row
}

function entryRow(entry) {
  const row = el('div', 'hn-entry')
  const body = el('div', 'hn-entry-body')
  body.append(el('div', 'hn-entry-title', entry.title))
  const meta = el('div', 'hn-sub')
  meta.append(kindBadge(entry.whoKind), document.createTextNode(` ${entry.who}`))
  const extra = [
    entry.bot && entry.whoKind !== 'bot' ? `bot ${entry.bot}` : null,
    entry.agent,
    relativeTime(entry.at),
    entry.pr ? `PR #${entry.pr.number}` : null
  ].filter(Boolean)
  if (extra.length) meta.append(document.createTextNode(` · ${extra.join(' · ')}`))
  body.append(meta)
  row.append(body, tokenCell(entry.token, entry.agent))
  if (entry.pr?.url) row.title = entry.pr.url
  return row
}

/**
 * model: { status: 'loading' | 'ready' | 'error' | 'demo' | 'offline', board, error }.
 */
export function renderHonors(root, model) {
  root.textContent = ''
  if (model.status === 'demo') {
    root.append(el('div', 'list-empty', 'Bảng vinh danh chỉ dùng số liệu thật từ Orca nên không có ở chế độ demo.'))
    return
  }
  if (model.status === 'offline') {
    root.append(el('div', 'list-empty', 'Mở panel này trong Orca để xem bảng vinh danh.'))
    return
  }
  if (!model.board) {
    root.append(
      el(
        'div',
        'list-empty',
        model.status === 'error'
          ? `Không tải được bảng vinh danh: ${model.error}`
          : 'Đang đọc lịch sử phiên và việc của bot từ Orca…'
      )
    )
    return
  }

  const board = model.board
  const notes = el('div', 'hn-notes')
  const since = board.window.since ? new Date(board.window.since).toLocaleDateString('vi-VN') : null
  notes.append(
    el(
      'div',
      null,
      `Tính trên ${board.window.sessions} phiên gần nhất Orca ghi lại${since ? `, từ ${since}` : ''}${board.window.truncated ? ' (phiên cũ hơn không tính)' : ''}. Việc hoàn thành lấy từ “orca bot work list”.`
    )
  )
  if (board.sources.sessions === 'not_permitted') {
    notes.append(el('div', 'hn-warn', 'Chưa cấp quyền history:read nên không đọc được token. Cập nhật plugin và chấp thuận quyền này.'))
  } else if (board.sources.sessions === 'unavailable') {
    notes.append(el('div', 'hn-warn', 'Orca này chưa có agent.listSessions nên không có số liệu token.'))
  }
  if (board.sources.antigravityTokens === 'local_db') {
    notes.append(el('div', null, 'Orca không ghi token cho Antigravity; số của Antigravity đọc từ file hội thoại của chính nó (agy-sessions), gồm cả token đọc từ cache như cách Orca tính Claude.'))
  } else if (board.sources.antigravityTokens === 'unavailable') {
    notes.append(el('div', 'hn-warn', 'Không đọc được file hội thoại Antigravity (agy-sessions) nên phiên Antigravity không có số liệu.'))
  }
  if (board.sources.work === 'unavailable') {
    notes.append(el('div', 'hn-warn', 'Không đọc được việc của bot qua Orca CLI; chỉ hiện phiên đã kết thúc.'))
  }
  if (model.status === 'error') notes.append(el('div', 'hn-warn', `Lần làm mới cuối lỗi: ${model.error}`))
  root.append(notes)

  const team = board.ranking.filter((r) => r.kind !== 'workspace')
  const others = board.ranking.filter((r) => r.kind === 'workspace')
  const rankBox = section('Bảng xếp hạng', 'bot gồm cả token của worker nó giao')
  if (team.length === 0) rankBox.append(el('div', 'hn-empty', 'Chưa có bot hay worker nào hoàn thành việc trong khoảng này.'))
  team.forEach((item, i) => rankBox.append(rankRow(i + 1, item)))
  root.append(rankBox)

  const entryBox = section('Việc vừa hoàn thành', `${board.entries.length} mục mới nhất`)
  if (board.entries.length === 0) entryBox.append(el('div', 'hn-empty', 'Chưa có việc nào hoàn thành.'))
  for (const entry of board.entries) entryBox.append(entryRow(entry))
  root.append(entryBox)

  if (others.length > 0) {
    const otherBox = section('Workspace không do bot giao', 'phiên bạn tự chạy')
    others.forEach((item, i) => otherBox.append(rankRow(i + 1, item)))
    root.append(otherBox)
  }

  const covBox = section('Độ phủ số liệu token', 'theo agent')
  for (const c of board.coverage) {
    const row = el('div', 'hn-cov-row')
    const pct = c.sessionsTotal > 0 ? c.sessionsWithData / c.sessionsTotal : 0
    const bar = el('div', 'hn-cov-bar')
    const fill = el('div', 'hn-cov-fill')
    fill.style.width = `${Math.round(pct * 100)}%`
    bar.append(fill)
    const label =
      c.sessionsWithData === 0
        ? `${c.sessionsTotal} phiên · không có số liệu`
        : `${c.sessionsWithData}/${c.sessionsTotal} phiên có số liệu`
    row.append(el('span', 'hn-agent', c.agent), bar, el('span', 'hn-sub', label))
    covBox.append(row)
  }
  if (board.coverage.length === 0) covBox.append(el('div', 'hn-empty', 'Không có phiên nào.'))
  root.append(covBox)
}
