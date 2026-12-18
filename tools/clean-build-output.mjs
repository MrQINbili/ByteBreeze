import { execFileSync } from 'node:child_process'
import { lstatSync, mkdirSync, readdirSync, rmSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const platform = process.argv[2]
const patterns = {
  Mac: [/\.blockmap$/, /^latest.*\.yml$/, /^builder-debug\.yml$/],
  Windows: [/\.blockmap$/, /^latest.*\.yml$/, /^builder-debug\.yml$/, /^ByteBreeze-Portable-.*\.exe$/],
  Linux: [/\.blockmap$/, /^latest.*\.yml$/, /^builder-debug\.yml$/, /\.deb$/]
}
const installerPatterns = {
  Mac: /\.dmg$/,
  Windows: /^ByteBreeze-Setup-.*\.exe$/,
  Linux: /\.AppImage$/
}
if (!Object.hasOwn(patterns, platform)) throw new Error('Unknown build platform: ' + platform)
const directory = path.join(root, 'Build', platform)
let installer = null
for (const name of readdirSync(directory)) {
  const entry = path.join(directory, name)
  if (!lstatSync(entry).isFile()) continue
  if (patterns[platform].some((pattern) => pattern.test(name))) {
    rmSync(entry, { force: true })
  } else if (installerPatterns[platform].test(name)) {
    installer = entry
  }
}
if (process.platform === 'darwin' && installer != null) {
  const cache = path.join(root, '.cache')
  const moduleCache = path.join(cache, 'swift-module-cache')
  const helper = path.join(cache, 'set-file-icon')
  mkdirSync(moduleCache, { recursive: true })
  execFileSync('swiftc', ['-O', '-swift-version', '5', '-module-cache-path', moduleCache, '-framework', 'AppKit', path.join(root, 'tools', 'set-file-icon.swift'), '-o', helper], { stdio: 'inherit' })
  execFileSync(helper, [path.join(root, 'assets', 'logo', 'icon.icns'), installer], { stdio: 'inherit' })
  console.log('Applied Finder icon:', path.relative(root, installer))
}
