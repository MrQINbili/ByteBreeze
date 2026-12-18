from pathlib import Path
from PIL import Image, ImageDraw, ImageFont, ImageFilter
import numpy as np

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'App' / 'Windows-Mac-Linux' / 'build'
LOGO = ROOT / 'assets' / 'logo' / 'icons' / '256x256.png'
AVENIR = '/System/Library/Fonts/Avenir Next.ttc'
HIRAGINO = '/System/Library/Fonts/Hiragino Sans GB.ttc'

FOREST = (27, 77, 62)
FOREST_DARK = (17, 56, 45)
FOREST_MID = (33, 93, 74)
INK = (23, 36, 31)
INK_SOFT = (51, 69, 61)
MUTED = (111, 122, 114)
CREAM = (244, 241, 232)
SURFACE = (255, 253, 248)
MINT = (214, 235, 225)
MINT_SOFT = (182, 209, 196)
AMBER = (201, 106, 61)

def font(path, size, index=0):
    return ImageFont.truetype(path, size, index=index)

def latin(size, bold=False):
    return font(AVENIR, size, 0 if bold else 2)

def han(size, bold=False):
    return font(HIRAGINO, size, 2 if bold else 0)

def vertical_gradient(w, h, top, bottom):
    t = np.linspace(0.0, 1.0, h, dtype=np.float32)[:, None, None]
    a = np.array(top, dtype=np.float32)[None, None, :]
    b = np.array(bottom, dtype=np.float32)[None, None, :]
    arr = a + (b - a) * t
    arr = np.repeat(arr, w, axis=1)
    return Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8), 'RGB').convert('RGBA')

def add_glow(img, cx, cy, radius, color, strength):
    w, h = img.size
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    dist = np.sqrt((xx - cx) ** 2 + (yy - cy) ** 2) / radius
    alpha = np.clip(1.0 - dist, 0.0, 1.0) ** 2 * strength
    arr = np.asarray(img.convert('RGB'), dtype=np.float32)
    col = np.array(color, dtype=np.float32)[None, None, :]
    arr = arr * (1.0 - alpha[..., None]) + col * alpha[..., None]
    base = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8), 'RGB').convert('RGBA')
    img.paste(base)

def shadow_layer(size, box, radius, blur, alpha, offset):
    layer = Image.new('RGBA', size, (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    x0, y0, x1, y1 = box
    ox, oy = offset
    d.rounded_rectangle((x0 + ox, y0 + oy, x1 + ox, y1 + oy), radius=radius, fill=(15, 40, 31, alpha))
    return layer.filter(ImageFilter.GaussianBlur(blur))

def fit_text(draw, text, path, size, index, max_width):
    while size > 8:
        f = font(path, size, index)
        b = draw.textbbox((0, 0), text, font=f)
        if b[2] - b[0] <= max_width:
            return f
        size -= 1
    return font(path, size, index)

def draw_sine(draw, y, amp, period, phase, color, width, x0, x1):
    pts = [(x, y + amp * np.sin((x / period) * 6.283185 + phase)) for x in range(int(x0), int(x1) + 1, 3)]
    draw.line(pts, fill=color, width=width, joint='curve')

def build_dmg_bg():
    W, H = 1320, 1180
    img = vertical_gradient(W, H, (249, 246, 239), (238, 233, 222))
    add_glow(img, 1120, 70, 470, (214, 235, 225), 0.72)
    add_glow(img, 120, 830, 440, (251, 239, 228), 0.8)
    add_glow(img, 660, 455, 620, (255, 253, 248), 0.35)
    overlay = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(overlay)
    for r in (180, 250, 320, 390):
        d.arc((1200 - r, 830 - r, 1200 + r, 830 + r), 180, 270, fill=FOREST + (20,), width=3)
    for r in (150, 220, 290):
        d.arc((-10 - r, 10 - r, -10 + r, 10 + r), 0, 90, fill=FOREST + (16,), width=3)
    for i in range(4):
        draw_sine(d, 742 + i * 18, 22, 620, i * 0.35, FOREST + (14 - i * 2,), 4, 380, 980)
    img = Image.alpha_composite(img, overlay)
    logo = Image.open(LOGO).convert('RGBA').resize((96, 96), Image.LANCZOS)
    img.alpha_composite(logo, (100, 48))
    d = ImageDraw.Draw(img)
    d.text((212, 86), 'ByteBreeze', font=latin(56, True), fill=INK + (255,), anchor='lm')
    d.text((216, 134), '桌面清洁护理', font=han(26), fill=MUTED + (255,), anchor='lm')
    badge_text = 'macOS · Apple Silicon'
    badge_font = latin(22, False)
    bb = d.textbbox((0, 0), badge_text, font=badge_font)
    bw = bb[2] - bb[0] + 56
    bx1 = 1208
    bx0 = bx1 - bw
    d.rounded_rectangle((bx0, 70, bx1, 124), radius=27, fill=(255, 253, 248, 210), outline=MINT_SOFT + (255,), width=2)
    d.text(((bx0 + bx1) / 2, 97), badge_text, font=badge_font, fill=FOREST + (255,), anchor='mm')
    d.line((108, 186, 1212, 186), fill=FOREST + (32,), width=2)
    centers = [(352, 448), (968, 448)]
    for cx, cy in centers:
        box = (cx - 132, cy - 132, cx + 132, cy + 132)
        img = Image.alpha_composite(img, shadow_layer((W, H), box, 80, 26, 48, (0, 16)))
        d = ImageDraw.Draw(img)
        d.rounded_rectangle(box, radius=80, fill=(255, 254, 250, 215), outline=(189, 216, 206, 200), width=2)
    arrow_y = 448
    d.line((548, arrow_y, 760, arrow_y), fill=FOREST + (105,), width=8)
    d.polygon([(760, arrow_y - 22), (800, arrow_y), (760, arrow_y + 22)], fill=FOREST + (105,))
    d.ellipse((536, arrow_y - 10, 560, arrow_y + 14), fill=FOREST + (150,))
    d.text((660, 508), '拖拽安装', font=han(24, True), fill=FOREST + (205,), anchor='mm')
    pill_text = '拖拽 ByteBreeze 到 Applications 文件夹即可安装'
    pill_font = fit_text(d, pill_text, HIRAGINO, 25, 2, 590)
    pb = d.textbbox((0, 0), pill_text, font=pill_font)
    pw = pb[2] - pb[0] + 84
    px0 = 660 - pw / 2
    px1 = 660 + pw / 2
    img = Image.alpha_composite(img, shadow_layer((W, H), (px0, 692, px1, 760), 34, 18, 45, (0, 10)))
    d = ImageDraw.Draw(img)
    d.rounded_rectangle((px0, 692, px1, 760), radius=34, fill=FOREST + (255,))
    d.text((660, 726), pill_text, font=pill_font, fill=SURFACE + (255,), anchor='mm')
    d.text((108, 794), '© 2026 ByteBreeze', font=latin(20, False), fill=MUTED + (175,), anchor='lm')
    d.text((1212, 794), '桌面清洁护理', font=han(20), fill=MUTED + (175,), anchor='rm')
    d.ellipse((1030, 724, 1046, 740), fill=AMBER + (190,))
    d.ellipse((1074, 724, 1086, 736), fill=FOREST + (90,))
    d.line((108, 838, 1212, 838), fill=FOREST + (26,), width=2)
    d.text((108, 872), '系统辅助文件', font=han(19, True), fill=INK_SOFT + (200,), anchor='lm')
    d.text((258, 872), '开启“显示隐藏文件”时在此显示', font=han(17), fill=MUTED + (190,), anchor='lm')
    retina = img.convert('RGB')
    standard = retina.resize((660, 590), Image.LANCZOS)
    standard.save(OUT / 'background.png', 'PNG', optimize=True)
    retina.save(OUT / 'background@2x.png', 'PNG', optimize=True)

def build_sidebar(path):
    S = 4
    W, H = 164 * S, 314 * S
    img = vertical_gradient(W, H, FOREST_MID, FOREST_DARK)
    add_glow(img, 82 * S, 16 * S, 170 * S, (168, 212, 193), 0.26)
    add_glow(img, 152 * S, 300 * S, 130 * S, (201, 106, 61), 0.12)
    d = ImageDraw.Draw(img)
    d.rounded_rectangle((40 * S, 26 * S, 124 * S, 110 * S), radius=24 * S, fill=(255, 253, 248, 24), outline=(214, 235, 225, 70), width=2 * S)
    logo = Image.open(LOGO).convert('RGBA').resize((66 * S, 66 * S), Image.LANCZOS)
    img.alpha_composite(logo, (49 * S, 35 * S))
    d = ImageDraw.Draw(img)
    d.text((82 * S, 144 * S), 'ByteBreeze', font=latin(21 * S, True), fill=SURFACE + (255,), anchor='mm')
    d.text((82 * S, 170 * S), '桌面清洁护理', font=han(12 * S), fill=MINT_SOFT + (255,), anchor='mm')
    d.line((30 * S, 192 * S, 134 * S, 192 * S), fill=(214, 235, 225, 48), width=S)
    d.text((32 * S, 210 * S), '清洁模式', font=han(9 * S), fill=(168, 189, 177, 230), anchor='lm')
    rows = [('键盘清洁', (168, 212, 193)), ('屏幕清洁', (244, 241, 232)), ('声音清洁', (240, 183, 137))]
    for i, (label, color) in enumerate(rows):
        cy = (232 + i * 24) * S
        d.ellipse((32 * S, cy - 3 * S, 38 * S, cy + 3 * S), fill=color + (255,))
        d.text((48 * S, cy), label, font=han(12 * S), fill=(229, 240, 234, 255), anchor='lm')
    wave = Image.new('RGBA', (W, H), (0, 0, 0, 0))
    wd = ImageDraw.Draw(wave)
    for r in (26, 44, 62, 80):
        wd.arc((148 * S - r * S, 326 * S - r * S, 148 * S + r * S, 326 * S + r * S), 180, 300, fill=(214, 235, 225, 38), width=2 * S)
    for i in range(3):
        draw_sine(wd, (292 + i * 8) * S, 5 * S, 90 * S, i * 0.55, (214, 235, 225, 30), 2 * S, 0, W)
    img = Image.alpha_composite(img, wave)
    img.convert('RGB').resize((164, 314), Image.LANCZOS).save(path, 'BMP')

def build_header():
    S = 4
    W, H = 150 * S, 57 * S
    img = Image.new('RGB', (W, H), (255, 255, 255)).convert('RGBA')
    d = ImageDraw.Draw(img)
    logo = Image.open(LOGO).convert('RGBA').resize((36 * S, 36 * S), Image.LANCZOS)
    img.alpha_composite(logo, (7 * S, 9 * S))
    d = ImageDraw.Draw(img)
    title_font = fit_text(d, 'ByteBreeze', AVENIR, 15 * S, 2, 91 * S)
    d.text((50 * S, 22 * S), 'ByteBreeze', font=title_font, fill=FOREST + (255,), anchor='lm')
    d.text((51 * S, 37 * S), '桌面清洁护理', font=han(9 * S), fill=MUTED + (255,), anchor='lm')
    d.ellipse((132 * S, 32 * S, 138 * S, 38 * S), fill=AMBER + (235,))
    img.convert('RGB').resize((150, 57), Image.LANCZOS).save(OUT / 'installerHeader.bmp', 'BMP')

OUT.mkdir(parents=True, exist_ok=True)
build_dmg_bg()
build_sidebar(OUT / 'installerSidebar.bmp')
build_sidebar(OUT / 'uninstallerSidebar.bmp')
build_header()
print('installer assets generated:', OUT)