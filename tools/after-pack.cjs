const { execFileSync } = require('node:child_process')
const { existsSync } = require('node:fs')
const path = require('node:path')

exports.default = async function afterPack(context) {
  if (context.electronPlatformName !== 'darwin') return
  const appName = context.packager.appInfo.productFilename
  const appPath = path.join(context.appOutDir, `${appName}.app`)
  const helper = path.join(appPath, 'Contents', 'Resources', 'shield', 'darwin', 'ByteBreezeShield.app')
  if (!existsSync(helper)) throw new Error(`Missing macOS keyboard helper at ${helper}`)
  execFileSync('codesign', ['--force', '--deep', '--sign', '-', helper], { stdio: 'inherit' })
  execFileSync('codesign', ['--force', '--deep', '--sign', '-', appPath], { stdio: 'inherit' })
  execFileSync('codesign', ['--verify', '--deep', '--strict', '--verbose=2', appPath], { stdio: 'inherit' })
  console.log(`Ad-hoc signed ${appPath}`)
}
