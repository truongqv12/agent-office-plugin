// Reads what the plugin host API does not expose (which bot started a worker, and each bot's work
// items) from the Orca CLI that ships with Orca. Read-only commands with --json; any failure means
// "unknown", never invented data.
import { execFile } from 'node:child_process'
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { normalizePath } from './office-roster'

/** Runs `orca <args> --json` and returns its `result`, or throws. */
export type CliRunner = (args: string[]) => Promise<unknown>

export type BotWorkItem = {
  id: string
  title: string
  agent: string | null
  state: string
  workspace: string | null
  startedAt: number | null
  pr: { number: number; url: string } | null
}

export type WorktreeLink = { path: string; name: string; bot: string | null; botHome: boolean }

const CLI_TIMEOUT_MS = 15_000

function locateCli(): string | null {
  const resources = (process as unknown as { resourcesPath?: string }).resourcesPath
  const exe = process.platform === 'win32' ? 'orca.exe' : 'orca'
  if (resources) {
    const bundled = join(resources, 'bin', exe)
    if (existsSync(bundled)) return bundled
  }
  return exe
}

/**
 * The worker runs inside Orca's Electron process with ELECTRON_RUN_AS_NODE set; the CLI launcher
 * would inherit it and start as plain Node, so those variables are dropped for the child only.
 */
function childEnv(): Record<string, string> {
  const env: Record<string, string> = {}
  for (const [k, v] of Object.entries(process.env)) {
    if (v === undefined) continue
    if (k.startsWith('ELECTRON_') || k === 'NODE_OPTIONS') continue
    env[k] = v
  }
  return env
}

export function createCliRunner(): CliRunner | null {
  const bin = locateCli()
  if (!bin) return null
  return (args) =>
    new Promise((resolve, reject) => {
      execFile(
        bin,
        [...args, '--json'],
        { timeout: CLI_TIMEOUT_MS, windowsHide: true, maxBuffer: 64 * 1024 * 1024, env: childEnv() },
        (err, stdout) => {
          if (err) {
            reject(err)
            return
          }
          try {
            const parsed = JSON.parse(stdout) as { ok?: boolean; result?: unknown; error?: { message?: string } }
            if (parsed.ok === false) {
              reject(new Error(parsed.error?.message ?? 'orca CLI error'))
              return
            }
            resolve(parsed.result)
          } catch (parseErr) {
            reject(parseErr)
          }
        }
      )
    })
}

function asString(v: unknown): string | null {
  return typeof v === 'string' && v.trim() ? v.trim() : null
}

/** `orca worktree ps`: each workspace's path and the bot that started it. */
export async function fetchWorktreeLinks(run: CliRunner): Promise<WorktreeLink[]> {
  const result = (await run(['worktree', 'ps'])) as { worktrees?: unknown[] } | null
  const rows = Array.isArray(result?.worktrees) ? result.worktrees : []
  const links: WorktreeLink[] = []
  for (const raw of rows) {
    const row = raw as Record<string, unknown>
    const path = asString(row.path)
    if (!path) continue
    links.push({
      path,
      name: asString(row.displayName) ?? '',
      bot: asString(row.bot),
      botHome: row.botHome === true
    })
  }
  return links
}

/** Normalized path -> bot name, for worker workspaces (bot homes left out). */
export function workerBotsByPath(links: WorktreeLink[]): Map<string, string> {
  const map = new Map<string, string>()
  for (const link of links) {
    if (link.bot && !link.botHome) map.set(normalizePath(link.path), link.bot)
  }
  return map
}

/** `orca bot work list --bot <name>`: the workers a bot started and how each ended. */
export async function fetchBotWork(run: CliRunner, botName: string): Promise<BotWorkItem[]> {
  const result = (await run(['bot', 'work', 'list', '--bot', botName])) as { items?: unknown[] } | null
  const rows = Array.isArray(result?.items) ? result.items : []
  return rows.map((raw) => {
    const row = raw as Record<string, unknown>
    const pr = row.pr as { number?: unknown; url?: unknown } | null | undefined
    return {
      id: asString(row.id) ?? '',
      title: asString(row.title) ?? '',
      agent: asString(row.agent),
      state: asString(row.state) ?? 'unknown',
      workspace: asString(row.workspace),
      startedAt: typeof row.startedAt === 'number' ? row.startedAt : null,
      pr:
        pr && typeof pr.number === 'number' && typeof pr.url === 'string'
          ? { number: pr.number, url: pr.url }
          : null
    }
  })
}
