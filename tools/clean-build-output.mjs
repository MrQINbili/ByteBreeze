import { lstatSync, readdirSync, rmSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const platform = process.argv[2]
const patterns = {
  Mac: [/\.blockmap$/, /^latest.*\.yml$/, /^builder-debug\.yml$/],
  Windows: [/\.blockmap$/, /^latest.*\.yml$/, /^builder-debug\.yml$/, /^ByteBreeze-Portable-.*\.exe$/],
  Linux: [/\.blockmap$/, /^latest.*\.yml$/, /^builder-debug\.yml$/, /\.deb$/]
}
if (!Object.hasOwn(patterns, platform)) throw new Error('Unknown build platform: ' + platform)
const directory = path.join(root, 'Build', platform)
for (const name of readdirSync(directory)) {
  const entry = path.join(directory, name)
  if (!lstatSync(entry).isFile()) continue
  if (patterns[platform].some((pattern) => pattern.test(name))) rmSync(entry, { force: true })
}
