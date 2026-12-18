import re, math, sys
from PIL import Image, ImageDraw, ImageFilter
import numpy as np

ROOT = 'E:/video/hot-keys-desktop/'
EM = 200.0
txt = open(ROOT + 'src/game/glyphMeta.ts', encoding='utf-8').read()
meta = {}
for ch in [chr(c) for c in range(65, 91)]:
    m = re.search(rf'\n  {ch}: \{{(.*?)\n  \}},', txt, re.S)
    body = m.group(1)
    def tile(name):
        mm = re.search(rf'{name}: \{{ x: (\d+), y: (\d+), w: (\d+), h: (\d+), ax: ([-\d.]+), ay: ([-\d.]+) \}}', body)
        return dict(x=int(mm.group(1)), y=int(mm.group(2)), w=int(mm.group(3)), h=int(mm.group(4)), ax=float(mm.group(5)), ay=float(mm.group(6)))
    slabs_m = re.search(r'slabs: \[(.*?)\n    \]', body, re.S).group(1)
    slabs = []
    for mm in re.finditer(r'\{ x: (\d+), y: (\d+), w: (\d+), h: (\d+), pivotX: ([-\d.]+), pivotY: ([-\d.]+), ax: ([-\d.]+), ay: ([-\d.]+) \}', slabs_m):
        slabs.append(dict(x=int(mm.group(1)), y=int(mm.group(2)), w=int(mm.group(3)), h=int(mm.group(4)), pivotX=float(mm.group(5)), pivotY=float(mm.group(6)), ax=float(mm.group(7)), ay=float(mm.group(8))))
    meta[ch] = dict(adv=float(re.search(r'adv: ([\d.]+)', body).group(1)), intact=tile('intact'), gold=tile('intactGold'), slabs=slabs)

ig = Image.open(ROOT + 'src/game/assets/letters_intact.png').convert('RGBA')
iy = Image.open(ROOT + 'src/game/assets/letters_gold.png').convert('RGBA')
sg = Image.open(ROOT + 'src/game/assets/slabs_graphite.png').convert('RGBA')
sy = Image.open(ROOT + 'src/game/assets/slabs_gold.png').convert('RGBA')

def crop_tile(atlas, t):
    return atlas.crop((t['x'], t['y'], t['x'] + t['w'], t['y'] + t['h']))

def paste(canvas, im, x, y):
    canvas.alpha_composite(im, (int(round(x)), int(round(y))))

def draw_word(canvas, word, cx, baseline, fs, typed, gold=False, offsets=None):
    s = fs / EM
    advs = [meta[c]['adv'] * s for c in word]
    gap = max(4.0, fs * 0.085)
    total = sum(advs) + gap * (len(word) - 1)
    x = cx - total / 2
    for i, c in enumerate(word):
        gw = advs[i]
        lx = x + gw / 2
        e = meta[c]
        if i < typed:
            for k, sb in enumerate(e['slabs']):
                tile = crop_tile(sy if gold else sg, sb)
                tw, th = max(1, int(round(sb['w'] * s))), max(1, int(round(sb['h'] * s)))
                t2 = tile.resize((tw, th), Image.LANCZOS)
                dx, dy, ang = 0.0, 0.0, 0.0
                if offsets and (c, k) in offsets:
                    dx, dy, ang = offsets[(c, k)]
                dx += (k - 1) * fs * 0.022
                dy += (k - 1) * fs * 0.012
                ang += (k - 1) * 1.6
                if ang != 0:
                    t2 = t2.rotate(-ang, resample=Image.BICUBIC, center=(sb['pivotX'] * s, sb['pivotY'] * s))
                piv_x = lx + (sb['pivotX'] - sb['ax']) * s + dx
                piv_y = baseline + (sb['pivotY'] - sb['ay']) * s + dy
                paste(canvas, t2, piv_x - sb['pivotX'] * s, piv_y - sb['pivotY'] * s)
        else:
            it = e['gold'] if gold else e['intact']
            tile = crop_tile(iy if gold else ig, it)
            tw, th = max(1, int(round(it['w'] * s))), max(1, int(round(it['h'] * s)))
            t2 = tile.resize((tw, th), Image.LANCZOS)
            paste(canvas, t2, lx - it['ax'] * s, baseline - it['ay'] * s)
        x += gw + gap

def make_bg(W, H, dark=False):
    a = np.zeros((H, W, 3), np.float32)
    yy = np.linspace(0, 1, H)[:, None, None]
    if dark:
        top = np.array([20, 20, 25], np.float32); bot = np.array([44, 40, 44], np.float32)
        a[:] = top * (1 - yy) + bot * yy
    else:
        top = np.array([246, 240, 232], np.float32); bot = np.array([227, 214, 199], np.float32)
        a[:] = top * (1 - yy) + bot * yy
    im = Image.fromarray(np.broadcast_to(a, (H, W, 3)).astype('uint8'), 'RGB').convert('RGBA')
    # floor light pool
    d = ImageDraw.Draw(im)
    if not dark:
        d.ellipse((W*0.12, H*0.62, W*0.88, H*0.86), fill=(240, 228, 212, 255))
    else:
        d.ellipse((W*0.2, H*0.6, W*0.8, H*0.84), fill=(70, 56, 48, 255))
    return im

W, H = 1400, 560
# light strip
im = make_bg(W, H, False)
# contact shadows
d = ImageDraw.Draw(im)
d.ellipse((W*0.5-360, 336, W*0.5+360, 368), fill=(60, 40, 24, 40))
draw_word(im, 'CLASSROOM', W/2, 300, 128, 2)
draw_word(im, 'WINDOW', W*0.25, 480, 92, 0)
draw_word(im, 'BLACKBOARD', W*0.72, 480, 78, 0)
im.convert('RGB').save(ROOT + 'tools/prev_light.jpg', quality=92)

# dark gold strip
im2 = make_bg(W, H, True)
draw_word(im2, 'WOLF', W*0.22, 250, 150, 4, gold=True)
draw_word(im2, 'BLACKBOARD', W*0.68, 250, 78, 3, gold=True)
draw_word(im2, 'SCHOOLBAG', W*0.5, 490, 104, 1, gold=False)
im2.convert('RGB').save(ROOT + 'tools/prev_dark.jpg', quality=92)
print('ok')
