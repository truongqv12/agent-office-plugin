// Office floor plan in virtual pixels (one virtual pixel = PIXEL_SCALE CSS pixels). Depends only on
// the panel width and the team list, never on who is working, so filters and focus changes never
// move anyone: a team pod keeps its place by seat order and each desk is fixed by slot.

export const PIXEL_SCALE = 2
export const DESKS_PER_POD = 4

const PAD = 6
const WALL_H = 34
const POD_MIN_W = 104
const POD_H = 80
const POD_GAP_X = 8
const POD_GAP_Y = 12
const SIGN_H = 13
const DESK_ROW_H = 32
const BOTTOM_H = 74
const FLOOR_BOTTOM = 8

export function computeOfficeLayout(cssWidth, teams) {
  const W = Math.max(150, Math.floor(cssWidth / PIXEL_SCALE))
  const cols = Math.max(1, Math.floor((W - 2 * PAD + POD_GAP_X) / (POD_MIN_W + POD_GAP_X)))
  const podW = Math.floor((W - 2 * PAD - (cols - 1) * POD_GAP_X) / cols)
  const ordered = [...teams].sort((a, b) => a.seat - b.seat || a.id.localeCompare(b.id))
  const rows = Math.max(1, Math.ceil(ordered.length / cols))
  const podsTop = WALL_H + 8

  const pods = new Map()
  ordered.forEach((team, index) => {
    const col = index % cols
    const row = Math.floor(index / cols)
    const x = PAD + col * (podW + POD_GAP_X)
    const y = podsTop + row * (POD_H + POD_GAP_Y)
    const cellW = Math.floor((podW - 8) / 2)
    const desks = []
    for (let slot = 0; slot < DESKS_PER_POD; slot += 1) {
      const dc = slot % 2
      const dr = Math.floor(slot / 2)
      const cx = x + 4 + dc * cellW
      const cy = y + SIGN_H + 2 + dr * DESK_ROW_H
      desks.push({
        slot,
        x: cx,
        y: cy,
        w: cellW,
        h: DESK_ROW_H,
        // Where the seated character's feet are.
        seatX: cx + Math.floor(cellW / 2),
        seatY: cy + 27
      })
    }
    pods.set(team.id, {
      team,
      row,
      x,
      y,
      w: podW,
      h: POD_H,
      laneX: x + Math.floor(podW / 2),
      desks
    })
  })

  const bottomY = podsTop + rows * (POD_H + POD_GAP_Y)
  const H = bottomY + BOTTOM_H + FLOOR_BOTTOM
  const meetW = Math.max(66, Math.floor((W - 2 * PAD) * 0.44))
  const meeting = { x: PAD, y: bottomY + 4, w: meetW, h: BOTTOM_H - 6 }
  const lounge = { x: PAD + meetW + 6, y: bottomY + 4, w: W - 2 * PAD - meetW - 6, h: BOTTOM_H - 6 }
  const door = { x: lounge.x + Math.floor(lounge.w / 2) - 9, y: H - FLOOR_BOTTOM - 2, w: 18, h: FLOOR_BOTTOM + 2 }

  // Aisles: one horizontal lane under each pod row (the last one is the corridor above the
  // meeting room and lounge), joined by vertical aisles between pod columns and at both walls.
  const laneYs = []
  for (let r = 0; r < rows; r += 1) laneYs.push(podsTop + r * (POD_H + POD_GAP_Y) + POD_H + Math.floor(POD_GAP_Y / 2))
  const aisleXs = [Math.floor(PAD / 2), W - Math.ceil(PAD / 2)]
  for (let c = 1; c < cols; c += 1) aisleXs.push(PAD + c * (podW + POD_GAP_X) - Math.floor(POD_GAP_X / 2))

  const meetSeats = []
  const tableCx = meeting.x + Math.floor(meeting.w / 2)
  const tableCy = meeting.y + 40
  for (const [dx, dy, facing] of [
    [-18, -2, 'right'],
    [18, -2, 'left'],
    [-18, 14, 'right'],
    [18, 14, 'left']
  ]) {
    // Each side seat is reached through its own gap in the glass wall above it.
    meetSeats.push({ x: tableCx + dx, y: tableCy + dy, facing, lane: laneYs[rows - 1], laneX: tableCx + dx })
  }

  // Lounge spots are reached along the walkway between the meeting room and the lounge.
  const walkX = lounge.x - 3
  const loungeSpots = []
  const counterX = lounge.x + 4
  for (let i = 0; i < 3; i += 1) {
    loungeSpots.push({ x: counterX + 8 + i * 12, y: lounge.y + 33, facing: 'up', lane: laneYs[rows - 1], laneX: walkX })
  }
  const sofaX = lounge.x + lounge.w - 44
  for (let i = 0; i < 3; i += 1) {
    loungeSpots.push({ x: sofaX + 8 + i * 13, y: lounge.y + 50, facing: 'down', lane: laneYs[rows - 1], laneX: walkX })
  }

  return {
    W,
    H,
    cols,
    rows,
    wallH: WALL_H,
    pods,
    bottomY,
    meeting,
    lounge,
    door,
    table: { cx: tableCx, cy: tableCy },
    laneYs,
    aisleXs,
    meetSeats,
    loungeSpots,
    sofa: { x: sofaX, y: lounge.y + 40 },
    counter: { x: counterX, y: lounge.y + 6 },
    entrance: { x: door.x + Math.floor(door.w / 2), y: H - 3, lane: laneYs[rows - 1] }
  }
}

/** Where a character stands or sits: point, lane it joins, and the x it walks along to get there. */
export function deskSpot(layout, teamId, slot) {
  const pod = layout.pods.get(teamId)
  if (!pod) return null
  const desk = pod.desks[Math.min(slot, pod.desks.length - 1)]
  return {
    x: desk.seatX,
    y: desk.seatY,
    lane: layout.laneYs[pod.row],
    laneX: pod.laneX,
    desk,
    pod
  }
}

/** Waypoints between two spots along the aisles, so nobody walks through desks or walls. */
export function routeBetween(layout, from, to) {
  const pts = []
  const fromLaneX = from.laneX ?? from.x
  const toLaneX = to.laneX ?? to.x
  if (fromLaneX !== from.x) pts.push({ x: fromLaneX, y: from.y })
  pts.push({ x: fromLaneX, y: from.lane })
  if (from.lane !== to.lane) {
    let aisle = layout.aisleXs[0]
    for (const a of layout.aisleXs) if (Math.abs(a - fromLaneX) < Math.abs(aisle - fromLaneX)) aisle = a
    pts.push({ x: aisle, y: from.lane })
    pts.push({ x: aisle, y: to.lane })
  }
  pts.push({ x: toLaneX, y: to.lane })
  if (toLaneX !== to.x) pts.push({ x: toLaneX, y: to.y })
  pts.push({ x: to.x, y: to.y })
  return pts
}
