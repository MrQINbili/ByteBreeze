import { execFileSync } from 'node:child_process'
import { chmodSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const bundle = path.join(root, 'resources', 'shield', 'darwin', 'ByteBreezeShield.app')
const contents = path.join(bundle, 'Contents')
const executableDir = path.join(contents, 'MacOS')
const executable = path.join(executableDir, 'ByteBreezeShield')
const source = path.join(root, 'native', 'macos', 'KeyboardShield.swift')
const moduleCache = path.join(root, '.cache', 'swift-module-cache')
rmSync(bundle, { recursive: true, force: true })
mkdirSync(executableDir, { recursive: true })
mkdirSync(moduleCache, { recursive: true })
written(contents)
function written(directory) {
  writeFileSync(path.join(directory, 'Info.plist'), [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">',
    '<plist version="1.0">',
    '<dict>',
    '  <key>CFBundleIdentifier</key><string>com.bytebreeze.shield</string>',
    '  <key>CFBundleName</key><string>ByteBreezeShield</string>',
    '  <key>CFBundleDisplayName</key><string>ByteBreezeShield</string>',
    '  <key>CFBundleExecutable</key><string>ByteBreezeShield</string>',
    '  <key>CFBundlePackageType</key><string>APPL</string>',
    '  <key>CFBundleShortVersionString</key><string>1.0.0</string>',
    '  <key>CFBundleVersion</key><string>1</string>',
    '  <key>LSUIElement</key><true/>',
    '  <key>LSMinimumSystemVersion</key><string>12.0</string>',
    '  <key>NSHighResolutionCapable</key><true/>',
    '</dict>',
    '</plist>',
    ''
  ].join('\n'))
}
const target = process.arch === 'x64' ? 'x86_64-apple-macos12.0' : 'arm64-apple-macos12.0'
execFileSync('swiftc', ['-O', '-swift-version', '5', '-module-cache-path', moduleCache, '-target', target, '-framework', 'ApplicationServices', '-framework', 'CoreGraphics', '-framework', 'CoreAudio', source, '-o', executable], { stdio: 'inherit' })
chmodSync(executable, 0o755)
execFileSync('codesign', ['--force', '--deep', '--sign', '-', bundle], { stdio: 'inherit' })
console.log(`Built ${path.relative(root, executable)}`)
