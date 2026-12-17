import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const projectDir = path.join(root, 'App', 'Windows-Mac-Linux')

export function isElectronInstalled() {
  try {
    const packageDir = path.join(projectDir, 'node_modules', 'electron')
    const version = JSON.parse(readFileSync(path.join(packageDir, 'package.json'), 'utf8')).version
    const distVersion = readFileSync(path.join(packageDir, 'dist', 'version'), 'utf8').trim().replace(/^v/, '')
    const relative = readFileSync(path.join(packageDir, 'path.txt'), 'utf8').trim()
    return version === distVersion && existsSync(path.join(packageDir, 'dist', relative))
  } catch {
    return false
  }
}

export function ensureElectron() {
  if (isElectronInstalled()) return
  const installer = path.join(projectDir, 'node_modules', 'electron', 'install.js')
  const cache = path.join(projectDir, '.cache', 'electron')
  const mirrors = [null, 'https://npmmirror.com/mirrors/electron/']
  for (const mirror of mirrors) {
    const env = { ...process.env, electron_config_cache: cache }
    delete env.ELECTRON_MIRROR
    delete env.npm_config_electron_mirror
    if (mirror) env.ELECTRON_MIRROR = mirror
    console.log(`Fetching Electron binary${mirror ? ` from ${mirror}` : ''}...`)
    const result = spawnSync(process.execPath, [installer], { cwd: projectDir, env, stdio: 'inherit', timeout: 300000 })
    if (result.status === 0 && isElectronInstalled()) return
  }
  throw new Error('Electron binary install failed. Check the network or run npm run ensure-electron manually.')
}

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  ensureElectron()
  console.log('Electron binary is ready.')
}
