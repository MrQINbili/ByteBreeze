from pathlib import Path
import shutil
import subprocess
import sys
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
LOGO = ROOT / 'assets' / 'logo'
SOURCE = LOGO / 'icon.png'

image = Image.open(SOURCE).convert('RGBA')
if image.size != (1024, 1024):
    raise SystemExit('assets/logo/icon.png must be 1024 x 1024 RGBA')

image.save(LOGO / 'icon.png')
image.save(LOGO / 'icon.ico', format='ICO', sizes=[(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)])

icons_dir = LOGO / 'icons'
icons_dir.mkdir(parents=True, exist_ok=True)
for size in (16, 24, 32, 48, 64, 128, 256, 512, 1024):
    image.resize((size, size), Image.Resampling.LANCZOS).save(icons_dir / f'{size}x{size}.png')

if sys.platform == 'darwin' and shutil.which('iconutil'):
    iconset = ROOT / '.cache' / 'icon.iconset'
    if iconset.exists():
        shutil.rmtree(iconset)
    iconset.mkdir(parents=True)
    for size, name in [(16, 'icon_16x16.png'), (32, 'icon_16x16@2x.png'), (32, 'icon_32x32.png'), (64, 'icon_32x32@2x.png'), (128, 'icon_128x128.png'), (256, 'icon_128x128@2x.png'), (256, 'icon_256x256.png'), (512, 'icon_256x256@2x.png'), (512, 'icon_512x512.png'), (1024, 'icon_512x512@2x.png')]:
        image.resize((size, size), Image.Resampling.LANCZOS).save(iconset / name)
    subprocess.run(['iconutil', '-c', 'icns', str(iconset), '-o', str(LOGO / 'icon.icns')], check=True)
    shutil.rmtree(iconset)
elif not (LOGO / 'icon.icns').exists():
    raise SystemExit('icon.icns is missing; run this script on macOS to create it')

print('Packed assets/logo icon.png, icon.ico, icon.icns and icons/')
