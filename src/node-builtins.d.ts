// Minimal typings for the Node built-ins the worker uses. The plugin has no package.json or
// node_modules (Orca loads it as written), so @types/node is not available to `tsc`.
declare module 'node:child_process' {
  export function execFile(
    file: string,
    args: readonly string[],
    options: {
      timeout?: number
      windowsHide?: boolean
      maxBuffer?: number
      env?: Record<string, string>
    },
    callback: (error: Error | null, stdout: string, stderr: string) => void
  ): unknown
}

declare module 'node:fs' {
  export function existsSync(path: string): boolean
}

declare module 'node:fs/promises' {
  export function readFile(path: string, encoding: 'utf8'): Promise<string>
}

declare module 'node:path' {
  export function join(...parts: string[]): string
}

declare const process: {
  platform: string
  env: Record<string, string | undefined>
}
