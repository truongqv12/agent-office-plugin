// Token use that Antigravity records itself. Orca reports `totalTokens = 0` for Antigravity sessions,
// but Antigravity keeps one conversation database per session at
// `<Orca userData>/agy-sessions/<hash>/conversations/<sessionId>.db`. Its `gen_metadata` table has one
// protobuf row per model call; field 1.4 of that row is the call's usage:
//   2 = input tokens not served from cache, 3 = output tokens (thinking + response, fields 9 + 10),
//   5 = input tokens read from cache.
// A call's total is 2 + 3 + 5, the same way Orca counts Claude sessions (cache reads included).
// The databases are opened read-only and never written.
import { readdir } from 'node:fs/promises'
import { join } from 'node:path'

export type GenerationUsage = { input: number; output: number; cacheRead: number }

/** Session id -> recorded tokens, or null when the databases cannot be read at all. */
export type AntigravityTokenReader = (sessionIds: string[]) => Promise<Map<string, number> | null>

type Field = { field: number; value: number | Uint8Array }

/** Top-level fields of one protobuf message, or null when the bytes are not a well-formed message. */
function protoFields(buf: Uint8Array): Field[] | null {
  const out: Field[] = []
  let i = 0
  const varint = (): number | null => {
    let result = 0
    let scale = 1
    for (let n = 0; n < 10; n += 1) {
      if (i >= buf.length) return null
      const byte = buf[i]
      i += 1
      result += (byte & 0x7f) * scale
      if (byte < 0x80) return result
      scale *= 128
    }
    return null
  }
  while (i < buf.length) {
    const key = varint()
    if (key === null) return null
    const field = Math.floor(key / 8)
    const wire = key % 8
    if (field === 0) return null
    if (wire === 0) {
      const v = varint()
      if (v === null) return null
      out.push({ field, value: v })
    } else if (wire === 1 || wire === 5) {
      i += wire === 1 ? 8 : 4
      if (i > buf.length) return null
    } else if (wire === 2) {
      const len = varint()
      if (len === null || i + len > buf.length) return null
      out.push({ field, value: buf.subarray(i, i + len) })
      i += len
    } else {
      return null
    }
  }
  return out
}

function child(fields: Field[] | null, field: number): Uint8Array | null {
  const hit = fields?.find((f) => f.field === field && typeof f.value !== 'number')
  return hit ? (hit.value as Uint8Array) : null
}

/** Usage of one model call from a `gen_metadata.data` blob, or null when the row has none. */
export function decodeGenerationUsage(data: Uint8Array): GenerationUsage | null {
  const meta = child(protoFields(data), 1)
  const usageBytes = meta ? child(protoFields(meta), 4) : null
  const usage = usageBytes ? protoFields(usageBytes) : null
  if (!usage) return null
  const num = (field: number): number => {
    const hit = usage.find((f) => f.field === field && typeof f.value === 'number')
    return hit ? (hit.value as number) : 0
  }
  return { input: num(2), output: num(3), cacheRead: num(5) }
}

export function generationTotal(u: GenerationUsage): number {
  return u.input + u.output + u.cacheRead
}

type SqliteModule = typeof import('node:sqlite')

let sqliteModule: Promise<SqliteModule | null> | null = null

/** `node:sqlite` ships with the Node in Orca's worker (22.5+); older runtimes get no Antigravity data. */
function loadSqlite(): Promise<SqliteModule | null> {
  sqliteModule ??= import('node:sqlite').then(
    (m) => m,
    () => null
  )
  return sqliteModule
}

/** `<sessionId>` -> database path for every Antigravity conversation under Orca's userData. */
async function conversationIndex(userDataPath: string): Promise<Map<string, string> | null> {
  const root = join(userDataPath, 'agy-sessions')
  let hashes: string[]
  try {
    hashes = await readdir(root)
  } catch {
    return null
  }
  const index = new Map<string, string>()
  for (const hash of hashes) {
    const dir = join(root, hash, 'conversations')
    let names: string[]
    try {
      names = await readdir(dir)
    } catch {
      continue
    }
    for (const name of names) {
      if (name.endsWith('.db')) index.set(name.slice(0, -3), join(dir, name))
    }
  }
  return index
}

function sumDatabase(sqlite: SqliteModule, path: string): number {
  const db = new sqlite.DatabaseSync(path, { readOnly: true })
  try {
    let total = 0
    for (const row of db.prepare('SELECT data FROM gen_metadata').all()) {
      const data = row.data
      if (!(data instanceof Uint8Array)) continue
      const usage = decodeGenerationUsage(data)
      if (usage) total += generationTotal(usage)
    }
    return total
  } finally {
    db.close()
  }
}

/** Reads Antigravity's own usage records under Orca's userData folder. */
export function createAntigravityTokenReader(userDataPath: string | undefined, log?: (msg: string) => void): AntigravityTokenReader {
  return async (sessionIds) => {
    if (!userDataPath) return null
    const sqlite = await loadSqlite()
    if (!sqlite) return null
    const index = await conversationIndex(userDataPath)
    if (!index) return null
    const tokens = new Map<string, number>()
    for (const id of new Set(sessionIds)) {
      const path = index.get(id)
      if (!path) continue
      try {
        const total = sumDatabase(sqlite, path)
        if (total > 0) tokens.set(id, total)
      } catch (err) {
        log?.(`Antigravity usage unreadable for ${id}: ${String(err)}`)
      }
    }
    return tokens
  }
}
