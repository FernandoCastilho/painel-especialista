import { spawnSync } from 'node:child_process'

export function spawnPython(args, options) {
  if (process.platform === 'win32') return spawnSync('python', ['-X', 'utf8', ...args], options)
  return spawnSync('python3', args, options)
}
