// Pixel art palettes, deterministic character looks and the character sprite renderer.

const SKIN_TONES = [
  { base: '#f7d5b8', shade: '#dfa983' },
  { base: '#e8b992', shade: '#c98f63' },
  { base: '#cf9569', shade: '#a86f47' },
  { base: '#9e6844', shade: '#784a2d' },
  { base: '#6e4730', shade: '#4f311f' },
  { base: '#f2c7a8', shade: '#d49d79' }
]

const HAIR_COLORS = ['#232634', '#4a2e1f', '#7c4a26', '#b66a2e', '#d8b25a', '#8e98ad', '#47558e', '#9c3f58']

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

/** Carpet tints for team pods, picked by team id so a team keeps its colour. */
export const CARPETS = {
  dark: ['#24324a', '#2c2a45', '#21393a', '#3a2b34', '#2f3527', '#33302a'],
  light: ['#cfdcec', '#ddd3ea', '#cfe3dc', '#ecd6d6', '#dfe5cc', '#eadfcb']
}

export const PALETTES = {
  dark: {
    backdrop: '#13161f',
    wallTop: '#242938',
    wallMid: '#1e2331',
    wallTrim: '#343c52',
    baseboard: '#171b26',
    floorA: '#232735',
    floorB: '#262b3a',
    floorLine: '#1d212e',
    loungeFloorA: '#2a2633',
    loungeFloorB: '#2e2a38',
    meetFloor: '#1f2a33',
    glass: 'rgba(125, 211, 252, 0.16)',
    glassEdge: 'rgba(148, 197, 233, 0.5)',
    deskTop: '#6b4c36',
    deskTopHi: '#7e5c43',
    deskFront: '#4a3323',
    deskLeg: '#2b1d14',
    monitorCase: '#151923',
    screenOff: '#1c2231',
    keyboard: '#31384a',
    chair: '#374057',
    chairHi: '#4a5674',
    rugOuter: '#5b2e48',
    rugInner: '#783d5e',
    sofaBase: '#2d5163',
    sofaCushion: '#3a687f',
    sofaHi: '#4d829c',
    counterTop: '#52463d',
    counterFront: '#38302a',
    espressoBody: '#8a95a8',
    espressoDark: '#4d5668',
    tableTop: '#5c6b7c',
    tableEdge: '#3f4a57',
    plantPot: '#a85a3a',
    plantPotShade: '#7d4027',
    leafDark: '#1c6b43',
    leafMid: '#279158',
    leafHi: '#45b876',
    windowFrame: '#3e475e',
    whiteboardBg: '#dbe4f0',
    whiteboardFrame: '#475569',
    door: '#5a4030',
    doorHi: '#7a5840',
    mat: '#3b3f4f',
    signBg: 'rgba(15, 18, 26, 0.86)',
    signBorder: 'rgba(255, 255, 255, 0.16)',
    signText: '#e6ecf8',
    labelText: '#cbd5e1',
    pillBg: 'rgba(17, 22, 34, 0.9)',
    pillBorder: 'rgba(148, 163, 184, 0.32)',
    pillText: '#e2e8f0',
    plateBotText: '#fcd34d',
    plateBotBorder: 'rgba(252, 211, 77, 0.6)',
    plateTrack: 'rgba(148, 163, 184, 0.22)',
    hoverRing: '#f8fafc',
    zzz: '148, 163, 184'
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
    loungeFloorA: '#e6d6c2',
    loungeFloorB: '#e0cfb8',
    meetFloor: '#d7e2e6',
    glass: 'rgba(56, 189, 248, 0.12)',
    glassEdge: 'rgba(14, 116, 144, 0.45)',
    deskTop: '#b98856',
    deskTopHi: '#cc9b68',
    deskFront: '#8f643a',
    deskLeg: '#674627',
    monitorCase: '#27303f',
    screenOff: '#334155',
    keyboard: '#475569',
    chair: '#4b5b73',
    chairHi: '#64748b',
    rugOuter: '#c26d53',
    rugInner: '#d8876d',
    sofaBase: '#457b7d',
    sofaCushion: '#579698',
    sofaHi: '#74b2b4',
    counterTop: '#9c7856',
    counterFront: '#7a5c40',
    espressoBody: '#cbd5e1',
    espressoDark: '#64748b',
    tableTop: '#a3b3c2',
    tableEdge: '#7b8a99',
    plantPot: '#c46c47',
    plantPotShade: '#9a4f30',
    leafDark: '#1f7a4c',
    leafMid: '#2da365',
    leafHi: '#56c788',
    windowFrame: '#b5a48a',
    whiteboardBg: '#f8fafc',
    whiteboardFrame: '#94a3b8',
    door: '#8f643a',
    doorHi: '#b98856',
    mat: '#b9a88c',
    signBg: 'rgba(255, 253, 248, 0.94)',
    signBorder: 'rgba(31, 36, 48, 0.2)',
    signText: '#1e2430',
    labelText: '#334155',
    pillBg: 'rgba(255, 255, 255, 0.95)',
    pillBorder: 'rgba(31, 36, 48, 0.2)',
    pillText: '#1e2430',
    plateBotText: '#92400e',
    plateBotBorder: 'rgba(180, 83, 9, 0.55)',
    plateTrack: 'rgba(31, 36, 48, 0.12)',
    hoverRing: '#1e2430',
    zzz: '71, 85, 105'
  }
}

/** Window sky by local hour: night, dawn, day, dusk. */
export function skyFor(hour) {
  if (hour >= 6 && hour < 8) return { top: '#f6b17a', bottom: '#fde68a', stars: false, sun: '#fff7d6' }
  if (hour >= 8 && hour < 17) return { top: '#60a5fa', bottom: '#bae6fd', stars: false, sun: '#fef9c3' }
  if (hour >= 17 && hour < 19) return { top: '#c2410c', bottom: '#fb923c', stars: false, sun: '#fde68a' }
  return { top: '#0b1330', bottom: '#1e293b', stars: true, sun: '#e2e8f0' }
}

export function hashString(str) {
  let h = 2166136261 >>> 0
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i)
    h = Math.imul(h, 16777619) >>> 0
  }
  return h
}

/** A stable look per identity: the same bot or worker always looks the same. */
export function appearanceFor(occupant) {
  const h = hashString(occupant.id || occupant.name)
  return {
    skin: SKIN_TONES[h % SKIN_TONES.length],
    hairColor: HAIR_COLORS[(h >>> 4) % HAIR_COLORS.length],
    hairStyle: (h >>> 8) % 6,
    shirt: SHIRT_COLORS[(h >>> 12) % SHIRT_COLORS.length],
    pants: PANTS_COLORS[(h >>> 16) % PANTS_COLORS.length],
    accessory: occupant.kind === 'bot' ? 'bot' : ['none', 'headphones', 'glasses', 'cap', 'beanie'][(h >>> 20) % 5],
    visorColor: BOT_VISOR_COLORS[(h >>> 24) % BOT_VISOR_COLORS.length]
  }
}

/**
 * Draws one character with its feet at (cx, cy) in virtual pixels.
 * opts: walking, walkPhase, posture ('sitting' | 'typing' | 'waving' | 'coffee' | 'standing'),
 * facing ('up' | 'down' | 'left' | 'right'), activity, rawState, isHovered, isFocused, animSeed, theme.
 */
export function drawCharacterSprite(c, cx, cy, appearance, opts, time) {
  const { skin, hairColor, hairStyle, shirt, pants, accessory, visorColor } = appearance
  const { walking, walkPhase, posture, facing, activity, rawState, isHovered, isFocused, animSeed, theme } = opts
  const pal = PALETTES[theme] || PALETTES.dark
  const rect = (x, y, w, h, color) => {
    c.fillStyle = color
    c.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h))
  }

  const walkBob = walking ? Math.abs(Math.sin(walkPhase * 2)) * 1.2 : 0
  const idleBob = !walking && posture !== 'typing' ? Math.sin(time * 2.1 + animSeed) * 0.45 : 0
  const ox = Math.round(cx - 7)
  const oy = Math.round(cy - 17 - walkBob + idleBob)

  rect(cx - 5, cy - 1, 10, 3, 'rgba(0, 0, 0, 0.26)')

  if (activity === 'attention') {
    const pulse = (Math.sin(time * 5.2 + animSeed) + 1) * 0.5
    c.strokeStyle = `rgba(245, 158, 11, ${(0.4 + pulse * 0.55).toFixed(2)})`
    c.lineWidth = 1
    c.beginPath()
    c.ellipse(cx, cy + 1, 8 + pulse * 2.5, 3.5 + pulse, 0, 0, Math.PI * 2)
    c.stroke()
  } else if (isFocused) {
    c.strokeStyle = 'rgba(56, 189, 248, 0.75)'
    c.lineWidth = 1
    c.beginPath()
    c.ellipse(cx, cy + 1, 8, 3.2, 0, 0, Math.PI * 2)
    c.stroke()
  }

  if (isHovered) {
    c.strokeStyle = pal.hoverRing
    c.lineWidth = 1
    c.strokeRect(ox - 1.5, oy - 2.5, 17, 21)
  }

  // Legs
  if (posture === 'sitting' || posture === 'typing') {
    rect(ox + 4, oy + 14, 3, 3, pants)
    rect(ox + 7, oy + 14, 3, 3, pants)
  } else {
    const swing = walking ? Math.round(Math.sin(walkPhase * 2) * 1.5) : 0
    rect(ox + 4, oy + 13 + Math.max(0, swing), 3, 4, pants)
    rect(ox + 7, oy + 13 + Math.max(0, -swing), 3, 4, pants)
    rect(ox + 4, oy + 16 + Math.max(0, swing), 3, 1, '#111827')
    rect(ox + 7, oy + 16 + Math.max(0, -swing), 3, 1, '#111827')
  }

  // Torso
  rect(ox + 3, oy + 8, 8, 6, shirt.main)
  rect(ox + 3, oy + 8, 8, 1, shirt.hi)
  rect(ox + 9, oy + 9, 2, 5, shirt.shade)
  if (facing !== 'up') rect(ox + 6, oy + 8, 2, 1, skin.shade)

  // Arms and props
  if (posture === 'typing' && !walking) {
    const left = Math.floor(time * 9 + animSeed * 10) % 2 === 0 ? -1 : 0
    const right = left === 0 ? -1 : 0
    rect(ox + 1, oy + 7 + left, 2, 4, shirt.shade)
    rect(ox + 1, oy + 6 + left, 2, 2, skin.base)
    rect(ox + 11, oy + 7 + right, 2, 4, shirt.shade)
    rect(ox + 11, oy + 6 + right, 2, 2, skin.base)
  } else if (posture === 'waving' && !walking) {
    const wave = Math.sin(time * 8 + animSeed) > 0 ? 1 : 0
    rect(ox + 1, oy + 4 - wave, 2, 5, shirt.main)
    rect(ox + 1, oy + 3 - wave, 2, 2, skin.base)
    rect(ox + 11, oy + 5 + wave, 2, 5, shirt.shade)
    rect(ox + 11, oy + 4 + wave, 2, 2, skin.base)
  } else if (posture === 'coffee' && !walking) {
    const sipping = Math.sin(time * 1.1 + animSeed * 3) > 0.72
    rect(ox + 1, oy + 9, 2, 4, shirt.shade)
    rect(ox + 1, oy + 12, 2, 1, skin.base)
    const cupY = sipping ? oy + 7 : oy + 10
    rect(ox + 11, oy + 9, 2, 3, shirt.shade)
    rect(ox + 12, cupY, 3, 3, '#f8fafc')
    rect(ox + 13, cupY, 1, 1, '#78350f')
    const st = (time * 1.4 + animSeed) % 1
    rect(ox + 13, cupY - 2 - Math.floor(st * 4), 1, 1, `rgba(226, 232, 240, ${(0.7 - st * 0.65).toFixed(2)})`)
  } else {
    const swing = walking ? Math.round(Math.sin(walkPhase * 2) * 1.2) : 0
    rect(ox + 1, oy + 9 - swing, 2, 4, shirt.shade)
    rect(ox + 1, oy + 12 - swing, 2, 1, skin.base)
    rect(ox + 11, oy + 9 + swing, 2, 4, shirt.shade)
    rect(ox + 11, oy + 12 + swing, 2, 1, skin.base)
  }

  // Head
  rect(ox + 3, oy + 1, 8, 7, skin.base)
  rect(ox + 3, oy + 7, 8, 1, skin.shade)

  if (accessory === 'bot') {
    rect(ox + 3, oy, 8, 2, '#334155')
    rect(ox + 2, oy + 1, 10, 2, '#475569')
    const led = Math.sin(time * 4 + animSeed) > 0
    rect(ox + 6, oy - 3, 2, 3, '#64748b')
    rect(ox + 6, oy - 4, 2, 2, led ? visorColor : '#e2e8f0')
  } else {
    rect(ox + 3, oy, 8, 2, hairColor)
    if (hairStyle === 0) {
      rect(ox + 2, oy + 1, 2, 3, hairColor)
      rect(ox + 10, oy + 1, 2, 3, hairColor)
    } else if (hairStyle === 1) {
      rect(ox + 2, oy + 1, 2, 5, hairColor)
      rect(ox + 10, oy + 1, 2, 5, hairColor)
    } else if (hairStyle === 2) {
      rect(ox + 2, oy - 1, 10, 3, hairColor)
      rect(ox + 2, oy + 1, 1, 3, hairColor)
      rect(ox + 11, oy + 1, 1, 3, hairColor)
    } else if (hairStyle === 3) {
      rect(ox + 3, oy - 1, 2, 2, hairColor)
      rect(ox + 6, oy - 1, 2, 2, hairColor)
      rect(ox + 9, oy - 1, 2, 2, hairColor)
    } else if (hairStyle === 4) {
      rect(ox + 2, oy + 1, 10, 2, hairColor)
      rect(ox + 11, oy + 3, 2, 4, hairColor)
    } else {
      rect(ox + 2, oy + 1, 2, 2, hairColor)
      rect(ox + 10, oy + 1, 2, 2, hairColor)
    }
  }

  if (facing !== 'up') {
    const blink = Math.sin(time * 0.9 + animSeed * 7) > 0.97
    if (accessory === 'bot') {
      rect(ox + 4, oy + 3, 6, 3, '#0f172a')
      if (!blink) {
        rect(ox + 5, oy + 4, 1, 1, visorColor)
        rect(ox + 8, oy + 4, 1, 1, visorColor)
      }
    } else {
      if (!blink) {
        rect(ox + 5, oy + 4, 1, 2, '#111827')
        rect(ox + 8, oy + 4, 1, 2, '#111827')
      } else {
        rect(ox + 5, oy + 5, 1, 1, '#111827')
        rect(ox + 8, oy + 5, 1, 1, '#111827')
      }
      rect(ox + 6, oy + 6, 2, 1, skin.shade)
    }
    if (accessory === 'glasses') {
      rect(ox + 4, oy + 4, 3, 1, '#0f172a')
      rect(ox + 7, oy + 4, 3, 1, '#0f172a')
    } else if (accessory === 'headphones') {
      rect(ox + 2, oy + 2, 1, 4, '#38bdf8')
      rect(ox + 11, oy + 2, 1, 4, '#38bdf8')
      rect(ox + 3, oy - 1, 8, 1, '#38bdf8')
    } else if (accessory === 'cap') {
      rect(ox + 2, oy, 10, 2, shirt.shade)
      rect(ox + 3, oy - 1, 7, 1, shirt.main)
    } else if (accessory === 'beanie') {
      rect(ox + 3, oy - 1, 8, 2, shirt.hi)
      rect(ox + 6, oy - 2, 2, 1, shirt.hi)
    }
  } else {
    if (accessory === 'bot') rect(ox + 3, oy + 2, 8, 4, '#475569')
    else rect(ox + 3, oy + 2, 8, 4, hairColor)
    if (accessory === 'headphones') {
      rect(ox + 2, oy + 2, 1, 4, '#38bdf8')
      rect(ox + 11, oy + 2, 1, 4, '#38bdf8')
    }
  }

  // Status badges above the head
  if (activity === 'attention') {
    const bounce = Math.round(Math.abs(Math.sin(time * 5 + animSeed)) * 3)
    const bx = ox + 3
    const by = oy - 11 - bounce
    rect(bx, by, 8, 7, '#f59e0b')
    rect(bx + 1, by - 1, 6, 1, '#fef3c7')
    rect(bx + 1, by + 7, 6, 1, '#92400e')
    rect(bx + 3, by + 7, 2, 2, '#f59e0b')
    rect(bx + 3, by + 1, 2, 3, '#1f1300')
    rect(bx + 3, by + 5, 2, 1, '#1f1300')
  } else if (activity === 'idle' && !walking && posture !== 'coffee') {
    if (rawState === 'done') {
      const fy = Math.round(Math.sin(time * 2.4 + animSeed) * 1.2)
      const bx = ox + 3
      const by = oy - 10 + fy
      rect(bx, by, 8, 7, '#16a34a')
      rect(bx + 3, by + 7, 2, 1, '#16a34a')
      rect(bx + 1, by + 3, 1, 2, '#ffffff')
      rect(bx + 2, by + 4, 2, 1, '#ffffff')
      rect(bx + 4, by + 3, 1, 1, '#ffffff')
      rect(bx + 5, by + 2, 1, 1, '#ffffff')
      rect(bx + 6, by + 1, 1, 1, '#ffffff')
    } else {
      const z = (time * 0.65 + animSeed) % 1
      const zy = oy - 6 - Math.floor(z * 7)
      const zx = ox + 10 + Math.floor(Math.sin(z * 4) * 1.5)
      const zc = `rgba(${pal.zzz}, ${((1 - z) * 0.85).toFixed(2)})`
      rect(zx, zy, 3, 1, zc)
      rect(zx + 1, zy + 1, 1, 1, zc)
      rect(zx, zy + 2, 3, 1, zc)
    }
  }
}
