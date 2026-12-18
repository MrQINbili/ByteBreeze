#!/usr/bin/env node
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import path from 'node:path';

const workspaceRoot = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
process.env.ELECTRON_BUILDER_CACHE ||= path.resolve(workspaceRoot, '.cache', 'electron-builder');
process.env.ELECTRON_BUILDER_BINARIES_MIRROR ||= 'https://npmmirror.com/mirrors/electron-builder-binaries/';
const require = createRequire(new URL('../App/Windows-Mac-Linux/package.json', import.meta.url));
const { downloadBuilderToolset } = require('app-builder-lib/out/util/electronGet');
const arch = process.arch === 'arm64' ? 'arm64' : 'x86_64';
const bundle = await downloadBuilderToolset({
  releaseName: 'dmg-builder@1.2.5',
  filenameWithExt: `dmgbuild-bundle-${arch}-75c8a6c.tar.gz`,
  checksums: {
    'dmgbuild-bundle-arm64-75c8a6c.tar.gz': '793404d0c96687e27d5ee40a668d498c92e36a64d6c2906df511031adb33cbeb',
    'dmgbuild-bundle-x86_64-75c8a6c.tar.gz': '1664972f9cc2d6e8fce3b63e42cd30078aff602669c5856939c4519921200433'
  }
});
const dmgbuild = path.resolve(bundle, 'dmgbuild');
const args = process.argv.slice(2);
const settingsIndex = args.indexOf('-s');
if (settingsIndex < 0 || !args[settingsIndex + 1]) {
  console.error('dmgbuild-wrapper: missing -s settings file');
  process.exit(1);
}
const settingsPath = args[settingsIndex + 1];
const settings = JSON.parse(readFileSync(settingsPath, 'utf8'));
settings.contents = Array.isArray(settings.contents) ? settings.contents : [];
const names = new Set(settings.contents.map((item) => item.name ?? path.basename(String(item.path ?? ''))));
const hiddenSlots = [
  { path: '.background.tiff', name: '.background.tiff', x: 240, y: 500 },
  { path: '.VolumeIcon.icns', name: '.VolumeIcon.icns', x: 420, y: 500 }
];
for (const slot of hiddenSlots) {
  if (!names.has(slot.name)) {
    settings.contents.push({ ...slot, type: 'position' });
  }
}
const patchedPath = `${settingsPath}.bytebreeze.json`;
writeFileSync(patchedPath, JSON.stringify(settings, null, 2));
const forwarded = [...args];
forwarded[settingsIndex + 1] = patchedPath;
const result = spawnSync(dmgbuild, forwarded, { stdio: 'inherit', env: process.env });
rmSync(patchedPath, { force: true });
if (result.error != null) {
  console.error(result.error.message);
  process.exit(1);
}
process.exit(result.status ?? 1);