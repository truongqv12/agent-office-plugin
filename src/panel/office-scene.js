// Animated office scene. The room (walls, pods, furniture, signs) is painted once into an offscreen
// layer and only repainted when the layout, theme, hour or team list changes; each frame draws that
// layer plus monitors, clock hands and characters, at 12 fps when everyone sits still and 30 fps
// while someone walks.
import { CARPETS, PALETTES, appearanceFor, drawCharacterSprite, hashString, skyFor } from './sprites.js'
import { PIXEL_SCALE, computeOfficeLayout, deskSpot, routeBetween } from './office-layout.js'

const WALK_SPEED = 36
const FPS_STILL = 12
const FPS_MOVING = 30
/** Idle bots take a short, deterministic break: BREAK_S seconds out of every BREAK_PERIOD_S. */
const BREAK_PERIOD_S = 180
const BREAK_S = 26

export function isOnBreak(id, nowSec) {
  return (nowSec + (hashString(id) % BREAK_PERIOD_S)) % BREAK_PERIOD_S < BREAK_S
}

function truncateToWidth(c, text, maxW) {
  if (c.measureText(text).width <= maxW) return text
  let s = text
  while (s.length > 1 && c.measureText(`${s}…`).width > maxW) s = s.slice(0, -1)
  return `${s}…`
}

/** What a character's nameplate shows: its work state, or a break when it sits in the lounge or meeting room. */
export function plateStatus(actor) {
  if (actor.leaving) return 'done'
  if (actor.destKey !== 'desk') return 'break'
  return actor.occ.activity
}

/** Colours match the header chips: green working, amber waiting on you, grey idle. */
const PLATE_STYLE = {
  working: { fill: '#22c55e', hi: '#bbf7d0' },
  attention: { fill: '#f59e0b', hi: '#fef3c7' },
  idle: { fill: '#94a3b8', hi: '#e2e8f0' },
  break: { fill: '#b7794a', hi: '#f5d0a9' },
  done: { fill: '#38bdf8', hi: '#e0f2fe' }
}

function drawPlateIcon(c, status, x, y, t, seed) {
  const r = (rx, ry, w, h) => c.fillRect(rx, ry, w, h)
  c.fillStyle = '#ffffff'
  if (status === 'working') {
    // Three typing bars bouncing.
    for (let i = 0; i < 3; i += 1) {
      const h = 2 + ((Math.floor(t * 7 + seed * 5) + i * 2) % 4)
      r(x + 1.5 + i * 2.2, y + 7 - h, 1.4, h)
    }
  } else if (status === 'attention') {
    if (Math.floor(t * 3) % 2 === 0) {
      r(x + 3.8, y + 1.5, 1.6, 3.8)
      r(x + 3.8, y + 6, 1.6, 1.4)
    }
  } else if (status === 'idle') {
    c.font = '700 7px ui-sans-serif, system-ui, "Segoe UI", sans-serif'
    c.fillText('z', x + 2.6, y + 4.4 - Math.sin(t * 1.5 + seed) * 0.6)
  } else if (status === 'break') {
    // Coffee cup with a handle.
    r(x + 2, y + 3, 4, 4)
    r(x + 6, y + 4, 1.2, 2)
    c.globalAlpha *= 0.7
    r(x + 3, y + 1 - ((t * 2) % 1), 1, 1.2)
    c.globalAlpha /= 0.7
  } else {
    // Check mark.
    r(x + 1.8, y + 4, 1.4, 1.4)
    r(x + 3, y + 5.2, 1.4, 1.4)
    r(x + 4.2, y + 4, 1.4, 1.4)
    r(x + 5.4, y + 2.8, 1.4, 1.4)
  }
}

function drawNameplate(c, actor, status, pal, P, maxW, t) {
  const occ = actor.occ
  const isBot = occ.kind === 'bot'
  const style = PLATE_STYLE[status] ?? PLATE_STYLE.idle
  const font = `${isBot ? 700 : 600} 8.5px ui-sans-serif, system-ui, "Segoe UI", sans-serif`
  c.font = font
  const ICON = 9
  const label = truncateToWidth(c, occ.name, Math.max(20, maxW - ICON - 9))
  const textW = c.measureText(label).width
  const w = Math.round(ICON + textW + 9)
  const h = 15
  const x = Math.round(actor.x * P - w / 2)
  const y = Math.round(actor.y * P - 1)

  roundRect(c, x + 0.5, y + 0.5, w - 1, h - 1, 3)
  c.fillStyle = pal.pillBg
  c.fill()
  c.strokeStyle = isBot ? pal.plateBotBorder : pal.pillBorder
  c.lineWidth = 1
  c.stroke()

  // Status icon
  roundRect(c, x + 2, y + 2, ICON, 8, 2)
  c.fillStyle = style.fill
  c.fill()
  drawPlateIcon(c, status, x + 2, y + 2, t, actor.animSeed)

  // Name
  c.font = font
  c.fillStyle = isBot ? pal.plateBotText : pal.pillText
  c.fillText(label, x + ICON + 5, y + 6.5)

  // Status bar: a moving cast-bar shine while working, a blink while waiting on you.
  const bx = x + 2
  const by = y + h - 4
  const bw = w - 4
  c.fillStyle = pal.plateTrack
  c.fillRect(bx, by, bw, 2)
  if (status === 'idle') return
  const base = c.globalAlpha
  if (status === 'attention') c.globalAlpha = base * (0.55 + 0.45 * Math.abs(Math.sin(t * 4)))
  else if (status === 'break') c.globalAlpha = base * (0.7 + 0.3 * Math.sin(t * 1.2))
  c.fillStyle = style.fill
  c.fillRect(bx, by, bw, 2)
  if (status === 'working') {
    const span = bw + 10
    const hx = bx - 10 + ((t * 28 + actor.animSeed * 13) % span)
    c.fillStyle = style.hi
    c.fillRect(Math.max(bx, hx), by, Math.max(0, Math.min(hx + 8, bx + bw) - Math.max(bx, hx)), 2)
  }
  c.globalAlpha = base
}

function roundRect(c, x, y, w, h, r) {
  c.beginPath()
  c.moveTo(x + r, y)
  c.arcTo(x + w, y, x + w, y + h, r)
  c.arcTo(x + w, y + h, x, y + h, r)
  c.arcTo(x, y + h, x, y, r)
  c.arcTo(x, y, x + w, y, r)
  c.closePath()
}

export class OfficeScene {
  constructor(canvas) {
    this.canvas = canvas
    this.ctx = canvas.getContext('2d', { alpha: false })
    this.staticLayer = document.createElement('canvas')
    this.staticKey = ''
    this.theme = 'dark'
    this.snapshot = null
    this.layout = null
    this.cssWidth = 0
    this.actors = new Map()
    this.hoveredId = null
    this.matches = () => true
    this.visible = true
    this.lastFrame = 0
    this.lastTick = performance.now()
    this.time = 0
    this.loop = this.loop.bind(this)
    requestAnimationFrame(this.loop)
  }

  setTheme(theme) {
    this.theme = theme === 'light' ? 'light' : 'dark'
  }

  setVisible(visible) {
    const was = this.visible
    this.visible = visible
    if (visible && !was) this.renderNow()
  }

  /** Filters only dim characters; nobody moves or changes desk. */
  /** Widest a nameplate may be: its desk cell, or a fixed width away from the desks. */
  plateMaxWidth(actor) {
    const spot = this.layout ? deskSpot(this.layout, actor.occ.teamId, actor.occ.slot) : null
    return spot ? (spot.desk.w - 2) * PIXEL_SCALE : 110
  }

  setFilter(matches) {
    this.matches = matches
  }

  setHovered(id) {
    this.hoveredId = id
  }

  resize(cssWidth) {
    if (cssWidth <= 0 || cssWidth === this.cssWidth) return
    this.cssWidth = cssWidth
    this.relayout()
    this.renderNow()
  }

  /** `animate`: new workers walk in from the door and finished ones walk out. */
  setSnapshot(snapshot, animate) {
    this.snapshot = snapshot
    this.relayout()
    const seen = new Set()
    for (const occ of snapshot.occupants) {
      seen.add(occ.id)
      const actor = this.actors.get(occ.id)
      if (actor) {
        const moved = actor.occ.teamId !== occ.teamId || actor.occ.slot !== occ.slot
        actor.occ = occ
        actor.leaving = false
        if (moved && actor.destKey === 'desk' && this.layout) {
          const desk = this.spotFor(occ, 'desk')
          if (desk) {
            actor.waypoints = routeBetween(this.layout, actor.at, desk)
            actor.at = desk
          }
        }
        continue
      }
      const desk = this.spotFor(occ, 'desk')
      if (!desk) continue
      const fresh = {
        id: occ.id,
        occ,
        appearance: appearanceFor(occ),
        animSeed: (hashString(occ.id) % 1000) / 160,
        x: desk.x,
        y: desk.y,
        at: desk,
        destKey: 'desk',
        waypoints: [],
        walkPhase: 0,
        facing: 'up',
        leaving: false
      }
      if (animate && occ.kind === 'worker' && this.layout) {
        const door = this.layout.entrance
        fresh.x = door.x
        fresh.y = door.y
        fresh.waypoints = routeBetween(this.layout, door, desk)
      }
      this.actors.set(occ.id, fresh)
    }
    for (const actor of this.actors.values()) {
      if (seen.has(actor.id) || actor.leaving) continue
      if (animate && actor.occ.kind === 'worker' && this.layout) {
        actor.leaving = true
        actor.occ = { ...actor.occ, activity: 'idle', rawState: 'done' }
        actor.waypoints = routeBetween(this.layout, actor.at, this.layout.entrance)
        actor.at = this.layout.entrance
      } else {
        this.actors.delete(actor.id)
      }
    }
    this.renderNow()
  }

  /** Draws a frame right away (data or size changed) instead of waiting for the next tick. */
  renderNow() {
    if (!this.visible || !this.layout) return
    try {
      this.render()
    } catch (err) {
      console.error('Agent Office render failed', err)
    }
  }

  relayout() {
    if (!this.snapshot || this.cssWidth <= 0) return
    const layoutKey = `${this.cssWidth}|${this.snapshot.teams.map((t) => `${t.id}@${t.seat}`).join(',')}`
    const dpr = Math.min(3, window.devicePixelRatio || 1)
    if (layoutKey === this.layoutKey && dpr === this.dpr) return
    this.layoutKey = layoutKey
    this.layout = computeOfficeLayout(this.cssWidth, this.snapshot.teams)
    const P = PIXEL_SCALE
    const cssW = this.layout.W * P
    const cssH = this.layout.H * P
    this.canvas.style.width = `${cssW}px`
    this.canvas.style.height = `${cssH}px`
    const w = Math.round(cssW * dpr)
    const h = Math.round(cssH * dpr)
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w
      this.canvas.height = h
    }
    this.dpr = dpr
    // The floor plan changed (resize or a team came or went): put everyone straight at their spot.
    for (const actor of this.actors.values()) {
      if (actor.leaving) {
        this.actors.delete(actor.id)
        continue
      }
      const spot = this.spotFor(actor.occ, actor.destKey) ?? this.spotFor(actor.occ, 'desk')
      if (!spot) continue
      actor.x = spot.x
      actor.y = spot.y
      actor.at = spot
      actor.waypoints = []
    }
  }

  spotFor(occ, key) {
    const layout = this.layout
    if (!layout) return null
    if (key === 'desk') return deskSpot(layout, occ.teamId, occ.slot)
    const [kind, idx] = key.split(':')
    const list = kind === 'meet' ? layout.meetSeats : layout.loungeSpots
    return list[Number(idx) % list.length] ?? null
  }

  /** Which idle bots are on a break right now and where they go: same answer for the same second. */
  breakPlan(nowSec) {
    const plan = new Map()
    if (!this.layout) return plan
    const resting = [...this.actors.values()]
      .filter((a) => !a.leaving && a.occ.kind === 'bot' && a.occ.activity === 'idle' && isOnBreak(a.id, nowSec))
      .map((a) => a.id)
      .sort()
    const meet = this.layout.meetSeats.length
    const lounge = this.layout.loungeSpots.length
    resting.forEach((id, i) => {
      const h = hashString(id)
      if (h % 3 === 0 && i < meet) plan.set(id, `meet:${i}`)
      else plan.set(id, `lounge:${(i + h) % lounge}`)
    })
    // Two bots never share a lounge spot.
    const used = new Set()
    for (const [id, key] of plan) {
      if (!key.startsWith('lounge:')) continue
      let idx = Number(key.split(':')[1])
      let guard = 0
      while (used.has(idx) && guard < lounge) {
        idx = (idx + 1) % lounge
        guard += 1
      }
      used.add(idx)
      plan.set(id, `lounge:${idx}`)
    }
    return plan
  }

  update(dt) {
    if (!this.layout) return false
    const nowSec = Date.now() / 1000
    const plan = this.breakPlan(nowSec)
    let moving = false
    for (const actor of this.actors.values()) {
      if (!actor.leaving) {
        const key = plan.get(actor.id) ?? 'desk'
        if (key !== actor.destKey) {
          const spot = this.spotFor(actor.occ, key)
          if (spot) {
            actor.waypoints = routeBetween(this.layout, actor.at, spot)
            actor.at = spot
            actor.destKey = key
          }
        }
      }
      if (actor.waypoints.length === 0) continue
      moving = true
      let budget = WALK_SPEED * dt
      while (budget > 0 && actor.waypoints.length > 0) {
        const next = actor.waypoints[0]
        const dx = next.x - actor.x
        const dy = next.y - actor.y
        const dist = Math.hypot(dx, dy)
        if (dist <= budget) {
          actor.x = next.x
          actor.y = next.y
          actor.waypoints.shift()
          budget -= dist
        } else {
          actor.x += (dx / dist) * budget
          actor.y += (dy / dist) * budget
          actor.facing = Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up'
          budget = 0
        }
      }
      actor.walkPhase += dt * 7
      if (actor.waypoints.length === 0 && actor.leaving) this.actors.delete(actor.id)
    }
    return moving
  }

  loop(now) {
    requestAnimationFrame(this.loop)
    const dt = Math.min(0.1, Math.max(0, (now - this.lastTick) / 1000))
    this.lastTick = now
    this.time += dt
    const moving = this.update(dt)
    if (!this.visible || !this.layout) return
    const interval = 1000 / (moving ? FPS_MOVING : FPS_STILL)
    if (now - this.lastFrame < interval) return
    this.lastFrame = now
    this.renderNow()
  }

  hitTest(cssX, cssY) {
    const vx = cssX / PIXEL_SCALE
    const vy = cssY / PIXEL_SCALE
    const actors = [...this.actors.values()].filter((a) => !a.leaving).sort((a, b) => b.y - a.y)
    for (const a of actors) {
      if (vx >= a.x - 8 && vx <= a.x + 8 && vy >= a.y - 22 && vy <= a.y + 4) return a.occ
    }
    return null
  }

  // ---------- Static room layer ----------

  ensureStatic() {
    const L = this.layout
    const snap = this.snapshot
    const hour = new Date().getHours()
    const teamsKey = snap.teams.map((t) => `${t.id}:${t.name}:${t.overflow}`).join('|')
    const c = snap.counts
    const key = [this.canvas.width, this.canvas.height, this.theme, hour, teamsKey, c.working, c.attention, c.idle, c.finishedHidden].join('#')
    if (key === this.staticKey) return
    this.staticKey = key
    const layer = this.staticLayer
    layer.width = this.canvas.width
    layer.height = this.canvas.height
    const g = layer.getContext('2d')
    const pal = PALETTES[this.theme]
    const S = PIXEL_SCALE * this.dpr
    g.setTransform(1, 0, 0, 1, 0, 0)
    g.fillStyle = pal.backdrop
    g.fillRect(0, 0, layer.width, layer.height)
    g.setTransform(S, 0, 0, S, 0, 0)
    g.imageSmoothingEnabled = false
    const r = (x, y, w, h, color) => {
      g.fillStyle = color
      g.fillRect(x, y, w, h)
    }

    // Floor planks
    for (let y = L.wallH; y < L.H; y += 6) {
      r(0, y, L.W, 6, ((y - L.wallH) / 6) % 2 === 0 ? pal.floorA : pal.floorB)
      r(0, y + 5, L.W, 1, pal.floorLine)
    }

    this.paintWall(g, r, pal, hour)
    for (const pod of L.pods.values()) this.paintPod(g, r, pal, pod)
    this.paintMeeting(g, r, pal)
    this.paintLounge(g, r, pal)

    // Crisp text in CSS pixels
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0)
    const P = PIXEL_SCALE
    g.textBaseline = 'middle'
    for (const pod of L.pods.values()) {
      const team = pod.team
      g.font = '600 9.5px ui-sans-serif, system-ui, "Segoe UI", sans-serif'
      const plateX = (pod.x + 3) * P
      const plateY = (pod.y + 2) * P
      const overflow = team.overflow > 0 ? `+${team.overflow}` : ''
      const maxW = (pod.w - 6) * P - (overflow ? 26 : 0) - 14
      const label = truncateToWidth(g, team.name, maxW)
      const textW = g.measureText(label).width
      roundRect(g, plateX, plateY, textW + 16, 18, 4)
      g.fillStyle = pal.signBg
      g.fill()
      g.strokeStyle = pal.signBorder
      g.lineWidth = 1
      g.stroke()
      g.fillStyle = team.kind === 'bot' ? '#38bdf8' : '#a78bfa'
      g.fillRect(plateX + 5, plateY + 7, 4, 4)
      g.fillStyle = pal.signText
      g.textAlign = 'left'
      g.fillText(label, plateX + 12, plateY + 9.5)
      if (overflow) {
        const ox = (pod.x + pod.w - 3) * P - 24
        roundRect(g, ox, plateY, 24, 18, 4)
        g.fillStyle = '#7c3aed'
        g.fill()
        g.fillStyle = '#ffffff'
        g.textAlign = 'center'
        g.fillText(overflow, ox + 12, plateY + 9.5)
      }
    }

    // Whiteboard figures and room labels
    const wb = this.whiteboardRect()
    g.font = '600 8.5px ui-monospace, "Cascadia Mono", Consolas, monospace'
    g.textAlign = 'left'
    g.fillStyle = '#0f172a'
    const lines = [`● đang làm ${c.working}`, `● cần bạn ${c.attention}`, `● rảnh ${c.idle}`]
    lines.forEach((line, i) => {
      g.fillStyle = ['#15803d', '#b45309', '#475569'][i]
      g.fillText(line, (wb.x + 3) * P, (wb.y + 4 + i * 5) * P)
    })
    g.font = '600 8.5px ui-sans-serif, system-ui, "Segoe UI", sans-serif'
    g.fillStyle = pal.labelText
    g.globalAlpha = 0.8
    g.textAlign = 'left'
    g.fillText('Phòng họp', (L.meeting.x + 3) * P, (L.meeting.y + L.meeting.h - 4) * P)
    g.textAlign = 'left'
    g.fillText('Sảnh · cà phê', (L.lounge.x + 48) * P, (L.lounge.y + 6) * P)
    g.textAlign = 'center'
    g.fillText('Lối vào', (L.door.x + L.door.w / 2) * P, (L.door.y - 4) * P)
    if (c.finishedHidden > 0) {
      g.textAlign = 'left'
      g.fillText(`${c.finishedHidden} worker đã xong đã về`, (L.lounge.x + 2) * P, (L.H - 4) * P)
    }
    g.globalAlpha = 1
  }

  whiteboardRect() {
    const m = this.layout.meeting
    return { x: m.x + 4, y: m.y + 4, w: Math.min(56, m.w - 8), h: 18 }
  }

  paintWall(g, r, pal, hour) {
    const L = this.layout
    r(0, 0, L.W, L.wallH, pal.wallMid)
    r(0, 0, L.W, 3, pal.wallTop)
    r(0, L.wallH - 4, L.W, 2, pal.wallTrim)
    r(0, L.wallH - 2, L.W, 2, pal.baseboard)
    const sky = skyFor(hour)
    const count = Math.max(1, Math.floor((L.W - 40) / 44))
    const span = (L.W - 40) / count
    for (let i = 0; i < count; i += 1) {
      const wx = Math.round(10 + i * span + span / 2 - 16)
      const wy = 6
      r(wx - 2, wy - 2, 36, 22, pal.windowFrame)
      r(wx, wy, 32, 9, sky.top)
      r(wx, wy + 9, 32, 9, sky.bottom)
      if (sky.stars) {
        const h = hashString(`star${i}`)
        for (let s = 0; s < 4; s += 1) r(wx + ((h >>> (s * 5)) % 30) + 1, wy + ((h >>> (s * 3)) % 14) + 1, 1, 1, '#e2e8f0')
      }
      if (i === 0) {
        r(wx + 22, wy + 3, 5, 5, sky.sun)
      }
      // City skyline
      const h2 = hashString(`city${i}`)
      for (let b = 0; b < 5; b += 1) {
        const bh = 3 + ((h2 >>> (b * 4)) % 7)
        r(wx + b * 6 + 1, wy + 18 - bh, 5, bh, sky.stars ? '#1e2338' : 'rgba(51, 65, 85, 0.55)')
        if (sky.stars && bh > 5) r(wx + b * 6 + 3, wy + 18 - bh + 2, 1, 1, '#fde68a')
      }
      r(wx + 15, wy, 2, 18, pal.windowFrame)
      r(wx - 3, wy + 18, 38, 2, pal.wallTrim)
    }
    // Clock (hands are drawn live) and plants at the wall ends
    r(L.W - 22, 6, 14, 14, pal.windowFrame)
    r(L.W - 21, 7, 12, 12, '#f8fafc')
    this.paintPlant(r, pal, 3, L.wallH + 2, 0)
    this.paintPlant(r, pal, L.W - 11, L.wallH + 2, 1)
  }

  paintPlant(r, pal, x, y, variant) {
    r(x + 1, y + 8, 7, 6, pal.plantPot)
    r(x + 1, y + 12, 7, 2, pal.plantPotShade)
    r(x + 3, y, 3, 9, pal.leafDark)
    r(x, y + 3, 4, 4, pal.leafMid)
    r(x + 5, y + 2, 4, 4, variant ? pal.leafHi : pal.leafMid)
    r(x + 3, y - 2, 3, 3, pal.leafHi)
  }

  paintPod(g, r, pal, pod) {
    const tint = CARPETS[this.theme][hashString(pod.team.id) % CARPETS[this.theme].length]
    r(pod.x, pod.y, pod.w, pod.h, tint)
    r(pod.x, pod.y, pod.w, 1, 'rgba(255,255,255,0.08)')
    r(pod.x, pod.y + pod.h - 1, pod.w, 1, 'rgba(0,0,0,0.18)')
    for (const desk of pod.desks) {
      const cx = desk.seatX
      const top = desk.y
      // Desk with keyboard and an off monitor; live screens are drawn per frame.
      r(cx - 15, top + 10, 30, 5, pal.deskTop)
      r(cx - 15, top + 10, 30, 1, pal.deskTopHi)
      r(cx - 15, top + 15, 30, 3, pal.deskFront)
      r(cx - 14, top + 18, 2, 3, pal.deskLeg)
      r(cx + 12, top + 18, 2, 3, pal.deskLeg)
      r(cx - 7, top + 1, 14, 10, pal.monitorCase)
      r(cx - 6, top + 2, 12, 7, pal.screenOff)
      r(cx - 1, top + 11, 2, 1, pal.monitorCase)
      r(cx - 5, top + 12, 10, 2, pal.keyboard)
      if (desk.slot === 0 && pod.team.kind === 'bot') {
        // The bot's own desk gets a mug and a little flag.
        r(cx + 9, top + 9, 3, 3, '#f8fafc')
        r(cx - 13, top + 5, 1, 6, '#94a3b8')
        r(cx - 12, top + 5, 4, 3, '#38bdf8')
      } else {
        r(cx + 9, top + 10, 4, 2, '#e2e8f0')
      }
      // Chair seat under the character
      r(cx - 5, top + 24, 10, 3, pal.chair)
      r(cx - 5, top + 24, 10, 1, pal.chairHi)
      r(cx - 1, top + 27, 2, 2, pal.deskLeg)
    }
  }

  paintMeeting(g, r, pal) {
    const L = this.layout
    const m = L.meeting
    r(m.x, m.y, m.w, m.h, pal.meetFloor)
    // Glass walls, with a gap above each side seat as the way in.
    g.fillStyle = pal.glass
    g.fillRect(m.x, m.y, m.w, m.h)
    const gaps = L.meetSeats.map((s) => s.x)
    for (let x = m.x; x < m.x + m.w; x += 1) {
      if (gaps.some((gx) => Math.abs(gx - x) <= 4)) continue
      r(x, m.y - 1, 1, 2, pal.glassEdge)
    }
    r(m.x - 1, m.y, 1, m.h, pal.glassEdge)
    r(m.x + m.w, m.y, 1, m.h, pal.glassEdge)
    r(m.x, m.y + m.h, m.w + 1, 1, pal.glassEdge)
    // Whiteboard
    const wb = this.whiteboardRect()
    r(wb.x - 1, wb.y - 1, wb.w + 2, wb.h + 2, pal.whiteboardFrame)
    r(wb.x, wb.y, wb.w, wb.h, pal.whiteboardBg)
    // Table and chairs
    const { cx, cy } = L.table
    r(cx - 11, cy - 6, 22, 18, pal.tableEdge)
    r(cx - 10, cy - 6, 20, 16, pal.tableTop)
    r(cx - 4, cy - 2, 3, 2, '#f8fafc')
    r(cx + 2, cy + 4, 4, 2, '#e2e8f0')
    for (const seat of L.meetSeats) {
      r(seat.x - 4, seat.y - 2, 8, 3, pal.chair)
      r(seat.x - 4, seat.y - 2, 8, 1, pal.chairHi)
    }
    this.paintPlant(r, pal, m.x + m.w - 12, m.y + 4, 1)
  }

  paintLounge(g, r, pal) {
    const L = this.layout
    const lo = L.lounge
    for (let y = lo.y; y < lo.y + lo.h; y += 4) {
      r(lo.x, y, lo.w, 4, ((y - lo.y) / 4) % 2 === 0 ? pal.loungeFloorA : pal.loungeFloorB)
    }
    // Rug in the middle
    const rugW = Math.min(44, lo.w - 20)
    const rugX = lo.x + Math.floor((lo.w - rugW) / 2)
    r(rugX, lo.y + 26, rugW, 18, pal.rugOuter)
    r(rugX + 2, lo.y + 28, rugW - 4, 14, pal.rugInner)
    // Coffee bar
    const cb = L.counter
    r(cb.x, cb.y + 8, 40, 6, pal.counterTop)
    r(cb.x, cb.y + 14, 40, 8, pal.counterFront)
    r(cb.x + 3, cb.y, 9, 9, pal.espressoBody)
    r(cb.x + 4, cb.y + 2, 7, 3, pal.espressoDark)
    r(cb.x + 6, cb.y + 6, 3, 2, '#f8fafc')
    r(cb.x + 16, cb.y + 5, 3, 3, '#f8fafc')
    r(cb.x + 21, cb.y + 5, 3, 3, '#fbbf24')
    r(cb.x + 27, cb.y + 2, 9, 6, '#78350f')
    r(cb.x + 28, cb.y + 3, 7, 2, '#a16207')
    // Sofa
    const so = L.sofa
    r(so.x, so.y, 42, 5, pal.sofaBase)
    r(so.x, so.y + 5, 42, 6, pal.sofaCushion)
    r(so.x + 1, so.y + 5, 40, 1, pal.sofaHi)
    r(so.x - 2, so.y + 2, 3, 9, pal.sofaBase)
    r(so.x + 41, so.y + 2, 3, 9, pal.sofaBase)
    this.paintPlant(r, pal, lo.x + lo.w - 11, lo.y + 2, 0)
    // Entrance door and mat
    const d = L.door
    r(d.x - 2, d.y - 1, d.w + 4, 2, pal.wallTrim)
    r(d.x, d.y, d.w, d.h, pal.door)
    r(d.x + 1, d.y + 1, d.w / 2 - 2, d.h - 1, pal.doorHi)
    r(d.x + d.w / 2 + 1, d.y + 1, d.w / 2 - 2, d.h - 1, pal.doorHi)
    r(d.x + 2, d.y - 5, d.w - 4, 3, pal.mat)
  }

  // ---------- Per-frame drawing ----------

  render() {
    this.ensureStatic()
    const c = this.ctx
    const L = this.layout
    const pal = PALETTES[this.theme]
    const S = PIXEL_SCALE * this.dpr
    c.setTransform(1, 0, 0, 1, 0, 0)
    c.drawImage(this.staticLayer, 0, 0)
    c.setTransform(S, 0, 0, S, 0, 0)
    c.imageSmoothingEnabled = false
    const t = this.time
    const r = (x, y, w, h, color) => {
      c.fillStyle = color
      c.fillRect(x, y, w, h)
    }

    // Clock hands
    const now = new Date()
    const ccx = L.W - 15
    const ccy = 13
    const hourA = ((now.getHours() % 12) + now.getMinutes() / 60) * (Math.PI / 6)
    const minA = now.getMinutes() * (Math.PI / 30)
    r(ccx + Math.round(Math.sin(hourA) * 2), ccy - Math.round(Math.cos(hourA) * 2), 1, 1, '#0f172a')
    r(ccx + Math.round(Math.sin(minA) * 4), ccy - Math.round(Math.cos(minA) * 4), 1, 1, '#334155')
    r(ccx, ccy, 1, 1, '#ef4444')

    // Live monitors for seated occupants
    for (const actor of this.actors.values()) {
      if (actor.leaving || actor.destKey !== 'desk' || actor.waypoints.length > 0) continue
      const spot = deskSpot(L, actor.occ.teamId, actor.occ.slot)
      if (!spot) continue
      const top = spot.desk.y
      const cx = spot.desk.seatX
      const act = actor.occ.activity
      if (act === 'working') {
        r(cx - 6, top + 2, 12, 7, '#0b2a3d')
        const scroll = Math.floor(t * 4 + actor.animSeed * 3)
        for (let i = 0; i < 3; i += 1) {
          const len = 3 + ((scroll + i * 5) % 7)
          r(cx - 5, top + 3 + i * 2, len, 1, i === 1 ? '#34d399' : '#38bdf8')
        }
      } else if (act === 'attention') {
        const on = Math.floor(t * 3) % 2 === 0
        r(cx - 6, top + 2, 12, 7, on ? '#78350f' : '#3b2205')
        r(cx - 1, top + 3, 2, 3, '#fbbf24')
        r(cx - 1, top + 7, 2, 1, '#fbbf24')
      } else {
        r(cx - 6, top + 2, 12, 7, '#111827')
        const px = cx - 5 + (Math.floor(t * 1.5 + actor.animSeed) % 10)
        r(px, top + 5, 1, 1, '#475569')
      }
    }

    // Espresso steam
    const cb = L.counter
    const st = t % 1.6
    c.globalAlpha = Math.max(0, 0.6 - st * 0.35)
    r(cb.x + 7, cb.y - 2 - st * 4, 1, 1, '#e2e8f0')
    r(cb.x + 9, cb.y - 4 - st * 3, 1, 1, '#e2e8f0')
    c.globalAlpha = 1

    // Characters, back to front
    const actors = [...this.actors.values()].sort((a, b) => a.y - b.y)
    for (const a of actors) {
      const walking = a.waypoints.length > 0
      const occ = a.occ
      let posture = 'standing'
      let facing = a.facing
      if (!walking) {
        if (a.destKey === 'desk') {
          if (occ.activity === 'working') {
            posture = 'typing'
            facing = 'up'
          } else if (occ.activity === 'attention') {
            posture = 'waving'
            facing = 'down'
          } else {
            posture = 'sitting'
            facing = 'up'
          }
        } else {
          posture = a.destKey.startsWith('lounge') ? 'coffee' : 'sitting'
          facing = a.at.facing ?? 'down'
        }
      }
      c.globalAlpha = this.matches(occ) ? 1 : 0.22
      drawCharacterSprite(
        c,
        a.x,
        a.y,
        a.appearance,
        {
          walking,
          walkPhase: a.walkPhase,
          posture,
          facing,
          activity: occ.activity,
          rawState: occ.rawState,
          isHovered: this.hoveredId === occ.id,
          isFocused: occ.isFocused,
          animSeed: a.animSeed,
          theme: this.theme
        },
        t
      )
    }
    c.globalAlpha = 1

    // Game-style nameplates under every character: status icon, name (bots in gold) and a status bar.
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0)
    c.textBaseline = 'middle'
    c.textAlign = 'left'
    const P = PIXEL_SCALE
    for (const a of actors) {
      c.globalAlpha = this.matches(a.occ) ? 1 : 0.3
      drawNameplate(c, a, plateStatus(a), pal, P, this.plateMaxWidth(a), t)
    }
    c.globalAlpha = 1
  }
}
