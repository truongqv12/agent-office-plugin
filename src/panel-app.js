// Agent Office panel: wires the office scene, the team list, the Kanban of bot items and the honor
// board to the worker.
import { OfficeScene } from './panel/office-scene.js'
import { appearanceFor, drawCharacterSprite } from './panel/sprites.js'
import { renderHonors } from './panel/honors-view.js'
import { renderKanban } from './panel/kanban-view.js'
import { createDemoSnapshot } from './panel/demo.js'

const EMPTY_SNAPSHOT = {
  occupants: [],
  teams: [],
  counts: { total: 0, bots: 0, workers: 0, working: 0, attention: 0, idle: 0, finishedHidden: 0 },
  focusedWorkspaceId: null,
  truncated: false,
  links: 'none',
  generatedAt: 0
}

const bridge = typeof window.orca !== 'undefined' && window.orca?.plugin ? window.orca.plugin : null

const state = {
  real: EMPTY_SNAPSHOT,
  demoStep: 0,
  demoMode: false,
  demoTimer: null,
  loaded: false,
  filter: 'all',
  view: 'office',
  theme: detectTheme(),
  honors: { status: bridge ? 'loading' : 'offline', board: null, error: null },
  honorsInFlight: false,
  kanban: {
    status: bridge ? 'loading' : 'offline',
    board: null,
    error: null,
    /** Bot ids picked in the filter; empty means every bot. */
    selected: new Set(),
    detail: null,
    boardScroll: null
  },
  kanbanInFlight: false,
  toastTimer: null
}

const $ = (id) => document.getElementById(id)
const elCanvas = $('office-canvas')
const elOfficeView = $('office-view')
const elListView = $('list-view')
const elHonorsView = $('honors-view')
const elKanbanView = $('kanban-view')
const elOfficeControls = $('office-controls')
const elEmpty = $('empty-overlay')
const elTooltip = $('tooltip')
const elToast = $('toast')
const btnRefresh = $('btn-refresh')
const btnDemo = $('btn-demo')
const viewButtons = Array.from(document.querySelectorAll('.seg-btn'))
const filterButtons = Array.from(document.querySelectorAll('.filter-pill'))

const scene = new OfficeScene(elCanvas)
scene.setTheme(state.theme)

function detectTheme() {
  const root = document.documentElement
  if (root.classList.contains('light')) return 'light'
  if (root.classList.contains('dark')) return 'dark'
  return window.matchMedia?.('(prefers-color-scheme: light)').matches ? 'light' : 'dark'
}

function snapshot() {
  return state.demoMode ? createDemoSnapshot(state.demoStep) : state.real
}

function matchesFilter(occ) {
  if (state.filter === 'bots') return occ.kind === 'bot'
  if (state.filter === 'workers') return occ.kind === 'worker'
  if (state.filter === 'active') return occ.activity !== 'idle'
  return true
}

function statusLabel(occ) {
  if (occ.activity === 'working') return 'Đang làm'
  if (occ.activity === 'attention') {
    if (occ.rawState === 'permission') return 'Chờ cấp quyền'
    if (occ.rawState === 'blocked') return 'Bị chặn'
    return 'Cần bạn'
  }
  return 'Rảnh'
}

function formatDuration(sinceMs) {
  if (!sinceMs) return ''
  const sec = Math.max(0, Math.floor((Date.now() - sinceMs) / 1000))
  if (sec < 60) return `${sec} giây`
  const min = Math.floor(sec / 60)
  if (min < 60) return `${min} phút`
  const hr = Math.floor(min / 60)
  if (hr < 24) return `${hr} giờ ${min % 60 ? `${min % 60} phút` : ''}`.trim()
  return `${Math.floor(hr / 24)} ngày`
}

function showToast(message) {
  elToast.textContent = message
  elToast.classList.remove('hidden')
  if (state.toastTimer) clearTimeout(state.toastTimer)
  state.toastTimer = setTimeout(() => elToast.classList.add('hidden'), 2400)
}

// ---------- Rendering ----------

function updateHud(snap) {
  const c = snap.counts
  $('count-working').textContent = String(c.working)
  $('count-attention').textContent = String(c.attention)
  $('count-idle').textContent = String(c.idle)
  $('chip-attention').classList.toggle('has-attention', c.attention > 0)
  $('count-finished').textContent = String(c.finishedHidden)
  $('chip-finished').classList.toggle('hidden', c.finishedHidden === 0)
  $('fcount-all').textContent = String(c.total)
  $('fcount-bots').textContent = String(c.bots)
  $('fcount-workers').textContent = String(c.workers)
  $('fcount-active').textContent = String(c.working + c.attention)
  for (const b of filterButtons) b.classList.toggle('active', b.dataset.filter === state.filter)
  for (const b of viewButtons) {
    const on = b.dataset.view === state.view
    b.classList.toggle('active', on)
    b.setAttribute('aria-selected', String(on))
  }
  $('demo-banner').classList.toggle('hidden', !state.demoMode)
  btnDemo.classList.toggle('active', state.demoMode)
  btnDemo.setAttribute('aria-pressed', String(state.demoMode))
  elOfficeControls.classList.toggle('hidden', state.view === 'honors' || state.view === 'kanban')
  elOfficeView.classList.toggle('hidden', state.view !== 'office')
  elListView.classList.toggle('hidden', state.view !== 'list')
  elKanbanView.classList.toggle('hidden', state.view !== 'kanban')
  elHonorsView.classList.toggle('hidden', state.view !== 'honors')
  updateKanbanBadge()

  const empty = state.view === 'office' && snap.occupants.length === 0
  elEmpty.classList.toggle('hidden', !empty)
  if (empty) {
    $('empty-title').textContent = state.loaded ? 'Văn phòng đang trống' : 'Đang mở cửa văn phòng…'
    $('empty-sub').textContent = state.loaded
      ? 'Tạo bot hoặc giao việc cho worker trong Orca để họ vào văn phòng.'
      : 'Đang đọc bot và worker từ Orca…'
  }
}

/** Applies a snapshot everywhere; `animate` lets workers walk in and out. */
function applySnapshot(animate) {
  const snap = snapshot()
  scene.setFilter(matchesFilter)
  scene.setSnapshot(snap, animate)
  updateHud(snap)
  if (state.view === 'list') renderList(snap)
}

function render() {
  const snap = snapshot()
  scene.setFilter(matchesFilter)
  scene.setVisible(state.view === 'office')
  updateHud(snap)
  if (state.view === 'list') renderList(snap)
  if (state.view === 'honors') renderHonors(elHonorsView, state.demoMode ? { status: 'demo' } : state.honors)
  if (state.view === 'kanban') renderKanbanView()
}

// ---------- Kanban ----------

function updateKanbanBadge() {
  const badge = $('kanban-badge')
  const n = state.demoMode ? 0 : state.kanban.board?.counts?.needs_you ?? 0
  badge.textContent = String(n)
  badge.classList.toggle('hidden', n === 0)
  badge.title = `${n} item đang cần bạn`
}

const kanbanHandlers = {
  onToggleBot(id) {
    const sel = state.kanban.selected
    if (sel.has(id)) sel.delete(id)
    else sel.add(id)
    renderKanbanView()
  },
  onClearFilter() {
    state.kanban.selected.clear()
    renderKanbanView()
  },
  onOpenCard(number) {
    state.kanban.detail = { number, status: 'loading', data: null, error: null }
    renderKanbanView()
    void fetchKanbanItem(number)
  },
  onCloseDetail() {
    state.kanban.detail = null
    renderKanbanView()
  },
  onOpenUrl(url) {
    void openExternal(url)
  },
  onOpenWorkspace(workspaceId, name) {
    void openWorkspace(workspaceId, name)
  }
}

function renderKanbanView() {
  const model = state.demoMode ? { ...state.kanban, status: 'demo' } : state.kanban
  renderKanban(elKanbanView, model, kanbanHandlers)
}

function applyKanbanBoard(board) {
  if (!board || !Array.isArray(board.cards)) return
  const before = state.kanban.board
  state.kanban.board = board
  state.kanban.status = 'ready'
  state.kanban.error = null
  // Drop filter picks for bots that no longer have items, so nothing stays hidden by a stale pick.
  const present = new Set(board.cards.map((c) => c.botId))
  for (const id of [...state.kanban.selected]) if (!present.has(id)) state.kanban.selected.delete(id)
  // An open item that changed is read again so its activity stays current.
  const d = state.kanban.detail
  if (d && d.status !== 'loading') {
    const was = before?.cards.find((c) => c.number === d.number)
    const now = board.cards.find((c) => c.number === d.number)
    if (now && (!was || was.lastEventId !== now.lastEventId || was.status !== now.status)) void fetchKanbanItem(d.number)
  }
  updateKanbanBadge()
  if (state.view === 'kanban') renderKanbanView()
}

async function fetchKanban(force) {
  if (!bridge || state.kanbanInFlight) return
  state.kanbanInFlight = true
  if (force) btnRefresh.classList.add('spinning')
  try {
    applyKanbanBoard(await bridge.request('kanban.board', force ? { force: true } : undefined))
  } catch (err) {
    state.kanban.status = 'error'
    state.kanban.error = err?.message || String(err)
    if (state.view === 'kanban') renderKanbanView()
  } finally {
    state.kanbanInFlight = false
    btnRefresh.classList.remove('spinning')
  }
}

async function fetchKanbanItem(number) {
  if (!bridge) return
  try {
    const data = await bridge.request('kanban.item', { number })
    const d = state.kanban.detail
    if (!d || d.number !== number) return
    state.kanban.detail = { number, status: 'ready', data, error: null }
  } catch (err) {
    const d = state.kanban.detail
    if (!d || d.number !== number) return
    state.kanban.detail = { ...d, status: 'error', error: err?.message || String(err) }
  }
  if (state.view === 'kanban') renderKanbanView()
}

/** Only http(s) links reach the browser; Orca asks before opening a host it has not allowed. */
async function openExternal(url) {
  if (!/^https?:\/\//i.test(url || '')) return
  const shell = window.orca?.shell
  if (!shell?.openExternal) {
    showToast('Orca này không mở được liên kết ngoài')
    return
  }
  try {
    const res = await shell.openExternal(url)
    if (res && res.opened === false) showToast('Đã huỷ mở liên kết')
  } catch (err) {
    showToast(`Không mở được liên kết: ${err?.message || String(err)}`)
  }
}

async function openWorkspace(workspaceId, name) {
  if (!bridge) return
  try {
    const res = await bridge.request('office.focus', { workspaceId })
    showToast(res?.ok ? `Đã mở ${name}` : res?.error || `Không mở được ${name}`)
  } catch (err) {
    showToast(`Không mở được: ${err?.message || String(err)}`)
  }
}

function miniAvatar(occ) {
  const c = document.createElement('canvas')
  c.width = 26
  c.height = 26
  c.className = 'roster-avatar'
  const g = c.getContext('2d')
  g.imageSmoothingEnabled = false
  g.scale(1.3, 1.3)
  drawCharacterSprite(
    g,
    10,
    19,
    appearanceFor(occ),
    {
      walking: false,
      walkPhase: 0,
      posture: occ.activity === 'attention' ? 'waving' : 'standing',
      facing: 'down',
      activity: 'none',
      rawState: occ.rawState,
      isHovered: false,
      isFocused: false,
      animSeed: 0,
      theme: state.theme
    },
    0
  )
  return c
}

function renderList(snap) {
  elListView.textContent = ''
  const visible = snap.occupants.filter(matchesFilter)
  if (visible.length === 0) {
    const empty = document.createElement('div')
    empty.className = 'list-empty'
    empty.textContent = snap.occupants.length === 0 ? 'Chưa có bot hay worker nào.' : 'Không ai khớp bộ lọc này.'
    elListView.appendChild(empty)
    return
  }
  const teams = [...snap.teams].sort((a, b) => a.seat - b.seat)
  for (const team of teams) {
    const members = visible.filter((o) => o.teamId === team.id)
    if (members.length === 0) continue
    const head = document.createElement('div')
    head.className = 'team-head'
    const dot = document.createElement('span')
    dot.className = `team-dot ${team.kind === 'bot' ? 'kind-bot' : 'kind-worker'}`
    const name = document.createElement('span')
    name.textContent = team.name
    const meta = document.createElement('span')
    meta.className = 'team-meta'
    const workers = members.filter((m) => m.kind === 'worker').length + team.overflow
    meta.textContent = team.kind === 'bot' ? `${workers} worker đang chạy` : 'worker không gắn bot'
    head.append(dot, name, meta)
    elListView.appendChild(head)
    for (const occ of members) elListView.appendChild(rosterRow(occ))
  }
}

function rosterRow(occ) {
  const row = document.createElement('button')
  row.type = 'button'
  row.className = `roster-row${occ.isFocused ? ' focused' : ''}`
  row.setAttribute('role', 'listitem')
  row.addEventListener('click', () => void focusOccupant(occ))
  row.appendChild(miniAvatar(occ))
  const body = document.createElement('div')
  body.className = 'roster-body'
  const head = document.createElement('div')
  head.className = 'roster-head'
  const name = document.createElement('span')
  name.className = 'roster-name'
  name.textContent = occ.name
  const badge = document.createElement('span')
  badge.className = `kind-badge kind-${occ.kind}`
  badge.textContent = occ.kind === 'bot' ? 'Bot' : 'Worker'
  head.append(name, badge)
  if (occ.unread) {
    const dot = document.createElement('span')
    dot.className = 'unread-dot'
    dot.title = 'Có hoạt động chưa xem'
    head.appendChild(dot)
  }
  body.appendChild(head)
  const metaParts = [occ.kind === 'worker' ? occ.branch : null, occ.agentKind, occ.liveAgents > 1 ? `${occ.liveAgents} agent` : null].filter(Boolean)
  if (metaParts.length) {
    const meta = document.createElement('div')
    meta.className = 'roster-meta'
    meta.textContent = metaParts.join(' · ')
    body.appendChild(meta)
  }
  if (occ.taskTitle) {
    const task = document.createElement('div')
    task.className = 'roster-task'
    task.textContent = occ.taskTitle
    body.appendChild(task)
  }
  const right = document.createElement('div')
  right.className = 'roster-right'
  const pill = document.createElement('span')
  pill.className = `status-pill status-${occ.activity}`
  pill.textContent = statusLabel(occ)
  right.appendChild(pill)
  const dur = occ.activity !== 'idle' ? formatDuration(occ.sinceMs) : ''
  if (dur) {
    const t = document.createElement('span')
    t.className = 'roster-time'
    t.textContent = dur
    right.appendChild(t)
  }
  row.append(body, right)
  return row
}

function renderTooltip(occ, clientX, clientY) {
  if (!occ) {
    elTooltip.classList.add('hidden')
    return
  }
  elTooltip.textContent = ''
  const header = document.createElement('div')
  header.className = 'tt-header'
  const name = document.createElement('span')
  name.className = 'tt-name'
  name.textContent = occ.name
  const badge = document.createElement('span')
  badge.className = `kind-badge kind-${occ.kind}`
  badge.textContent = occ.kind === 'bot' ? 'Bot' : 'Worker'
  header.append(name, badge)
  elTooltip.appendChild(header)
  const rows = [
    ['Trạng thái', statusLabel(occ)],
    occ.kind === 'worker' && occ.ownerBot ? ['Bot giao việc', occ.ownerBot] : null,
    occ.project ? ['Dự án', occ.project] : null,
    occ.kind === 'worker' && occ.branch ? ['Nhánh', occ.branch] : null,
    occ.agentKind ? ['Agent', occ.agentKind] : null,
    occ.activity !== 'idle' && occ.sinceMs ? ['Thời gian', formatDuration(occ.sinceMs)] : null
  ].filter(Boolean)
  for (const [k, v] of rows) {
    const row = document.createElement('div')
    row.className = 'tt-row'
    const a = document.createElement('span')
    a.textContent = k
    const b = document.createElement('span')
    b.textContent = v
    row.append(a, b)
    elTooltip.appendChild(row)
  }
  if (occ.taskTitle) {
    const task = document.createElement('div')
    task.className = 'tt-task'
    task.textContent = occ.taskTitle
    elTooltip.appendChild(task)
  }
  const hint = document.createElement('div')
  hint.className = 'tt-hint'
  hint.textContent = state.demoMode ? 'Nhân vật demo' : 'Bấm để mở trong Orca'
  elTooltip.appendChild(hint)
  elTooltip.classList.remove('hidden')
  const stage = elTooltip.parentElement.getBoundingClientRect()
  const w = elTooltip.offsetWidth || 200
  const h = elTooltip.offsetHeight || 110
  let left = clientX - stage.left + 12
  let top = clientY - stage.top + 12
  if (left + w > stage.width - 6) left = Math.max(6, clientX - stage.left - w - 12)
  if (top + h > stage.height - 6) top = Math.max(6, clientY - stage.top - h - 12)
  elTooltip.style.left = `${Math.round(left)}px`
  elTooltip.style.top = `${Math.round(top)}px`
}

// ---------- Worker bridge ----------

async function fetchSnapshot(force) {
  if (!bridge) {
    state.loaded = true
    render()
    return
  }
  if (force) btnRefresh.classList.add('spinning')
  try {
    const snap = await bridge.request('office.snapshot', force ? { force: true } : undefined)
    if (snap && Array.isArray(snap.occupants)) {
      const animate = state.loaded
      state.real = snap
      state.loaded = true
      if (!state.demoMode) applySnapshot(animate)
    }
  } catch (err) {
    state.loaded = true
    showToast(`Không tải được văn phòng: ${err?.message || String(err)}`)
    render()
  } finally {
    btnRefresh.classList.remove('spinning')
  }
}

async function fetchHonors(force) {
  if (!bridge || state.honorsInFlight) return
  state.honorsInFlight = true
  if (!state.honors.board) state.honors = { status: 'loading', board: null, error: null }
  if (state.view === 'honors') render()
  if (force) btnRefresh.classList.add('spinning')
  try {
    const board = await bridge.request('office.honors', force ? { force: true } : undefined)
    state.honors = { status: 'ready', board, error: null }
  } catch (err) {
    state.honors = { status: 'error', board: state.honors.board, error: err?.message || String(err) }
  } finally {
    state.honorsInFlight = false
    btnRefresh.classList.remove('spinning')
    if (state.view === 'honors') render()
  }
}

async function focusOccupant(occ) {
  if (state.demoMode) {
    showToast(`Demo: ${occ.name} (${statusLabel(occ)})`)
    return
  }
  if (!bridge) return
  try {
    const res = await bridge.request('office.focus', { workspaceId: occ.workspaceId, terminalId: occ.terminalId })
    showToast(res?.ok ? `Đã mở ${occ.name}` : res?.error || `Không mở được ${occ.name}`)
  } catch (err) {
    showToast(`Không mở được: ${err?.message || String(err)}`)
  }
}

function setDemoMode(enabled) {
  state.demoMode = enabled
  if (state.demoTimer) clearInterval(state.demoTimer)
  state.demoTimer = null
  state.demoStep = 0
  if (enabled) {
    state.demoTimer = setInterval(() => {
      state.demoStep = (state.demoStep + 1) % 3
      applySnapshot(true)
    }, 9000)
  }
  applySnapshot(false)
  render()
}

// ---------- Events ----------

for (const b of viewButtons) {
  b.addEventListener('click', () => {
    state.view = b.dataset.view
    elTooltip.classList.add('hidden')
    render()
    if (state.view === 'honors' && !state.demoMode) void fetchHonors(false)
    if (state.view === 'kanban' && !state.demoMode) void fetchKanban(false)
  })
}

for (const b of filterButtons) {
  b.addEventListener('click', () => {
    state.filter = b.dataset.filter || 'all'
    elTooltip.classList.add('hidden')
    render()
  })
}

btnDemo.addEventListener('click', () => setDemoMode(!state.demoMode))
$('btn-exit-demo').addEventListener('click', () => setDemoMode(false))
$('btn-empty-demo').addEventListener('click', () => setDemoMode(true))
$('btn-empty-refresh').addEventListener('click', () => void fetchSnapshot(true))
btnRefresh.addEventListener('click', () => {
  if (state.view === 'honors') void fetchHonors(true)
  else if (state.view === 'kanban') {
    void fetchKanban(true)
    const d = state.kanban.detail
    if (d) void fetchKanbanItem(d.number)
  } else void fetchSnapshot(true)
})

elCanvas.addEventListener('mousemove', (ev) => {
  const rect = elCanvas.getBoundingClientRect()
  const hit = scene.hitTest(ev.clientX - rect.left, ev.clientY - rect.top)
  scene.setHovered(hit ? hit.id : null)
  elCanvas.classList.toggle('clickable', Boolean(hit))
  renderTooltip(hit, ev.clientX, ev.clientY)
})

elCanvas.addEventListener('mouseleave', () => {
  scene.setHovered(null)
  elCanvas.classList.remove('clickable')
  elTooltip.classList.add('hidden')
})

elCanvas.addEventListener('click', (ev) => {
  const rect = elCanvas.getBoundingClientRect()
  const hit = scene.hitTest(ev.clientX - rect.left, ev.clientY - rect.top)
  if (hit) void focusOccupant(hit)
})

new ResizeObserver(() => scene.resize(elOfficeView.clientWidth)).observe(elOfficeView)

function onThemeChange(next) {
  state.theme = next
  scene.setTheme(next)
  if (state.view === 'list') renderList(snapshot())
}

if (window.orca?.on) {
  window.orca.on('theme', (t) => {
    onThemeChange(t?.colorScheme === 'light' || t?.colorScheme === 'dark' ? t.colorScheme : detectTheme())
  })
}
new MutationObserver(() => onThemeChange(detectTheme())).observe(document.documentElement, {
  attributes: true,
  attributeFilter: ['class']
})
window.matchMedia?.('(prefers-color-scheme: light)').addEventListener('change', () => onThemeChange(detectTheme()))

if (bridge?.on) {
  bridge.on('office.updated', (snap) => {
    if (!snap || !Array.isArray(snap.occupants)) return
    const animate = state.loaded
    state.real = snap
    state.loaded = true
    if (!state.demoMode) applySnapshot(animate)
  })
  bridge.on('kanban.updated', (board) => applyKanbanBoard(board))
}

// Relative times in the list, the Kanban and the honor board; no host calls.
setInterval(() => {
  if (state.view === 'list') renderList(snapshot())
  if (state.view === 'kanban') renderKanbanView()
  if (state.view === 'honors') render()
}, 30_000)

scene.resize(elOfficeView.clientWidth)
applySnapshot(false)
render()
void fetchSnapshot(false)
// Read once at start so the tab shows how many items need you; the worker pushes changes after.
void fetchKanban(false)
