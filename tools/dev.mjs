import { spawn } from 'node:child_process'
import { existsSync, mkdirSync } from 'node:fs'
import http from 'node:http'
import { createRequire } from 'node:module'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { ensureElectron } from './ensure-electron.mjs'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const projectDir = path.join(root, 'App', 'Windows-Mac-Linux')
const bin = (name) => path.join(projectDir, 'node_modules', name)
ensureElectron()
const electronPath = createRequire(path.join(projectDir, 'package.json'))('electron')
const vite = spawn(process.execPath, [bin('vite/bin/vite.js'), '--host', '127.0.0.1', '--port', '5173', '--strictPort'], { cwd: projectDir, stdio: 'inherit' })
const tsc = spawn(process.execPath, [bin('typescript/bin/tsc'), '-p', 'tsconfig.node.json', '--watch', '--preserveWatchOutput'], { cwd: projectDir, stdio: 'inherit' })
let electron = null
let closing = false
mkdirSync(path.join(root, '.tmp'), { recursive: true })

const stop = (code = 0) => {
  if (closing) return
  closing = true
  for (const child of [electron, vite, tsc]) {
    if (child && !child.killed) {
      try { child.kill('SIGTERM') } catch {}
    }
  }
  setTimeout(() => process.exit(code), 250)
}
process.on('SIGINT', () => stop(0))
process.on('SIGTERM', () => stop(0))

const waitForHttp = (url) => new Promise((resolve) => {
  const attempt = () => {
    const request = http.get(url, (response) => { response.resume(); resolve(true) })
    request.on('error', () => setTimeout(attempt, 150))
    request.setTimeout(500, () => { request.destroy(); setTimeout(attempt, 150) })
  }
  attempt()
})

await waitForHttp('http://127.0.0.1:5173/')
for (let attempt = 0; attempt < 100; attempt += 1) {
  if (existsSync(path.join(projectDir, 'dist/main/main.js')) && existsSync(path.join(projectDir, 'dist/preload/preload.js'))) break
  await new Promise((resolve) => setTimeout(resolve, 150))
}
const env = { ...process.env, VITE_DEV_SERVER_URL: 'http://127.0.0.1:5173' }
delete env.ELECTRON_RUN_AS_NODE
electron = spawn(electronPath, ['.'], { cwd: projectDir, stdio: 'inherit', env })
electron.on('exit', (code) => stop(code ?? 0))
for (const child of [vite, tsc]) {
  child.on('exit', (code) => { if (!closing && code && code !== 0) stop(code) })
}
