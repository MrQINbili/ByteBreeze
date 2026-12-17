import { chmodSync, copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync } from 'node:fs'
import { createHash } from 'node:crypto'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const checkOnly = process.argv.includes('--check')
const sourceLogo = path.join(root, 'assets', 'logo')
const targetLogo = path.join(root, 'App', 'Windows-Mac-Linux', 'build')

const pairs = [
  ['assets/logo/icon.png', 'App/Windows-Mac-Linux/build/icon.png'],
  ['assets/logo/icon.ico', 'App/Windows-Mac-Linux/build/icon.ico'],
  ['assets/logo/icon.icns', 'App/Windows-Mac-Linux/build/icon.icns']
]

if (existsSync(path.join(sourceLogo, 'icons'))) {
  for (const name of readdirSync(path.join(sourceLogo, 'icons')).sort()) {
    if (name.endsWith('.png')) pairs.push([`assets/logo/icons/${name}`, `App/Windows-Mac-Linux/build/icons/${name}`])
  }
}

const hash = (file) => createHash('sha256').update(readFileSync(file)).digest('hex')

if (checkOnly) {
  let failed = false
  for (const [from, to] of pairs) {
    const source = path.join(root, from)
    const target = path.join(root, to)
    if (!existsSync(target)) { console.error(`MISSING ${to}`); failed = true; continue }
    if (hash(source) !== hash(target)) { console.error(`DRIFT ${to}`); failed = true }
  }
  const expectedIcons = new Set(pairs.filter(([, to]) => to.includes('/build/icons/')).map(([, to]) => path.basename(to)))
  if (existsSync(path.join(targetLogo, 'icons'))) {
    for (const name of readdirSync(path.join(targetLogo, 'icons'))) {
      if (!expectedIcons.has(name)) { console.error(`EXTRA App/Windows-Mac-Linux/build/icons/${name}`); failed = true }
    }
  }
  if (failed) {
    console.error('Asset drift detected. Run: npm run assets:sync')
    process.exit(1)
  }
  console.log(`Assets in sync (${pairs.length} files).`)
} else {
  rmSync(path.join(targetLogo, 'icons'), { recursive: true, force: true })
  mkdirSync(path.join(targetLogo, 'icons'), { recursive: true })
  for (const [from, to] of pairs) {
    const source = path.join(root, from)
    const target = path.join(root, to)
    if (!existsSync(source)) throw new Error(`Missing master asset: ${from}`)
    mkdirSync(path.dirname(target), { recursive: true })
    copyFileSync(source, target)
    chmodSync(target, 0o644)
  }
  console.log(`Synced ${pairs.length} asset files from assets/logo to App/Windows-Mac-Linux/build/.`)
}
