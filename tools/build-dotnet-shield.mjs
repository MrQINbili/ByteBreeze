import { execFileSync } from 'node:child_process'
import { chmodSync, copyFileSync, existsSync, mkdirSync, rmSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const platformDir = process.argv[2]
const rid = process.argv[3]
if (!platformDir || !rid) {
  console.error('Usage: node tools/build-dotnet-shield.mjs <win32|linux> <rid>')
  process.exit(1)
}
if (!['win32', 'linux'].includes(platformDir)) {
  console.error(`Unsupported platform directory: ${platformDir}`)
  process.exit(1)
}
const localDotnet = path.join(root, '.cache', 'dotnet', process.platform === 'win32' ? 'dotnet.exe' : 'dotnet')
const dotnet = process.env.DOTNET_EXE || (existsSync(localDotnet) ? localDotnet : 'dotnet')
const project = path.join(root, 'native', 'dotnet', 'KeyboardShield', 'KeyboardShield.csproj')
const output = path.join(root, '.cache', 'dotnet-build', rid)
const targetDir = path.join(root, 'resources', 'shield', platformDir)
const cliHome = path.join(root, '.cache', 'dotnet-home')
const nuget = path.join(root, '.cache', 'nuget')
rmSync(output, { recursive: true, force: true })
mkdirSync(output, { recursive: true })
mkdirSync(targetDir, { recursive: true })
mkdirSync(cliHome, { recursive: true })
mkdirSync(nuget, { recursive: true })
const env = { ...process.env, DOTNET_CLI_HOME: cliHome, DOTNET_CLI_TELEMETRY_OPTOUT: '1', DOTNET_NOLOGO: '1', DOTNET_SKIP_FIRST_TIME_EXPERIENCE: '1', NUGET_PACKAGES: nuget }
execFileSync(dotnet, ['publish', project, '-c', 'Release', '-r', rid, '--self-contained', 'true', '-o', output, '-p:PublishSingleFile=true', '-p:EnableCompressionInSingleFile=true', '-p:IncludeNativeLibrariesForSelfExtract=true', '-p:DebugType=None', '-p:DebugSymbols=false'], { stdio: 'inherit', env })
const binary = path.join(output, platformDir === 'win32' ? 'ByteBreezeShield.exe' : 'ByteBreezeShield')
if (!existsSync(binary)) {
  console.error(`Shield binary not found: ${binary}`)
  process.exit(1)
}
const destination = path.join(targetDir, platformDir === 'win32' ? 'ByteBreezeShield.exe' : 'ByteBreezeShield')
copyFileSync(binary, destination)
if (platformDir !== 'win32') chmodSync(destination, 0o755)
console.log(`Built ${path.relative(root, destination)} (${rid})`)
