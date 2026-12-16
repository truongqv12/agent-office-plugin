// Agent Office — Animated 2D Pixel Art Office Canvas & Roster UI
// 100% offline, procedural pixel art, HiDPI-aware, theme-aware, zero external network calls.

const PIXEL_SCALE = 2
const TOP_WALL_H = 26
const DESK_BAY_W = 62
const DESK_BAY_H = 52
const DESK_GAP_X = 4
const DESK_GAP_Y = 6
const ROOM_PAD_X = 8
const LOUNGE_DIVIDER_H = 14
const LOUNGE_H = 68

// Deterministic character appearance palettes
const SKIN_TONES = [
  { base: '#f7d5b8', shade: '#dfa983' },
  { base: '#e8b992', shade: '#c98f63' },
  { base: '#cf9569', shade: '#a86f47' },
  { base: '#9e6844', shade: '#784a2d' },
  { base: '#6e4730', shade: '#4f311f' },
  { base: '#f2c7a8', shade: '#d49d79' }
]

const HAIR_COLORS = [
  '#232634',
  '#4a2e1f',
  '#7c4a26',
  '#b66a2e',
  '#d8b25a',
  '#8e98ad',
  '#47558e',
  '#9c3f58'
]

const SHIRT_COLORS = [
  { main: '#3b82f6', shade: '#2563eb', hi: '#60a5fa' },
  { main: '#10b981', shade: '#059669', hi: '#34d399' },
  { main: '#8b5cf6', shade: '#6d28d9', hi: '#a78bfa' },
  { main: '#ec4899', shade: '#be185d', hi: '#f472b6' },
  { main: '#f97316', shade: '#c2410c', hi: '#fb923c' },
  { main: '#14b8a6', shade: '#0f766e', hi: '#2dd4bf' },
  { main: '#eab308', shade: '#a16207', hi: '#facc15' },
  { main: '#ef4444', shade: '#b91c1c', hi: '#f87171' },
  { main: '#06b6d4', shade: '#0e7490', hi: '#22d3ee' },
  { main: '#6366f1', shade: '#4338ca', hi: '#818cf8' }
]

const PANTS_COLORS = ['#262d3d', '#334155', '#3f3f46', '#1e3a5f', '#44403c', '#2e294e']

const BOT_VISOR_COLORS = ['#38bdf8', '#2dd4bf', '#a78bfa', '#34d399', '#fbbf24']

const PALETTES = {
  dark: {
    backdrop: '#13161f',
    wallTop: '#242938',
    wallMid: '#1e2331',
    wallTrim: '#343c52',
    baseboard: '#171b26',
    floorA: '#232735',
    floorB: '#262b3a',
    floorLine: '#1d212e',
    loungeFloorA: '#252330',
    loungeFloorB: '#292635',
    matFill: '#1a1e2a',
    matBorder: '#2e3549',
    deskTop: '#6b4c36',
    deskTopHi: '#7e5c43',
    deskFront: '#4a3323',
    deskLeg: '#2b1d14',
    monitorCase: '#151923',
    monitorStand: '#374151',
    screenOff: '#1c2231',
    screenGlow: 'rgba(56, 189, 248, 0.14)',
    screenAlertGlow: 'rgba(245, 158, 11, 0.22)',
    keyboard: '#31384a',
    chair: '#374057',
    chairHi: '#4a5674',
    rugOuter: '#5b2e48',
    rugInner: '#783d5e',
    rugPattern: '#9a587c',
    rugFringe: '#c4a7b8',
    sofaBase: '#2d5163',
    sofaCushion: '#3a687f',
    sofaHi: '#4d829c',
    counterTop: '#52463d',
    counterFront: '#38302a',
    espressoBody: '#8a95a8',
    espressoDark: '#4d5668',
    plantPot: '#a85a3a',
    plantPotShade: '#7d4027',
    leafDark: '#1c6b43',
    leafMid: '#279158',
    leafHi: '#45b876',
    windowSky: '#0f172a',
    windowFrame: '#3e475e',
    windowLight: 'rgba(147, 197, 253, 0.06)',
    lampGlow: 'rgba(251, 191, 36, 0.16)',
    whiteboardBg: '#dbe4f0',
    whiteboardFrame: '#475569',
    shadow: 'rgba(0, 0, 0, 0.34)',
    plateBg: 'rgba(15, 18, 26, 0.84)',
    plateBorder: 'rgba(255, 255, 255, 0.14)',
    plateText: '#e6ecf8',
    pillBg: 'rgba(17, 22, 34, 0.9)',
    pillBorder: 'rgba(148, 163, 184, 0.3)',
    pillText: '#e2e8f0',
    focusRing: '#38bdf8',
    hoverRing: '#f8fafc',
    alertBg: '#f59e0b',
    alertBorder: '#fef3c7',
    alertText: '#1f1300',
    doneBg: '#16a34a',
    doneText: '#f0fdf4'
  },
  light: {
    backdrop: '#eee8dc',
    wallTop: '#dfd6c5',
    wallMid: '#ece5d7',
    wallTrim: '#c7baa3',
    baseboard: '#b7a88f',
    floorA: '#e4d5bc',
    floorB: '#decda8',
    floorLine: '#d2bf9b',
    loungeFloorA: '#dfd0b8',
    loungeFloorB: '#d9c8ae',
    matFill: '#cfc0a6',
    matBorder: '#bcae94',
    deskTop: '#b98856',
    deskTopHi: '#cc9b68',
    deskFront: '#8f643a',
    deskLeg: '#674627',
    monitorCase: '#27303f',
    monitorStand: '#64748b',
    screenOff: '#334155',
    screenGlow: 'rgba(14, 165, 233, 0.12)',
    screenAlertGlow: 'rgba(217, 119, 6, 0.2)',
    keyboard: '#475569',
    chair: '#4b5b73',
    chairHi: '#64748b',
    rugOuter: '#c26d53',
    rugInner: '#d8876d',
    rugPattern: '#e8b09c',
    rugFringe: '#f5ece4',
    sofaBase: '#457b7d',
    sofaCushion: '#579698',
    sofaHi: '#74b2b4',
    counterTop: '#9c7856',
    counterFront: '#7a5c40',
    espressoBody: '#cbd5e1',
    espressoDark: '#64748b',
    plantPot: '#c46c47',
    plantPotShade: '#9a4f30',
    leafDark: '#1f7a4c',
    leafMid: '#2da365',
    leafHi: '#56c788',
    windowSky: '#7dd3fc',
    windowFrame: '#b5a48a',
    windowLight: 'rgba(255, 248, 220, 0.26)',
    lampGlow: 'rgba(245, 158, 11, 0.14)',
    whiteboardBg: '#f8fafc',
    whiteboardFrame: '#94a3b8',
    shadow: 'rgba(60, 42, 20, 0.18)',
    plateBg: 'rgba(255, 253, 248, 0.9)',
    plateBorder: 'rgba(31, 36, 48, 0.18)',
    plateText: '#1e2430',
    pillBg: 'rgba(255, 255, 255, 0.94)',
    pillBorder: 'rgba(31, 36, 48, 0.18)',
    pillText: '#1e2430',
    focusRing: '#0284c7',
    hoverRing: '#1e2430',
    alertBg: '#f59e0b',
    alertBorder: '#78350f',
    alertText: '#1f1300',
    doneBg: '#16a34a',
    doneText: '#ffffff'
  }
}

// ---------- Deterministic helpers ----------

function hashString(str) {
  let h = 2166136261 >>> 0
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i)
    h = Math.imul(h, 16777619) >>> 0
  }
  return h
}

function appearanceFor(occupant) {
  const h = hashString(occupant.name || occupant.id)
  const skin = SKIN_TONES[h % SKIN_TONES.length]
  const hairColor = HAIR_COLORS[(h >>> 4) % HAIR_COLORS.length]
  const hairStyle = (h >>> 8) % 6
  const shirt = SHIRT_COLORS[(h >>> 12) % SHIRT_COLORS.length]
  const pants = PANTS_COLORS[(h >>> 16) % PANTS_COLORS.length]
  const accessory = occupant.kind === 'bot' ? 'bot' : ['none', 'headphones', 'glasses', 'cap', 'beanie'][(h >>> 20) % 5]
  const visorColor = BOT_VISOR_COLORS[(h >>> 24) % BOT_VISOR_COLORS.length]
  return { skin, hairColor, hairStyle, shirt, pants, accessory, visorColor }
}

function truncateText(text, maxLen) {
  if (!text) return ''
  if (text.length <= maxLen) return text
  return `${text.slice(0, Math.max(1, maxLen - 1))}…`
}

function formatDuration(sinceMs) {
  if (!sinceMs || sinceMs <= 0) return ''
  const diffSec = Math.max(0, Math.floor((Date.now() - sinceMs) / 1000))
  if (diffSec < 60) return `${diffSec}s`
  const min = Math.floor(diffSec / 60)
  if (min < 60) return `${min}m`
  const hr = Math.floor(min / 60)
  const remMin = min % 60
  if (hr < 24) return remMin > 0 ? `${hr}h ${remMin}m` : `${hr}h`
  const days = Math.floor(hr / 24)
  return `${days}d`
}

function statusLabel(occ) {
  if (occ.activity === 'working') return 'Working'
  if (occ.activity === 'attention') {
    if (occ.rawState === 'permission') return 'Permission'
    if (occ.rawState === 'blocked') return 'Blocked'
    return 'Needs You'
  }
  if (occ.rawState === 'done') return 'Done'
  return 'Idle'
}

// ---------- Demo occupants ----------

function createDemoSnapshot() {
  const now = Date.now()
  const occupants = [
    {
      id: 'demo::bot-architect',
      workspaceId: 'demo-ws-1',
      terminalId: 'demo-t-1',
      name: 'Architect',
      kind: 'bot',
      project: 'Bots',
      branch: null,
      agentKind: 'antigravity',
      activity: 'working',
      rawState: 'working',
      taskTitle: 'Reviewing system design',
      unread: false,
      sinceMs: now - 4 * 60 * 1000,
      isFocused: true,
      terminalCount: 1,
      hostId: 'local'
    },
    {
      id: 'demo::bot-reviewer',
      workspaceId: 'demo-ws-2',
      terminalId: 'demo-t-2',
      name: 'PR Reviewer',
      kind: 'bot',
      project: 'Bots',
      branch: null,
      agentKind: 'claude',
      activity: 'attention',
      rawState: 'waiting',
      taskTitle: 'Approve schema migration?',
      unread: true,
      sinceMs: now - 52 * 1000,
      isFocused: false,
      terminalCount: 1,
      hostId: 'local'
    },
    {
      id: 'demo::bot-release',
      workspaceId: 'demo-ws-3',
      terminalId: 'demo-t-3',
      name: 'Release Bot',
      kind: 'bot',
      project: 'Bots',
      branch: null,
      agentKind: 'codex',
      activity: 'idle',
      rawState: 'done',
      taskTitle: 'Tagged v1.4.2 cleanly',
      unread: false,
      sinceMs: now - 11 * 60 * 1000,
      isFocused: false,
      terminalCount: 1,
      hostId: 'local'
    },
    {
      id: 'demo::wk-pixel',
      workspaceId: 'demo-ws-4',
      terminalId: 'demo-t-4',
      name: 'pixel-office',
      kind: 'worker',
      project: 'agent-office',
      branch: 'feat/pixel-office',
      agentKind: 'antigravity',
      activity: 'working',
      rawState: 'working',
      taskTitle: 'Animating coffee steam',
      unread: false,
      sinceMs: now - 8 * 60 * 1000,
      isFocused: false,
      terminalCount: 2,
      hostId: 'local'
    },
    {
      id: 'demo::wk-auth',
      workspaceId: 'demo-ws-5',
      terminalId: 'demo-t-5',
      name: 'fix-auth',
      kind: 'worker',
      project: 'web-app',
      branch: 'fix/token-refresh',
      agentKind: 'claude',
      activity: 'attention',
      rawState: 'permission',
      taskTitle: 'Run integration tests',
      unread: true,
      sinceMs: now - 28 * 1000,
      isFocused: false,
      terminalCount: 1,
      hostId: 'local'
    },
    {
      id: 'demo::wk-perf',
      workspaceId: 'demo-ws-6',
      terminalId: 'demo-t-6',
      name: 'canvas-perf',
      kind: 'worker',
      project: 'studio-core',
      branch: 'perf/batch-draw',
      agentKind: 'codex',
      activity: 'working',
      rawState: 'working',
      taskTitle: 'Profiling frame times',
      unread: false,
      sinceMs: now - 2 * 60 * 1000,
      isFocused: false,
      terminalCount: 1,
      hostId: 'local'
    },
    {
      id: 'demo::wk-docs',
      workspaceId: 'demo-ws-7',
      terminalId: null,
      name: 'docs-refresh',
      kind: 'worker',
      project: 'studio-core',
      branch: 'docs/plugin-guide',
      agentKind: null,
      activity: 'idle',
      rawState: 'inactive',
      taskTitle: null,
      unread: false,
      sinceMs: now - 37 * 60 * 1000,
      isFocused: false,
      terminalCount: 0,
      hostId: 'local'
    }
  ]

  return summarizeSnapshot(occupants, 'demo-ws-1')
}

function summarizeSnapshot(occupants, focusedWorkspaceId) {
  let bots = 0
  let workers = 0
  let working = 0
  let attention = 0
  let idle = 0
  for (const occ of occupants) {
    if (occ.kind === 'bot') bots += 1
    else workers += 1
    if (occ.activity === 'working') working += 1
    else if (occ.activity === 'attention') attention += 1
    else idle += 1
  }
  return {
    occupants,
    counts: { total: occupants.length, bots, workers, working, attention, idle },
    focusedWorkspaceId,
    truncated: false,
    generatedAt: Date.now()
  }
}

// ---------- State ----------

const state = {
  realSnapshot: summarizeSnapshot([], null),
  demoSnapshot: createDemoSnapshot(),
  demoMode: false,
  hasLoadedOnce: false,
  filter: 'all', // 'all' | 'bots' | 'workers' | 'active'
  view: 'office', // 'office' | 'list'
  theme: detectTheme(),
  hoveredId: null,
  pointerX: 0,
  pointerY: 0,
  pointerInCanvas: false,
  actors: new Map(), // id -> Actor
  ripples: [], // { x, y, age, color }
  steamParticles: [],
  layout: null,
  lastFrameMs: performance.now(),
  elapsedSec: 0,
  demoCycleTimer: null,
  demoStep: 0,
  toastTimer: null
}

function detectTheme() {
  const root = document.documentElement
  if (root.classList.contains('light')) return 'light'
  if (root.classList.contains('dark')) return 'dark'
  if (window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches) {
    return 'light'
  }
  return 'dark'
}

function activeSnapshot() {
  return state.demoMode ? state.demoSnapshot : state.realSnapshot
}

function filteredOccupants() {
  const all = activeSnapshot().occupants
  if (state.filter === 'bots') return all.filter((o) => o.kind === 'bot')
  if (state.filter === 'workers') return all.filter((o) => o.kind === 'worker')
  if (state.filter === 'active') return all.filter((o) => o.activity !== 'idle')
  return all
}

// ---------- DOM References ----------

const elCanvas = document.getElementById('office-canvas')
const elOfficeView = document.getElementById('office-view')
const elListView = document.getElementById('list-view')
const elEmptyOverlay = document.getElementById('empty-overlay')
const elEmptyTitle = document.getElementById('empty-title')
const elEmptySub = document.getElementById('empty-sub')
const elDemoBanner = document.getElementById('demo-banner')
const elTooltip = document.getElementById('tooltip')
const elToast = document.getElementById('toast')
const elCountWorking = document.getElementById('count-working')
const elCountAttention = document.getElementById('count-attention')
const elCountIdle = document.getElementById('count-idle')
const elChipAttention = document.getElementById('chip-attention')
const elFCountAll = document.getElementById('fcount-all')
const elFCountBots = document.getElementById('fcount-bots')
const elFCountWorkers = document.getElementById('fcount-workers')
const elFCountActive = document.getElementById('fcount-active')
const btnViewOffice = document.getElementById('btn-view-office')
const btnViewList = document.getElementById('btn-view-list')
const btnDemo = document.getElementById('btn-demo')
const btnExitDemo = document.getElementById('btn-exit-demo')
const btnRefresh = document.getElementById('btn-refresh')
const btnEmptyDemo = document.getElementById('btn-empty-demo')
const btnEmptyRefresh = document.getElementById('btn-empty-refresh')
const filterButtons = Array.from(document.querySelectorAll('.filter-pill'))

const ctx = elCanvas.getContext('2d', { alpha: false })

function showToast(message) {
  elToast.textContent = message
  elToast.classList.remove('hidden')
  if (state.toastTimer) clearTimeout(state.toastTimer)
  state.toastTimer = setTimeout(() => {
    elToast.classList.add('hidden')
    state.toastTimer = null
  }, 2400)
}

// ---------- Layout Engine ----------

function computeLayout(cssWidth, occupantCount) {
  const vw = Math.max(140, Math.floor(cssWidth / PIXEL_SCALE))
  const usableW = vw - ROOM_PAD_X * 2
  const cols = Math.max(2, Math.min(5, Math.floor((usableW + DESK_GAP_X) / (DESK_BAY_W + DESK_GAP_X))))
  const minDesks = Math.max(cols * 2, occupantCount)
  const rows = Math.max(2, Math.ceil(minDesks / cols))

  const gridW = cols * DESK_BAY_W + (cols - 1) * DESK_GAP_X
  const startX = Math.floor((vw - gridW) / 2)
  const deskZoneTop = TOP_WALL_H + 8
  const desks = []

  for (let r = 0; r < rows; r += 1) {
    for (let c = 0; c < cols; c += 1) {
      const bx = startX + c * (DESK_BAY_W + DESK_GAP_X)
      const by = deskZoneTop + r * (DESK_BAY_H + DESK_GAP_Y)
      desks.push({
        index: r * cols + c,
        row: r,
        col: c,
        x: bx,
        y: by,
        w: DESK_BAY_W,
        h: DESK_BAY_H,
        deskX: bx + 7,
        deskY: by + 6,
        deskW: 48,
        deskH: 18,
        seatX: bx + 31,
        seatY: by + 30,
        alertX: bx + 48,
        alertY: by + 33,
        aisleY: by + DESK_BAY_H - 2,
        propType: (r * 7 + c * 3) % 4
      })
    }
  }

  const deskZoneBottom = deskZoneTop + rows * DESK_BAY_H + Math.max(0, rows - 1) * DESK_GAP_Y
  const loungeTop = deskZoneBottom + LOUNGE_DIVIDER_H
  const vh = loungeTop + LOUNGE_H + 8

  // Create cozy lounge spots (coffee bar, sofa cushions, rug hangout, plant corner)
  const coffeeX = ROOM_PAD_X + 6
  const coffeeY = loungeTop + 10
  const sofaW = Math.min(58, Math.max(42, Math.floor(vw * 0.34)))
  const sofaX = Math.max(coffeeX + 42, vw - ROOM_PAD_X - sofaW - 14)
  const sofaY = loungeTop + 14

  const loungeSpots = [
    { x: coffeeX + 28, y: coffeeY + 26, kind: 'coffee', facing: 'left' },
    { x: sofaX + 12, y: sofaY + 13, kind: 'sofa', facing: 'down' },
    { x: sofaX + Math.floor(sofaW / 2), y: sofaY + 13, kind: 'sofa', facing: 'down' },
    { x: sofaX + sofaW - 12, y: sofaY + 13, kind: 'sofa', facing: 'down' },
    { x: coffeeX + 16, y: loungeTop + 50, kind: 'rug', facing: 'right' },
    { x: Math.floor(vw * 0.45), y: loungeTop + 44, kind: 'rug', facing: 'down' },
    { x: Math.floor(vw * 0.62), y: loungeTop + 48, kind: 'rug', facing: 'left' },
    { x: Math.floor(vw * 0.32), y: loungeTop + 34, kind: 'coffee', facing: 'down' }
  ]

  // Extra spots if many idle occupants exist
  const extraCount = Math.max(0, occupantCount - loungeSpots.length)
  for (let i = 0; i < extraCount; i += 1) {
    const col = i % Math.max(3, cols + 1)
    const row = Math.floor(i / Math.max(3, cols + 1))
    loungeSpots.push({
      x: ROOM_PAD_X + 20 + col * 24,
      y: loungeTop + 32 + (row % 2) * 18,
      kind: 'rug',
      facing: 'down'
    })
  }

  return {
    vw,
    vh,
    cols,
    rows,
    desks,
    deskZoneTop,
    deskZoneBottom,
    loungeTop,
    coffeeX,
    coffeeY,
    sofaX,
    sofaY,
    sofaW,
    loungeSpots
  }
}

function targetForActor(actor, layout) {
  const desk = layout.desks[actor.deskIndex % layout.desks.length]
  const occ = actor.occupant
  if (occ.activity === 'working') {
    return { x: desk.seatX, y: desk.seatY, facing: 'up', posture: 'typing', aisleY: desk.aisleY }
  }
  if (occ.activity === 'attention') {
    return { x: desk.alertX, y: desk.alertY, facing: 'down', posture: 'waving', aisleY: desk.aisleY }
  }
  const spot = layout.loungeSpots[actor.loungeIndex % layout.loungeSpots.length]
  return {
    x: spot.x,
    y: spot.y,
    facing: spot.facing,
    posture: spot.kind === 'sofa' ? 'sitting' : 'coffee',
    aisleY: layout.loungeTop + 4
  }
}

function buildWaypoints(fromX, fromY, target, layout) {
  const dist = Math.hypot(target.x - fromX, target.y - fromY)
  if (dist < 4) return []
  const points = []
  const corridorX = Math.floor(layout.vw / 2)
  const sameZone = Math.abs(fromY - target.y) < 30

  if (sameZone) {
    points.push({ x: target.x, y: fromY })
    points.push({ x: target.x, y: target.y })
  } else {
    const exitY = fromY < layout.loungeTop ? Math.min(layout.deskZoneBottom + 4, fromY + 14) : layout.loungeTop + 5
    points.push({ x: fromX, y: exitY })
    points.push({ x: corridorX, y: exitY })
    points.push({ x: corridorX, y: target.aisleY })
    points.push({ x: target.x, y: target.aisleY })
    points.push({ x: target.x, y: target.y })
  }
  return points
}

function syncActorsWithSnapshot() {
  const visible = filteredOccupants()
  const cssWidth = Math.max(260, elOfficeView.clientWidth || 320)
  const layout = computeLayout(cssWidth, visible.length)
  state.layout = layout

  const nextIds = new Set(visible.map((o) => o.id))

  // Remove actors no longer visible
  for (const id of Array.from(state.actors.keys())) {
    if (!nextIds.has(id)) {
      state.actors.delete(id)
    }
  }

  // Track claimed desks & lounge spots
  const usedDesks = new Set()
  const usedLounge = new Set()
  for (const actor of state.actors.values()) {
    if (actor.deskIndex < layout.desks.length) usedDesks.add(actor.deskIndex)
    if (actor.loungeIndex < layout.loungeSpots.length) usedLounge.add(actor.loungeIndex)
  }

  let nextFreeDesk = 0
  let nextFreeLounge = 0

  function claimDesk(preferred) {
    if (preferred !== undefined && preferred < layout.desks.length && !usedDesks.has(preferred)) {
      usedDesks.add(preferred)
      return preferred
    }
    while (usedDesks.has(nextFreeDesk) && nextFreeDesk < layout.desks.length) {
      nextFreeDesk += 1
    }
    const idx = nextFreeDesk < layout.desks.length ? nextFreeDesk : hashString(String(nextFreeDesk)) % layout.desks.length
    usedDesks.add(idx)
    return idx
  }

  function claimLounge(preferred) {
    if (preferred !== undefined && preferred < layout.loungeSpots.length && !usedLounge.has(preferred)) {
      usedLounge.add(preferred)
      return preferred
    }
    while (usedLounge.has(nextFreeLounge) && nextFreeLounge < layout.loungeSpots.length) {
      nextFreeLounge += 1
    }
    const idx = nextFreeLounge % layout.loungeSpots.length
    usedLounge.add(idx)
    return idx
  }

  for (const occ of visible) {
    let actor = state.actors.get(occ.id)
    if (!actor) {
      const h = hashString(occ.id)
      const deskIndex = claimDesk(h % layout.desks.length)
      const loungeIndex = claimLounge((h >>> 5) % layout.loungeSpots.length)
      actor = {
        id: occ.id,
        occupant: occ,
        appearance: appearanceFor(occ),
        deskIndex,
        loungeIndex,
        x: 0,
        y: 0,
        facing: 'down',
        posture: 'coffee',
        waypoints: [],
        walkPhase: (h % 100) * 0.06,
        animSeed: (h % 1000) * 0.01
      }
      const target = targetForActor(actor, layout)
      actor.x = target.x
      actor.y = target.y
      actor.facing = target.facing
      actor.posture = target.posture
      state.actors.set(occ.id, actor)
    } else {
      const prevActivity = actor.occupant.activity
      actor.occupant = occ
      if (actor.deskIndex >= layout.desks.length) {
        actor.deskIndex = claimDesk()
      }
      if (actor.loungeIndex >= layout.loungeSpots.length) {
        actor.loungeIndex = claimLounge()
      }
      const target = targetForActor(actor, layout)
      actor.posture = target.posture
      const dist = Math.hypot(target.x - actor.x, target.y - actor.y)
      if (prevActivity !== occ.activity || dist > 6) {
        actor.waypoints = buildWaypoints(actor.x, actor.y, target, layout)
        actor.targetFacing = target.facing
      } else {
        actor.facing = target.facing
      }
    }
  }

  resizeCanvasToLayout()
}

function resizeCanvasToLayout() {
  if (!state.layout) return
  const dpr = Math.min(3, window.devicePixelRatio || 1)
  const cssW = state.layout.vw * PIXEL_SCALE
  const cssH = state.layout.vh * PIXEL_SCALE
  const minContainerH = Math.max(cssH, elOfficeView.clientHeight || 0)
  const finalCssH = minContainerH > cssH ? minContainerH : cssH

  const targetW = Math.round(cssW * dpr)
  const targetH = Math.round(finalCssH * dpr)

  elCanvas.style.width = `${cssW}px`
  elCanvas.style.height = `${finalCssH}px`

  if (elCanvas.width !== targetW || elCanvas.height !== targetH) {
    elCanvas.width = targetW
    elCanvas.height = targetH
  }
}

// ---------- Pixel Drawing Primitives ----------

function r(x, y, w, h, color) {
  ctx.fillStyle = color
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h))
}

function drawPlant(x, y, pal, time, variant = 0) {
  const sway = Math.round(Math.sin(time * 1.4 + variant * 1.7) * 0.6)
  // Shadow
  r(x - 1, y + 7, 10, 3, pal.shadow)
  // Pot
  r(x + 1, y + 4, 6, 5, pal.plantPot)
  r(x, y + 3, 8, 2, pal.plantPot)
  r(x + 5, y + 4, 2, 5, pal.plantPotShade)
  // Leaves
  r(x + 2 + sway, y - 3, 4, 6, pal.leafDark)
  r(x + sway, y - 1, 3, 4, pal.leafMid)
  r(x + 5 + sway, y - 2, 3, 4, pal.leafMid)
  r(x + 3 + sway, y - 4, 2, 3, pal.leafHi)
  if (variant % 2 === 0) {
    r(x + 1 + sway, y - 4, 2, 2, pal.leafHi)
  } else {
    r(x + 6 + sway, y - 4, 2, 2, pal.leafHi)
  }
}

function drawWallClock(x, y, pal) {
  r(x, y, 10, 10, pal.whiteboardFrame)
  r(x + 1, y + 1, 8, 8, pal.whiteboardBg)
  const now = new Date()
  const cx = x + 5
  const cy = y + 5
  const hrAngle = ((now.getHours() % 12) + now.getMinutes() / 60) * (Math.PI / 6) - Math.PI / 2
  const minAngle = now.getMinutes() * (Math.PI / 30) - Math.PI / 2
  // Hour hand
  r(cx + Math.round(Math.cos(hrAngle) * 1.6), cy + Math.round(Math.sin(hrAngle) * 1.6), 1, 1, '#1e293b')
  // Minute hand
  r(cx + Math.round(Math.cos(minAngle) * 2.5), cy + Math.round(Math.sin(minAngle) * 2.5), 1, 1, '#ef4444')
  r(cx, cy, 1, 1, '#0f172a')
}

function drawTopWall(layout, pal, time) {
  const { vw } = layout
  // Main wall
  r(0, 0, vw, TOP_WALL_H, pal.wallMid)
  r(0, 0, vw, 4, pal.wallTop)
  r(0, TOP_WALL_H - 4, vw, 2, pal.wallTrim)
  r(0, TOP_WALL_H - 2, vw, 2, pal.baseboard)

  // Window (left-center)
  const winW = Math.min(34, Math.max(22, Math.floor(vw * 0.2)))
  const winX = ROOM_PAD_X + 4
  const winY = 5
  const winH = 15
  r(winX - 1, winY - 1, winW + 2, winH + 2, pal.windowFrame)
  r(winX, winY, winW, winH, pal.windowSky)

  if (state.theme === 'dark') {
    // Twinkling stars + crescent moon
    const twinkle = Math.sin(time * 2.2) > 0
    r(winX + 4, winY + 3, 1, 1, twinkle ? '#fef08a' : '#94a3b8')
    r(winX + 12, winY + 6, 1, 1, !twinkle ? '#e2e8f0' : '#64748b')
    r(winX + winW - 8, winY + 3, 3, 3, '#fde68a')
    r(winX + winW - 7, winY + 3, 2, 2, pal.windowSky)
    r(winX + 8, winY + 11, 1, 1, '#cbd5e1')
  } else {
    // Drifting pixel cloud + warm sky
    const cloudOffset = Math.floor((time * 2) % (winW - 6))
    r(winX + 2 + (cloudOffset % (winW - 10)), winY + 4, 8, 3, '#ffffff')
    r(winX + 4 + (cloudOffset % (winW - 10)), winY + 3, 4, 2, '#ffffff')
    r(winX + winW - 7, winY + 2, 4, 4, '#fef08a')
  }
  // Window mullions
  r(winX + Math.floor(winW / 2), winY, 1, winH, pal.windowFrame)
  r(winX, winY + Math.floor(winH / 2), winW, 1, pal.windowFrame)

  // Subtle floor light beam from window
  ctx.fillStyle = pal.windowLight
  ctx.beginPath()
  ctx.moveTo(winX, TOP_WALL_H)
  ctx.lineTo(winX + winW, TOP_WALL_H)
  ctx.lineTo(winX + winW + 8, TOP_WALL_H + 24)
  ctx.lineTo(winX - 2, TOP_WALL_H + 24)
  ctx.closePath()
  ctx.fill()

  // Whiteboard (center)
  const wbW = Math.min(36, Math.max(24, Math.floor(vw * 0.22)))
  const wbX = Math.floor((vw - wbW) / 2)
  const wbY = 5
  r(wbX - 1, wbY - 1, wbW + 2, 16, pal.whiteboardFrame)
  r(wbX, wbY, wbW, 14, pal.whiteboardBg)
  // Tiny sticky notes & burndown scribbles
  r(wbX + 3, wbY + 2, 4, 4, '#fde047')
  r(wbX + 8, wbY + 2, 4, 4, '#93c5fd')
  r(wbX + 13, wbY + 2, 4, 4, '#fda4af')
  r(wbX + 3, wbY + 8, Math.max(8, wbW - 14), 1, '#64748b')
  r(wbX + 3, wbY + 10, Math.max(6, wbW - 18), 1, '#3b82f6')
  r(wbX + wbW - 8, wbY + 7, 5, 5, '#86efac')

  // Wall clock & mini server rack LEDs (right)
  const clockX = vw - ROOM_PAD_X - 26
  if (clockX > wbX + wbW + 4) {
    drawWallClock(clockX, 7, pal)
  }

  // Mini wall router / telemetry rack at far right
  const rackX = vw - ROOM_PAD_X - 12
  r(rackX, 6, 10, 15, '#1e293b')
  r(rackX + 1, 7, 8, 13, '#0f172a')
  const blinkA = Math.floor(time * 3) % 2 === 0
  const blinkB = Math.floor(time * 5 + 1) % 3 !== 0
  r(rackX + 2, 9, 2, 1, blinkA ? '#22c55e' : '#14532d')
  r(rackX + 5, 9, 3, 1, '#334155')
  r(rackX + 2, 12, 2, 1, blinkB ? '#38bdf8' : '#164e63')
  r(rackX + 5, 12, 3, 1, '#334155')
  r(rackX + 2, 15, 2, 1, blinkA ? '#a78bfa' : '#3b0764')
  r(rackX + 5, 15, 3, 1, '#334155')
}

function drawFloor(layout, pal) {
  const { vw, vh, loungeTop } = layout
  const tile = 8
  for (let y = TOP_WALL_H; y < vh; y += tile) {
    const inLounge = y >= loungeTop
    for (let x = 0; x < vw; x += tile) {
      const alt = ((Math.floor(x / tile) + Math.floor(y / tile)) & 1) === 0
      const color = inLounge ? (alt ? pal.loungeFloorA : pal.loungeFloorB) : alt ? pal.floorA : pal.floorB
      r(x, y, tile, tile, color)
    }
  }

  // Subtle floor divider strip between desks and coffee lounge
  r(ROOM_PAD_X, loungeTop - 2, vw - ROOM_PAD_X * 2, 2, pal.wallTrim)
  r(ROOM_PAD_X, loungeTop, vw - ROOM_PAD_X * 2, 1, pal.floorLine)
}

function drawWorkstation(desk, occupant, isHovered, pal, time) {
  const { x, y, deskX, deskY, deskW, deskH, seatX, seatY, propType } = desk
  const isWorking = occupant && occupant.activity === 'working'
  const isAttention = occupant && occupant.activity === 'attention'
  const isFocused = occupant && occupant.isFocused

  // Floor chair mat
  r(x + 8, y + 20, 46, 22, pal.matFill)
  r(x + 8, y + 20, 46, 1, pal.matBorder)
  r(x + 8, y + 41, 46, 1, pal.matBorder)

  // Focused workspace subtle corner brackets
  if (isFocused) {
    const fc = pal.focusRing
    r(x + 2, y + 2, 5, 1, fc)
    r(x + 2, y + 2, 1, 5, fc)
    r(x + desk.w - 7, y + 2, 5, 1, fc)
    r(x + desk.w - 3, y + 2, 1, 5, fc)
    r(x + 2, y + desk.h - 4, 5, 1, fc)
    r(x + 2, y + desk.h - 8, 1, 5, fc)
    r(x + desk.w - 7, y + desk.h - 4, 5, 1, fc)
    r(x + desk.w - 3, y + desk.h - 8, 1, 5, fc)
  }

  // Desk shadow
  r(deskX + 1, deskY + deskH, deskW - 2, 3, pal.shadow)

  // Desk legs & body
  r(deskX, deskY, deskW, deskH, pal.deskTop)
  r(deskX, deskY, deskW, 2, pal.deskTopHi)
  r(deskX, deskY + deskH - 4, deskW, 4, pal.deskFront)
  r(deskX + 2, deskY + deskH, 3, 4, pal.deskLeg)
  r(deskX + deskW - 5, deskY + deskH, 3, 4, pal.deskLeg)

  // Screen light cast on desk surface
  if (isWorking) {
    r(deskX + 6, deskY + 8, 36, 8, pal.screenGlow)
  } else if (isAttention) {
    r(deskX + 6, deskY + 8, 36, 8, pal.screenAlertGlow)
  }

  // Dual Monitors
  const mon1X = deskX + 7
  const mon2X = deskX + 25
  const monY = deskY - 2
  const monW = 16
  const monH = 11

  for (let m = 0; m < 2; m += 1) {
    const mx = m === 0 ? mon1X : mon2X
    // Stand
    r(mx + 6, monY + monH, 4, 2, pal.monitorStand)
    r(mx + 4, monY + monH + 2, 8, 1, pal.monitorStand)
    // Bezel
    r(mx, monY, monW, monH, pal.monitorCase)

    // Screen content
    const sx = mx + 1
    const sy = monY + 1
    const sw = monW - 2
    const sh = monH - 2
    if (isWorking) {
      r(sx, sy, sw, sh, '#0d1526')
      const scroll = Math.floor(time * 5 + desk.index * 3 + m * 2)
      const colors = ['#38bdf8', '#4ade80', '#c084fc', '#fbbf24', '#94a3b8']
      for (let line = 0; line < 4; line += 1) {
        const ly = sy + 1 + line * 2
        const seed = (scroll + line + desk.index) % 5
        const len = 4 + ((seed * 3 + m * 2) % 8)
        r(sx + 1, ly, Math.min(sw - 2, len), 1, colors[(seed + m) % colors.length])
      }
      // Blinking cursor
      if (Math.floor(time * 3 + m) % 2 === 0) {
        r(sx + 11, sy + 7, 2, 1, '#f8fafc')
      }
    } else if (isAttention) {
      const flash = Math.floor(time * 3) % 2 === 0
      r(sx, sy, sw, sh, flash ? '#451a03' : '#291205')
      r(sx + 2, sy + 2, sw - 4, 2, '#f59e0b')
      r(sx + 4, sy + 5, sw - 8, 2, '#fde68a')
    } else {
      r(sx, sy, sw, sh, pal.screenOff)
      // Gentle screensaver pixel
      const pxPos = Math.floor(time * 2 + desk.index + m * 4) % (sw - 3)
      r(sx + 1 + pxPos, sy + 4, 2, 1, '#475569')
    }
  }

  // Keyboard & Mouse
  r(deskX + 15, deskY + 11, 16, 4, pal.keyboard)
  r(deskX + 16, deskY + 12, 14, 1, isWorking ? '#64748b' : '#475569')
  r(deskX + 34, deskY + 12, 3, 3, pal.keyboard)

  // Personal desk prop (mug, mini succulent, rubber duck, sticky notes)
  if (propType === 0) {
    // Coffee mug
    r(deskX + 2, deskY + 10, 4, 4, '#f8fafc')
    r(deskX + 3, deskY + 11, 2, 1, '#78350f')
  } else if (propType === 1) {
    // Mini succulent
    r(deskX + 42, deskY + 10, 4, 4, pal.plantPot)
    r(deskX + 42, deskY + 8, 4, 2, pal.leafMid)
    r(deskX + 43, deskY + 7, 2, 1, pal.leafHi)
  } else if (propType === 2) {
    // Rubber duck!
    r(deskX + 2, deskY + 10, 4, 3, '#facc15')
    r(deskX + 5, deskY + 11, 1, 1, '#f97316')
  } else {
    // Sticky note pad
    r(deskX + 41, deskY + 10, 5, 4, '#fde047')
    r(deskX + 42, deskY + 11, 3, 1, '#ca8a04')
  }

  // Swivel chair behind desk
  const chairX = seatX - 6
  const chairY = seatY - 3
  r(chairX + 1, chairY + 7, 10, 3, pal.shadow)
  r(chairX, chairY, 12, 7, pal.chair)
  r(chairX + 1, chairY + 1, 10, 2, pal.chairHi)
  r(chairX + 2, chairY + 6, 8, 2, '#1e293b')

  // Subtle hover outline on desk if occupant hovered
  if (isHovered) {
    ctx.strokeStyle = pal.hoverRing
    ctx.lineWidth = 1
    ctx.strokeRect(deskX - 1.5, deskY - 3.5, deskW + 3, deskH + 5)
  }
}

function drawLounge(layout, pal, time) {
  const { vw, loungeTop, coffeeX, coffeeY, sofaX, sofaY, sofaW } = layout

  // Cozy woven lounge rug
  const rugX = Math.max(coffeeX + 26, Math.floor(vw * 0.24))
  const rugW = Math.min(vw - rugX - 12, Math.max(66, Math.floor(vw * 0.56)))
  const rugY = loungeTop + 26
  const rugH = 30
  r(rugX, rugY, rugW, rugH, pal.rugOuter)
  r(rugX + 2, rugY + 2, rugW - 4, rugH - 4, pal.rugInner)
  // Geometric pixel diamond accents on rug
  for (let rx = rugX + 6; rx < rugX + rugW - 8; rx += 10) {
    r(rx, rugY + Math.floor(rugH / 2) - 1, 4, 2, pal.rugPattern)
    r(rx + 1, rugY + Math.floor(rugH / 2) - 2, 2, 4, pal.rugPattern)
  }
  // Rug fringe
  for (let fy = rugY + 1; fy < rugY + rugH - 1; fy += 3) {
    r(rugX - 2, fy, 2, 1, pal.rugFringe)
    r(rugX + rugW, fy, 2, 1, pal.rugFringe)
  }

  // Coffee Bar Counter (left side)
  r(coffeeX, coffeeY + 16, 26, 3, pal.shadow)
  r(coffeeX, coffeeY, 26, 17, pal.counterTop)
  r(coffeeX, coffeeY + 12, 26, 5, pal.counterFront)
  // Espresso Machine
  r(coffeeX + 3, coffeeY - 4, 12, 11, pal.espressoBody)
  r(coffeeX + 4, coffeeY - 3, 10, 4, pal.espressoDark)
  r(coffeeX + 6, coffeeY + 2, 6, 4, '#1e293b')
  // Brew indicator LED
  const brewOn = Math.floor(time * 2) % 2 === 0
  r(coffeeX + 5, coffeeY - 2, 2, 1, brewOn ? '#22c55e' : '#ef4444')
  r(coffeeX + 9, coffeeY - 2, 2, 1, '#38bdf8')
  // Coffee pot / mug under nozzle
  r(coffeeX + 7, coffeeY + 4, 4, 3, '#f8fafc')
  r(coffeeX + 8, coffeeY + 4, 2, 1, '#78350f')
  // Cup stack & pastry plate
  r(coffeeX + 17, coffeeY + 3, 4, 4, '#f8fafc')
  r(coffeeX + 18, coffeeY + 1, 3, 2, '#e2e8f0')
  r(coffeeX + 18, coffeeY + 8, 5, 3, '#fde68a')
  r(coffeeX + 19, coffeeY + 9, 3, 1, '#b45309')

  // Warm standing floor lamp beside sofa
  const lampX = sofaX - 10
  const lampY = sofaY - 4
  if (lampX > coffeeX + 28) {
    ctx.fillStyle = pal.lampGlow
    ctx.beginPath()
    ctx.arc(lampX + 3, lampY + 6, 14, 0, Math.PI * 2)
    ctx.fill()
    r(lampX + 2, lampY + 5, 2, 12, '#64748b')
    r(lampX, lampY + 16, 6, 2, '#475569')
    r(lampX, lampY, 6, 5, '#fef08a')
    r(lampX + 1, lampY - 1, 4, 2, '#fde047')
  }

  // Plush Lounge Sofa
  r(sofaX + 1, sofaY + 16, sofaW - 2, 3, pal.shadow)
  // Backrest
  r(sofaX, sofaY, sofaW, 7, pal.sofaBase)
  r(sofaX + 2, sofaY + 1, sofaW - 4, 4, pal.sofaCushion)
  // Seat cushions
  r(sofaX + 3, sofaY + 6, sofaW - 6, 9, pal.sofaCushion)
  r(sofaX + 4, sofaY + 7, sofaW - 8, 2, pal.sofaHi)
  // Cushion seams
  const thirds = Math.floor((sofaW - 6) / 3)
  r(sofaX + 3 + thirds, sofaY + 6, 1, 9, pal.sofaBase)
  r(sofaX + 3 + thirds * 2, sofaY + 6, 1, 9, pal.sofaBase)
  // Armrests
  r(sofaX, sofaY + 4, 4, 12, pal.sofaBase)
  r(sofaX + sofaW - 4, sofaY + 4, 4, 12, pal.sofaBase)

  // Low coffee table in front of sofa
  const tblW = Math.min(28, sofaW - 14)
  const tblX = sofaX + Math.floor((sofaW - tblW) / 2)
  const tblY = sofaY + 20
  r(tblX + 1, tblY + 8, tblW - 2, 2, pal.shadow)
  r(tblX, tblY, tblW, 8, pal.deskTop)
  r(tblX, tblY, tblW, 1, pal.deskTopHi)
  r(tblX, tblY + 7, tblW, 2, pal.deskFront)
  // Magazines / mugs on table
  r(tblX + 4, tblY + 2, 5, 3, '#38bdf8')
  r(tblX + tblW - 7, tblY + 2, 3, 3, '#f8fafc')

  // Potted Plants flanking divider & lounge corner
  drawPlant(ROOM_PAD_X + 1, loungeTop - 9, pal, time, 0)
  drawPlant(vw - ROOM_PAD_X - 10, loungeTop - 9, pal, time, 1)
  drawPlant(vw - ROOM_PAD_X - 10, loungeTop + LOUNGE_H - 16, pal, time, 2)
}

function drawSteamParticles(layout, time) {
  // Espresso machine rising pixel steam
  const baseX = layout.coffeeX + 8
  const baseY = layout.coffeeY - 5
  for (let i = 0; i < 4; i += 1) {
    const phase = (time * 0.9 + i * 0.25) % 1
    const sy = baseY - phase * 11
    const sx = baseX + Math.sin(time * 2.5 + i * 2) * 1.5
    const alpha = (1 - phase) * 0.55
    ctx.fillStyle = state.theme === 'dark' ? `rgba(226, 232, 240, ${alpha.toFixed(2)})` : `rgba(100, 116, 139, ${alpha.toFixed(2)})`
    ctx.fillRect(Math.round(sx), Math.round(sy), 2, 2)
  }
}

// ---------- Pixel Character Sprite Renderer ----------

function drawCharacterSprite(targetCtx, cx, cy, appearance, opts, time) {
  const { skin, hairColor, hairStyle, shirt, pants, accessory, visorColor } = appearance
  const { walking, walkPhase, posture, facing, activity, rawState, isHovered, isFocused, animSeed } = opts

  const drawRect = (x, y, w, h, color) => {
    targetCtx.fillStyle = color
    targetCtx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h))
  }

  // Bob when walking or typing
  const walkBob = walking ? Math.abs(Math.sin(walkPhase * 2)) * 1.2 : 0
  const idleBob = !walking && posture !== 'typing' ? Math.sin(time * 2.1 + animSeed) * 0.45 : 0
  const ox = Math.round(cx - 7)
  const oy = Math.round(cy - 17 - walkBob + idleBob)

  // Ground shadow
  drawRect(cx - 5, cy - 1, 10, 3, 'rgba(0, 0, 0, 0.28)')

  // Attention pulsing floor ring
  if (activity === 'attention') {
    const pulse = (Math.sin(time * 5.2 + animSeed) + 1) * 0.5
    targetCtx.strokeStyle = `rgba(245, 158, 11, ${(0.4 + pulse * 0.55).toFixed(2)})`
    targetCtx.lineWidth = 1
    targetCtx.beginPath()
    targetCtx.ellipse(cx, cy + 1, 8 + pulse * 2.5, 3.5 + pulse * 1, 0, 0, Math.PI * 2)
    targetCtx.stroke()
  } else if (isFocused) {
    targetCtx.strokeStyle = 'rgba(56, 189, 248, 0.7)'
    targetCtx.lineWidth = 1
    targetCtx.beginPath()
    targetCtx.ellipse(cx, cy + 1, 8, 3.2, 0, 0, Math.PI * 2)
    targetCtx.stroke()
  }

  // Hover highlight halo
  if (isHovered) {
    targetCtx.strokeStyle = state.theme === 'dark' ? '#f8fafc' : '#0f172a'
    targetCtx.lineWidth = 1
    targetCtx.strokeRect(ox - 1.5, oy - 2.5, 17, 21)
  }

  // Legs
  if (posture === 'sitting' || posture === 'typing') {
    drawRect(ox + 4, oy + 14, 3, 3, pants)
    drawRect(ox + 7, oy + 14, 3, 3, pants)
  } else {
    const swing = walking ? Math.round(Math.sin(walkPhase * 2) * 1.5) : 0
    drawRect(ox + 4, oy + 13 + Math.max(0, swing), 3, 4, pants)
    drawRect(ox + 7, oy + 13 + Math.max(0, -swing), 3, 4, pants)
    // Shoes
    drawRect(ox + 4, oy + 16 + Math.max(0, swing), 3, 1, '#111827')
    drawRect(ox + 7, oy + 16 + Math.max(0, -swing), 3, 1, '#111827')
  }

  // Torso / Hoodie
  drawRect(ox + 3, oy + 8, 8, 6, shirt.main)
  drawRect(ox + 3, oy + 8, 8, 1, shirt.hi)
  drawRect(ox + 9, oy + 9, 2, 5, shirt.shade)
  // Collar detail
  drawRect(ox + 6, oy + 8, 2, 1, skin.shade)

  // Arms & Activity Props
  if (posture === 'typing' && !walking) {
    const leftType = Math.floor(time * 9 + animSeed * 10) % 2 === 0 ? -1 : 0
    const rightType = leftType === 0 ? -1 : 0
    drawRect(ox + 1, oy + 7 + leftType, 2, 4, shirt.shade)
    drawRect(ox + 1, oy + 6 + leftType, 2, 2, skin.base)
    drawRect(ox + 11, oy + 7 + rightType, 2, 4, shirt.shade)
    drawRect(ox + 11, oy + 6 + rightType, 2, 2, skin.base)
  } else if (posture === 'waving' && !walking) {
    const wave = Math.sin(time * 8 + animSeed) > 0 ? 1 : 0
    // Left arm raised waving
    drawRect(ox + 1, oy + 4 - wave, 2, 5, shirt.main)
    drawRect(ox + 1, oy + 3 - wave, 2, 2, skin.base)
    // Right arm waving slightly offset
    drawRect(ox + 11, oy + 5 + wave, 2, 5, shirt.shade)
    drawRect(ox + 11, oy + 4 + wave, 2, 2, skin.base)
  } else if (posture === 'coffee' && !walking) {
    const sipping = Math.sin(time * 1.1 + animSeed * 3) > 0.72
    drawRect(ox + 1, oy + 9, 2, 4, shirt.shade)
    drawRect(ox + 1, oy + 12, 2, 1, skin.base)
    // Right arm holding steaming coffee cup
    const cupY = sipping ? oy + 7 : oy + 10
    drawRect(ox + 11, oy + 9, 2, 3, shirt.shade)
    drawRect(ox + 12, cupY, 3, 3, '#f8fafc')
    drawRect(ox + 13, cupY, 1, 1, '#78350f')
    // Tiny rising steam pixel from cup
    const stPhase = (time * 1.4 + animSeed) % 1
    drawRect(
      ox + 13,
      cupY - 2 - Math.floor(stPhase * 4),
      1,
      1,
      `rgba(226, 232, 240, ${(0.7 - stPhase * 0.65).toFixed(2)})`
    )
  } else {
    const armSwing = walking ? Math.round(Math.sin(walkPhase * 2) * 1.2) : 0
    drawRect(ox + 1, oy + 9 - armSwing, 2, 4, shirt.shade)
    drawRect(ox + 1, oy + 12 - armSwing, 2, 1, skin.base)
    drawRect(ox + 11, oy + 9 + armSwing, 2, 4, shirt.shade)
    drawRect(ox + 11, oy + 12 + armSwing, 2, 1, skin.base)
  }

  // Head
  drawRect(ox + 3, oy + 1, 8, 7, skin.base)
  drawRect(ox + 3, oy + 7, 8, 1, skin.shade)

  // Hair / Bot Chassis Top
  if (accessory === 'bot') {
    // Crisp friendly pixel robot headband + glowing antenna!
    drawRect(ox + 3, oy, 8, 2, '#334155')
    drawRect(ox + 2, oy + 1, 10, 2, '#475569')
    // Antenna stem + glowing orb
    const ledPulse = Math.sin(time * 4 + animSeed) > 0
    drawRect(ox + 6, oy - 3, 2, 3, '#64748b')
    drawRect(ox + 6, oy - 4, 2, 2, ledPulse ? visorColor : '#e2e8f0')
  } else {
    // Human hair styles
    drawRect(ox + 3, oy, 8, 2, hairColor)
    if (hairStyle === 0) {
      drawRect(ox + 2, oy + 1, 2, 3, hairColor)
      drawRect(ox + 10, oy + 1, 2, 3, hairColor)
    } else if (hairStyle === 1) {
      drawRect(ox + 2, oy + 1, 2, 5, hairColor)
      drawRect(ox + 10, oy + 1, 2, 5, hairColor)
    } else if (hairStyle === 2) {
      drawRect(ox + 2, oy - 1, 10, 3, hairColor)
      drawRect(ox + 2, oy + 1, 1, 3, hairColor)
      drawRect(ox + 11, oy + 1, 1, 3, hairColor)
    } else if (hairStyle === 3) {
      drawRect(ox + 3, oy - 1, 2, 2, hairColor)
      drawRect(ox + 6, oy - 1, 2, 2, hairColor)
      drawRect(ox + 9, oy - 1, 2, 2, hairColor)
    } else if (hairStyle === 4) {
      drawRect(ox + 2, oy + 1, 10, 2, hairColor)
      drawRect(ox + 11, oy + 3, 2, 4, hairColor)
    } else {
      drawRect(ox + 2, oy + 1, 2, 2, hairColor)
      drawRect(ox + 10, oy + 1, 2, 2, hairColor)
    }
  }

  // Face (when not facing 'up' away from camera)
  if (facing !== 'up') {
    const blink = Math.sin(time * 0.9 + animSeed * 7) > 0.97
    if (accessory === 'bot') {
      // Glowing pixel visor eyes
      drawRect(ox + 4, oy + 3, 6, 3, '#0f172a')
      if (!blink) {
        drawRect(ox + 5, oy + 4, 1, 1, visorColor)
        drawRect(ox + 8, oy + 4, 1, 1, visorColor)
      }
    } else {
      if (!blink) {
        drawRect(ox + 5, oy + 4, 1, 2, '#111827')
        drawRect(ox + 8, oy + 4, 1, 2, '#111827')
      } else {
        drawRect(ox + 5, oy + 5, 1, 1, '#111827')
        drawRect(ox + 8, oy + 5, 1, 1, '#111827')
      }
      // Subtle blush / smile
      drawRect(ox + 6, oy + 6, 2, 1, skin.shade)
    }

    // Worker accessories
    if (accessory === 'glasses') {
      drawRect(ox + 4, oy + 4, 3, 1, '#0f172a')
      drawRect(ox + 7, oy + 4, 3, 1, '#0f172a')
    } else if (accessory === 'headphones') {
      drawRect(ox + 2, oy + 2, 1, 4, '#38bdf8')
      drawRect(ox + 11, oy + 2, 1, 4, '#38bdf8')
      drawRect(ox + 3, oy - 1, 8, 1, '#38bdf8')
    } else if (accessory === 'cap') {
      drawRect(ox + 2, oy, 10, 2, shirt.shade)
      drawRect(ox + 3, oy - 1, 7, 1, shirt.main)
    } else if (accessory === 'beanie') {
      drawRect(ox + 3, oy - 1, 8, 2, shirt.hi)
      drawRect(ox + 6, oy - 2, 2, 1, shirt.hi)
    }
  } else {
    // Facing up (back of head)
    if (accessory !== 'bot') {
      drawRect(ox + 3, oy + 2, 8, 4, hairColor)
    }
    if (accessory === 'headphones') {
      drawRect(ox + 2, oy + 2, 1, 4, '#38bdf8')
      drawRect(ox + 11, oy + 2, 1, 4, '#38bdf8')
    }
  }

  // Floating status badges above head (pixel art!)
  if (activity === 'attention') {
    const bounce = Math.round(Math.abs(Math.sin(time * 5 + animSeed)) * 3)
    const bx = ox + 3
    const by = oy - 11 - bounce
    drawRect(bx, by, 8, 7, '#f59e0b')
    drawRect(bx + 1, by - 1, 6, 1, '#fef3c7')
    drawRect(bx + 1, by + 7, 6, 1, '#92400e')
    drawRect(bx + 3, by + 7, 2, 2, '#f59e0b')
    // Exclamation mark '!'
    drawRect(bx + 3, by + 1, 2, 3, '#1f1300')
    drawRect(bx + 3, by + 5, 2, 1, '#1f1300')
  } else if (activity === 'idle' && !walking) {
    if (rawState === 'done') {
      const floatY = Math.round(Math.sin(time * 2.4 + animSeed) * 1.2)
      const bx = ox + 3
      const by = oy - 10 + floatY
      drawRect(bx, by, 8, 7, '#16a34a')
      drawRect(bx + 3, by + 7, 2, 1, '#16a34a')
      // Crisp pixel checkmark
      drawRect(bx + 1, by + 3, 1, 2, '#ffffff')
      drawRect(bx + 2, by + 4, 2, 1, '#ffffff')
      drawRect(bx + 4, by + 3, 1, 1, '#ffffff')
      drawRect(bx + 5, by + 2, 1, 1, '#ffffff')
      drawRect(bx + 6, by + 1, 1, 1, '#ffffff')
    } else {
      // Gentle drifting pixel zZz
      const zPhase = (time * 0.65 + animSeed) % 1
      const zy = oy - 6 - Math.floor(zPhase * 7)
      const zx = ox + 10 + Math.floor(Math.sin(zPhase * 4) * 1.5)
      const alpha = (1 - zPhase) * 0.85
      const zc = state.theme === 'dark' ? `rgba(148, 163, 184, ${alpha.toFixed(2)})` : `rgba(71, 85, 105, ${alpha.toFixed(2)})`
      drawRect(zx, zy, 3, 1, zc)
      drawRect(zx + 1, zy + 1, 1, 1, zc)
      drawRect(zx, zy + 2, 3, 1, zc)
    }
  }
}

function drawCrispOverlays(layout, pal, dpr, time) {
  // Draw razor-sharp text labels & speech pills in CSS pixel coordinates
  ctx.save()
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.font = '600 9.5px ui-monospace, "Cascadia Mono", Consolas, monospace'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'

  for (const actor of state.actors.values()) {
    const occ = actor.occupant
    const isHovered = state.hoveredId === actor.id
    const desk = layout.desks[actor.deskIndex % layout.desks.length]

    // Draw nameplate either under character (if in lounge/walking) or cleanly at bottom of desk bay
    const atDesk = occ.activity !== 'idle' && actor.waypoints.length === 0
    const labelX = (atDesk ? desk.x + desk.w / 2 : actor.x) * PIXEL_SCALE
    const labelY = (atDesk ? desk.y + desk.h - 6 : actor.y + 6) * PIXEL_SCALE

    const shortName = truncateText(occ.name, 13)
    const textW = ctx.measureText(shortName).width
    const pillW = Math.min(116, Math.ceil(textW + 18))
    const pillH = 14
    const px0 = Math.round(labelX - pillW / 2)
    const py0 = Math.round(labelY - pillH / 2)

    ctx.fillStyle = pal.plateBg
    ctx.strokeStyle = isHovered
      ? pal.hoverRing
      : occ.isFocused
        ? pal.focusRing
        : occ.activity === 'attention'
          ? pal.alertBg
          : pal.plateBorder
    ctx.lineWidth = isHovered || occ.isFocused ? 1.4 : 1

    roundRectPath(ctx, px0, py0, pillW, pillH, 4)
    ctx.fill()
    ctx.stroke()

    // Kind dot on left of nameplate (cyan = bot, violet = worker)
    ctx.fillStyle = occ.kind === 'bot' ? '#38bdf8' : '#a78bfa'
    ctx.beginPath()
    ctx.arc(px0 + 6, labelY, 2.2, 0, Math.PI * 2)
    ctx.fill()

    // Name text centered in remaining pill width
    ctx.fillStyle = pal.plateText
    ctx.fillText(shortName, px0 + 11 + (pillW - 14) / 2, labelY + 0.5, pillW - 15)

    // Subtle floating speech pill for working agents showing task/branch
    if (occ.activity === 'working' && actor.waypoints.length === 0) {
      const bubbleText = truncateText(occ.taskTitle || occ.branch || occ.agentKind || 'Working', 15)
      if (bubbleText) {
        const floatOff = Math.sin(time * 2 + actor.animSeed) * 1.5
        const bx = actor.x * PIXEL_SCALE
        const by = (actor.y - 25) * PIXEL_SCALE + floatOff
        ctx.font = '500 9px ui-monospace, "Cascadia Mono", Consolas, monospace'
        const bw = Math.min(112, Math.ceil(ctx.measureText(bubbleText).width + 12))
        const bh = 14
        const rx = Math.max(4, Math.min(layout.vw * PIXEL_SCALE - bw - 4, Math.round(bx - bw / 2)))
        const ry = Math.max(4, Math.round(by - bh / 2))

        ctx.fillStyle = pal.pillBg
        ctx.strokeStyle = pal.pillBorder
        ctx.lineWidth = 1
        roundRectPath(ctx, rx, ry, bw, bh, 5)
        ctx.fill()
        ctx.stroke()

        ctx.fillStyle = pal.pillText
        ctx.fillText(bubbleText, rx + bw / 2, ry + bh / 2 + 0.5, bw - 8)
        ctx.font = '600 9.5px ui-monospace, "Cascadia Mono", Consolas, monospace'
      }
    }
  }

  // Click ripples
  for (const rip of state.ripples) {
    const progress = rip.age / 0.45
    const radius = 6 + progress * 24
    ctx.strokeStyle = rip.color
    ctx.globalAlpha = Math.max(0, 1 - progress)
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.arc(rip.x * PIXEL_SCALE, rip.y * PIXEL_SCALE, radius, 0, Math.PI * 2)
    ctx.stroke()
    ctx.globalAlpha = 1
  }

  ctx.restore()
}

function roundRectPath(c, x, y, w, h, radius) {
  c.beginPath()
  c.moveTo(x + radius, y)
  c.lineTo(x + w - radius, y)
  c.quadraticCurveTo(x + w, y, x + w, y + radius)
  c.lineTo(x + w, y + h - radius)
  c.quadraticCurveTo(x + w, y + h, x + w - radius, y + h)
  c.lineTo(x + radius, y + h)
  c.quadraticCurveTo(x, y + h, x, y + h - radius)
  c.lineTo(x, y + radius)
  c.quadraticCurveTo(x, y, x + radius, y)
  c.closePath()
}

// ---------- Simulation & Render Loop ----------

function stepSimulation(dt) {
  const speed = 34 // virtual pixels per second
  for (const actor of state.actors.values()) {
    if (actor.waypoints.length > 0) {
      const next = actor.waypoints[0]
      const dx = next.x - actor.x
      const dy = next.y - actor.y
      const dist = Math.hypot(dx, dy)
      if (dist <= speed * dt) {
        actor.x = next.x
        actor.y = next.y
        actor.waypoints.shift()
        if (actor.waypoints.length === 0 && actor.targetFacing) {
          actor.facing = actor.targetFacing
        }
      } else {
        actor.x += (dx / dist) * speed * dt
        actor.y += (dy / dist) * speed * dt
        actor.walkPhase += dt * 7
        if (Math.abs(dx) > Math.abs(dy)) {
          actor.facing = dx > 0 ? 'right' : 'left'
        } else {
          actor.facing = dy > 0 ? 'down' : 'up'
        }
      }
    }
  }

  // Update ripples
  for (let i = state.ripples.length - 1; i >= 0; i -= 1) {
    state.ripples[i].age += dt
    if (state.ripples[i].age >= 0.45) {
      state.ripples.splice(i, 1)
    }
  }
}

function renderOfficeFrame() {
  if (!state.layout || state.view !== 'office') return
  const layout = state.layout
  const pal = PALETTES[state.theme] || PALETTES.dark
  const dpr = Math.min(3, window.devicePixelRatio || 1)
  const time = state.elapsedSec

  // Fill entire canvas backdrop first (in case container is taller than room)
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.fillStyle = pal.backdrop
  ctx.fillRect(0, 0, elCanvas.width, elCanvas.height)

  // Pixel art coordinate space
  ctx.setTransform(PIXEL_SCALE * dpr, 0, 0, PIXEL_SCALE * dpr, 0, 0)
  ctx.imageSmoothingEnabled = false

  drawFloor(layout, pal)
  drawTopWall(layout, pal, time)

  // Map deskIndex -> occupant for monitor state rendering
  const deskOccupant = new Map()
  for (const actor of state.actors.values()) {
    deskOccupant.set(actor.deskIndex % layout.desks.length, actor.occupant)
  }

  for (const desk of layout.desks) {
    const occ = deskOccupant.get(desk.index) || null
    const isHovered = Boolean(occ && state.hoveredId === occ.id)
    drawWorkstation(desk, occ, isHovered, pal, time)
  }

  drawLounge(layout, pal, time)
  drawSteamParticles(layout, time)

  // Sort actors by Y coordinate for natural 2.5D depth overlapping
  const sortedActors = Array.from(state.actors.values()).sort((a, b) => a.y - b.y)
  for (const actor of sortedActors) {
    drawCharacterSprite(
      ctx,
      actor.x,
      actor.y,
      actor.appearance,
      {
        walking: actor.waypoints.length > 0,
        walkPhase: actor.walkPhase,
        posture: actor.posture,
        facing: actor.facing,
        activity: actor.occupant.activity,
        rawState: actor.occupant.rawState,
        isHovered: state.hoveredId === actor.id,
        isFocused: actor.occupant.isFocused,
        animSeed: actor.animSeed
      },
      time
    )
  }

  drawCrispOverlays(layout, pal, dpr, time)
}

function animationLoop(nowMs) {
  const dt = Math.min(0.05, Math.max(0.001, (nowMs - state.lastFrameMs) / 1000))
  state.lastFrameMs = nowMs
  state.elapsedSec += dt

  stepSimulation(dt)
  renderOfficeFrame()
  requestAnimationFrame(animationLoop)
}

// ---------- Hit Testing & Tooltip ----------

function hitTestCanvas(cssX, cssY) {
  if (!state.layout) return null
  const vx = cssX / PIXEL_SCALE
  const vy = cssY / PIXEL_SCALE

  // First check character bounding boxes (front-most first)
  const actors = Array.from(state.actors.values()).sort((a, b) => b.y - a.y)
  for (const actor of actors) {
    if (vx >= actor.x - 10 && vx <= actor.x + 10 && vy >= actor.y - 22 && vy <= actor.y + 8) {
      return actor
    }
  }

  // Also check desk bays for seated/assigned occupants
  for (const actor of actors) {
    const desk = state.layout.desks[actor.deskIndex % state.layout.desks.length]
    if (
      actor.occupant.activity !== 'idle' &&
      vx >= desk.x + 2 &&
      vx <= desk.x + desk.w - 2 &&
      vy >= desk.y + 2 &&
      vy <= desk.y + desk.h - 1
    ) {
      return actor
    }
  }

  return null
}

function renderTooltip(actor, clientX, clientY) {
  if (!actor) {
    elTooltip.classList.add('hidden')
    return
  }

  const occ = actor.occupant
  elTooltip.textContent = ''

  const header = document.createElement('div')
  header.className = 'tt-header'

  const nameEl = document.createElement('span')
  nameEl.className = 'tt-name'
  nameEl.textContent = occ.name

  const badge = document.createElement('span')
  badge.className = `kind-badge ${occ.kind === 'bot' ? 'kind-bot' : 'kind-worker'}`
  badge.textContent = occ.kind === 'bot' ? 'Bot' : 'Worker'

  header.append(nameEl, badge)
  elTooltip.appendChild(header)

  const rows = [
    ['Status', statusLabel(occ)],
    occ.project ? ['Project', occ.project] : null,
    occ.branch ? ['Branch', occ.branch] : null,
    occ.agentKind ? ['Agent', occ.agentKind] : null,
    occ.sinceMs ? ['Duration', formatDuration(occ.sinceMs)] : null
  ].filter(Boolean)

  for (const [k, v] of rows) {
    const row = document.createElement('div')
    row.className = 'tt-row'
    const kEl = document.createElement('span')
    kEl.textContent = k
    const vEl = document.createElement('span')
    vEl.textContent = v
    row.append(kEl, vEl)
    elTooltip.appendChild(row)
  }

  if (occ.taskTitle) {
    const taskEl = document.createElement('div')
    taskEl.className = 'tt-task'
    taskEl.textContent = occ.taskTitle
    elTooltip.appendChild(taskEl)
  }

  const hint = document.createElement('div')
  hint.className = 'tt-hint'
  hint.textContent = state.demoMode ? 'Demo preview occupant' : 'Click to jump in Orca'
  elTooltip.appendChild(hint)

  elTooltip.classList.remove('hidden')

  // Position cleanly inside stage bounds
  const stageRect = elTooltip.parentElement.getBoundingClientRect()
  const ttW = elTooltip.offsetWidth || 200
  const ttH = elTooltip.offsetHeight || 110
  let left = clientX - stageRect.left + 12
  let top = clientY - stageRect.top + 12

  if (left + ttW > stageRect.width - 6) {
    left = Math.max(6, clientX - stageRect.left - ttW - 12)
  }
  if (top + ttH > stageRect.height - 6) {
    top = Math.max(6, clientY - stageRect.top - ttH - 12)
  }

  elTooltip.style.left = `${Math.round(left)}px`
  elTooltip.style.top = `${Math.round(top)}px`
}

// ---------- Mini Avatar Canvas for List View ----------

function createMiniAvatarCanvas(occ) {
  const c = document.createElement('canvas')
  c.width = 26
  c.height = 26
  c.className = 'roster-avatar'
  const c2 = c.getContext('2d')
  if (c2) {
    c2.imageSmoothingEnabled = false
    c2.scale(1.3, 1.3)
    drawCharacterSprite(
      c2,
      10,
      19,
      appearanceFor(occ),
      {
        walking: false,
        walkPhase: 0,
        posture: occ.activity === 'attention' ? 'waving' : 'coffee',
        facing: 'down',
        activity: occ.activity,
        rawState: occ.rawState,
        isHovered: false,
        isFocused: false,
        animSeed: 0
      },
      0
    )
  }
  return c
}

// ---------- HUD & List View Rendering ----------

function updateHudAndViews() {
  const snap = activeSnapshot()
  const visible = filteredOccupants()

  elCountWorking.textContent = String(snap.counts.working)
  elCountAttention.textContent = String(snap.counts.attention)
  elCountIdle.textContent = String(snap.counts.idle)
  elChipAttention.classList.toggle('has-attention', snap.counts.attention > 0)

  elFCountAll.textContent = String(snap.counts.total)
  elFCountBots.textContent = String(snap.counts.bots)
  elFCountWorkers.textContent = String(snap.counts.workers)
  elFCountActive.textContent = String(snap.counts.working + snap.counts.attention)

  elDemoBanner.classList.toggle('hidden', !state.demoMode)
  btnDemo.classList.toggle('active', state.demoMode)
  btnDemo.setAttribute('aria-pressed', String(state.demoMode))

  for (const btn of filterButtons) {
    btn.classList.toggle('active', btn.dataset.filter === state.filter)
  }

  btnViewOffice.classList.toggle('active', state.view === 'office')
  btnViewOffice.setAttribute('aria-selected', String(state.view === 'office'))
  btnViewList.classList.toggle('active', state.view === 'list')
  btnViewList.setAttribute('aria-selected', String(state.view === 'list'))

  elOfficeView.classList.toggle('hidden', state.view !== 'office')
  elListView.classList.toggle('hidden', state.view !== 'list')

  // Empty state overlay for office view
  const showEmpty = state.view === 'office' && visible.length === 0 && !state.demoMode
  elEmptyOverlay.classList.toggle('hidden', !showEmpty)
  if (showEmpty) {
    if (snap.counts.total === 0) {
      elEmptyTitle.textContent = state.hasLoadedOnce ? 'The studio is quiet' : 'Loading Agent Office…'
      elEmptySub.textContent = state.hasLoadedOnce
        ? 'Open a Bot or Git worktree agent in Orca to see them move into the office.'
        : 'Scanning your Orca bots and worktree agents…'
    } else {
      elEmptyTitle.textContent = 'No matching occupants'
      elEmptySub.textContent = 'Switch filters above to see the rest of your studio.'
    }
  }

  syncActorsWithSnapshot()
  if (state.view === 'list') {
    renderListView(visible)
  }
}

function renderListView(visible) {
  elListView.textContent = ''
  if (visible.length === 0) {
    const empty = document.createElement('div')
    empty.className = 'list-empty'
    empty.textContent =
      activeSnapshot().counts.total === 0
        ? 'No Orca bots or worktree agents found. Try Demo Preview to test animations.'
        : 'No occupants match the current filter.'
    elListView.appendChild(empty)
    return
  }

  for (const occ of visible) {
    const row = document.createElement('button')
    row.type = 'button'
    row.className = `roster-row${occ.isFocused ? ' focused' : ''}`
    row.setAttribute('role', 'listitem')
    row.addEventListener('click', () => {
      void focusOccupant(occ)
    })

    row.appendChild(createMiniAvatarCanvas(occ))

    const body = document.createElement('div')
    body.className = 'roster-body'

    const head = document.createElement('div')
    head.className = 'roster-head'

    const name = document.createElement('span')
    name.className = 'roster-name'
    name.textContent = occ.name

    const kindBadge = document.createElement('span')
    kindBadge.className = `kind-badge ${occ.kind === 'bot' ? 'kind-bot' : 'kind-worker'}`
    kindBadge.textContent = occ.kind === 'bot' ? 'BOT' : 'WORKER'

    head.append(name, kindBadge)
    if (occ.unread) {
      const dot = document.createElement('span')
      dot.className = 'unread-dot'
      dot.title = 'Unread activity'
      head.appendChild(dot)
    }
    body.appendChild(head)

    const metaParts = [occ.project, occ.branch, occ.agentKind].filter(Boolean)
    if (metaParts.length > 0) {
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
    const statusClass =
      occ.activity === 'working'
        ? 'status-working'
        : occ.activity === 'attention'
          ? 'status-attention'
          : occ.rawState === 'done'
            ? 'status-done'
            : 'status-idle'
    pill.className = `status-pill ${statusClass}`
    pill.textContent = statusLabel(occ)

    right.appendChild(pill)

    const dur = formatDuration(occ.sinceMs)
    if (dur) {
      const timeEl = document.createElement('span')
      timeEl.className = 'roster-time'
      timeEl.textContent = dur
      right.appendChild(timeEl)
    }

    row.append(body, right)
    elListView.appendChild(row)
  }
}

// ---------- Worker Bridge ----------

async function fetchSnapshot(showSpinner = false) {
  if (typeof window.orca === 'undefined' || !window.orca?.plugin) {
    state.hasLoadedOnce = true
    updateHudAndViews()
    return
  }

  if (showSpinner) btnRefresh.classList.add('spinning')
  try {
    const snap = await window.orca.plugin.request('office.snapshot')
    if (snap && Array.isArray(snap.occupants)) {
      state.realSnapshot = snap
      state.hasLoadedOnce = true
      updateHudAndViews()
    }
  } catch (err) {
    state.hasLoadedOnce = true
    showToast(`Could not load agents: ${err?.message || String(err)}`)
    updateHudAndViews()
  } finally {
    if (showSpinner) btnRefresh.classList.remove('spinning')
  }
}

async function focusOccupant(occ) {
  if (state.demoMode) {
    showToast(`Demo preview: ${occ.name} (${statusLabel(occ)})`)
    return
  }
  if (typeof window.orca === 'undefined' || !window.orca?.plugin) {
    showToast(`Selected ${occ.name}`)
    return
  }

  try {
    const res = await window.orca.plugin.request('office.focus', {
      workspaceId: occ.workspaceId,
      terminalId: occ.terminalId
    })
    if (res?.ok) {
      showToast(`Jumped to ${occ.name}`)
    } else {
      showToast(res?.error || `Could not open ${occ.name}`)
    }
  } catch (err) {
    showToast(`Jump failed: ${err?.message || String(err)}`)
  }
}

// ---------- Demo Mode Animation Cycle ----------

function setDemoMode(enabled) {
  state.demoMode = enabled
  if (state.demoCycleTimer) {
    clearInterval(state.demoCycleTimer)
    state.demoCycleTimer = null
  }
  if (enabled) {
    state.demoSnapshot = createDemoSnapshot()
    state.demoStep = 0
    state.demoCycleTimer = setInterval(() => {
      state.demoStep = (state.demoStep + 1) % 3
      const next = state.demoSnapshot.occupants.map((o) => ({ ...o }))
      const perf = next.find((o) => o.id === 'demo::wk-perf')
      const docs = next.find((o) => o.id === 'demo::wk-docs')
      if (perf && docs) {
        if (state.demoStep === 1) {
          perf.activity = 'idle'
          perf.rawState = 'done'
          perf.taskTitle = 'Frame budget < 2ms!'
          docs.activity = 'working'
          docs.rawState = 'working'
          docs.agentKind = 'claude'
          docs.taskTitle = 'Writing quickstart'
        } else if (state.demoStep === 2) {
          perf.activity = 'attention'
          perf.rawState = 'waiting'
          perf.taskTitle = 'Ready to merge PR?'
          docs.activity = 'idle'
          docs.rawState = 'done'
          docs.taskTitle = 'Docs updated'
        } else {
          perf.activity = 'working'
          perf.rawState = 'working'
          perf.taskTitle = 'Profiling frame times'
          docs.activity = 'idle'
          docs.rawState = 'inactive'
          docs.taskTitle = null
        }
      }
      state.demoSnapshot = summarizeSnapshot(next, 'demo-ws-1')
      updateHudAndViews()
    }, 8500)
  }
  updateHudAndViews()
}

// ---------- Event Listeners ----------

btnViewOffice.addEventListener('click', () => {
  state.view = 'office'
  elTooltip.classList.add('hidden')
  updateHudAndViews()
})

btnViewList.addEventListener('click', () => {
  state.view = 'list'
  elTooltip.classList.add('hidden')
  updateHudAndViews()
})

btnDemo.addEventListener('click', () => setDemoMode(!state.demoMode))
btnExitDemo.addEventListener('click', () => setDemoMode(false))
btnEmptyDemo.addEventListener('click', () => setDemoMode(true))
btnRefresh.addEventListener('click', () => void fetchSnapshot(true))
btnEmptyRefresh.addEventListener('click', () => void fetchSnapshot(true))

for (const btn of filterButtons) {
  btn.addEventListener('click', () => {
    state.filter = btn.dataset.filter || 'all'
    elTooltip.classList.add('hidden')
    updateHudAndViews()
  })
}

elCanvas.addEventListener('mousemove', (ev) => {
  const rect = elCanvas.getBoundingClientRect()
  const cssX = ev.clientX - rect.left
  const cssY = ev.clientY - rect.top
  state.pointerX = cssX
  state.pointerY = cssY
  state.pointerInCanvas = true

  const hit = hitTestCanvas(cssX, cssY)
  state.hoveredId = hit ? hit.id : null
  elCanvas.classList.toggle('clickable', Boolean(hit))
  renderTooltip(hit, ev.clientX, ev.clientY)
})

elCanvas.addEventListener('mouseleave', () => {
  state.pointerInCanvas = false
  state.hoveredId = null
  elCanvas.classList.remove('clickable')
  elTooltip.classList.add('hidden')
})

elCanvas.addEventListener('click', (ev) => {
  const rect = elCanvas.getBoundingClientRect()
  const hit = hitTestCanvas(ev.clientX - rect.left, ev.clientY - rect.top)
  if (!hit) return

  state.ripples.push({
    x: hit.x,
    y: hit.y,
    age: 0,
    color: hit.occupant.kind === 'bot' ? '#38bdf8' : '#a78bfa'
  })
  void focusOccupant(hit.occupant)
})

const resizeObserver = new ResizeObserver(() => {
  syncActorsWithSnapshot()
})
resizeObserver.observe(elOfficeView)

// Watch theme changes (Orca event + HTML class + OS fallback)
if (typeof window.orca !== 'undefined' && window.orca?.on) {
  window.orca.on('theme', (t) => {
    if (t?.colorScheme === 'light' || t?.colorScheme === 'dark') {
      state.theme = t.colorScheme
    } else {
      state.theme = detectTheme()
    }
  })
}

const themeClassObserver = new MutationObserver(() => {
  state.theme = detectTheme()
})
themeClassObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })

if (window.matchMedia) {
  window.matchMedia('(prefers-color-scheme: light)').addEventListener('change', () => {
    state.theme = detectTheme()
  })
}

// Subscribe to live worker snapshot pushes
if (typeof window.orca !== 'undefined' && window.orca?.plugin?.on) {
  window.orca.plugin.on('office.updated', (snapshot) => {
    if (snapshot && Array.isArray(snapshot.occupants)) {
      state.realSnapshot = snapshot
      state.hasLoadedOnce = true
      updateHudAndViews()
    }
  })
}

// Periodic UI-only refresh of relative elapsed times in List view (no host calls)
setInterval(() => {
  if (state.view === 'list') {
    renderListView(filteredOccupants())
  }
}, 30000)

// Boot
updateHudAndViews()
void fetchSnapshot(false)
requestAnimationFrame(animationLoop)
