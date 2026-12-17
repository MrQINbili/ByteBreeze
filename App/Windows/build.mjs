import { execFileSync } from 'node:child_process'
import { copyFileSync, existsSync, mkdirSync, rmSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..')
const localDotnet = path.join(root, '.cache', 'dotnet', process.platform === 'win32' ? 'dotnet.exe' : 'dotnet')
const dotnet = process.env.DOTNET_EXE || (existsSync(localDotnet) ? localDotnet : 'dotnet')
const project = path.join(root, 'App', 'Windows', 'KeyboardShield', 'KeyboardShield.csproj')
const output = path.join(root, '.cache', 'dotnet-build', 'win-x64')
const targetDir = path.join(root, 'Build', 'Windows', 'shield', 'win32')
const cliHome = path.join(root, '.cache', 'dotnet-home')
const nuget = path.join(root, '.cache', 'nuget')
rmSync(output, { recursive: true, force: true })
mkdirSync(output, { recursive: true })
mkdirSync(targetDir, { recursive: true })
mkdirSync(cliHome, { recursive: true })
mkdirSync(nuget, { recursive: true })
const env = { ...process.env, DOTNET_CLI_HOME: cliHome, DOTNET_CLI_TELEMETRY_OPTOUT: '1', DOTNET_NOLOGO: '1', DOTNET_SKIP_FIRST_TIME_EXPERIENCE: '1', NUGET_PACKAGES: nuget }
execFileSync(dotnet, ['publish', project, '-c', 'Release', '-r', 'win-x64', '--self-contained', 'true', '-o', output, '-p:PublishSingleFile=true', '-p:EnableCompressionInSingleFile=true', '-p:IncludeNativeLibrariesForSelfExtract=true', '-p:DebugType=None', '-p:DebugSymbols=false'], { stdio: 'inherit', env })
const binary = path.join(output, 'ByteBreezeShield.exe')
if (!existsSync(binary)) {
  console.error(`Shield binary not found: ${binary}`)
  process.exit(1)
}
const destination = path.join(targetDir, 'ByteBreezeShield.exe')
copyFileSync(binary, destination)
console.log(`Built ${path.relative(root, destination)} (win-x64)`)
