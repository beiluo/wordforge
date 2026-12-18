"""Generate the WORDFORGE · 锻词 app icon (1024x1024 PNG).

Design: graphite rounded tile, a cream 3D extruded "W" fractured into two
offset slabs with a glowing molten-orange seam down the break — the game's
signature fracture/glow language, readable down to 16 px.
"""
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont
from scipy.ndimage import binary_dilation, distance_transform_edt, gaussian_filter

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "icon.png"
FONT = r"C:\Windows\Fonts\seguibl.ttf"

S = 2048          # working resolution (downsampled 2x to 1024)
OUT_SIZE = 1024


def smoothstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


def rgba_to_img(rgb, alpha):
    arr = np.dstack([np.clip(rgb, 0, 255), np.clip(alpha * 255, 0, 255)]).astype(np.uint8)
    return Image.fromarray(arr, "RGBA")


def build_tile():
    yy, xx = np.mgrid[0:S, 0:S].astype(np.float32)
    p = np.stack([xx - S / 2, yy - S / 2], axis=-1)
    half = S * 0.455           # ~9% margin around the tile
    radius = S * 0.222
    q = np.abs(p) - (half - radius)
    outside = np.linalg.norm(np.maximum(q, 0), axis=-1)
    inside = np.minimum(np.maximum(q[..., 0], q[..., 1]), 0)
    d = outside + inside - radius
    alpha = np.clip(0.5 - d, 0.0, 1.0)

    # Base gradient: a soft top-left sheen to deep charcoal at bottom right.
    ty = yy / S
    tx = xx / S
    top = np.array([40, 39, 48], np.float32)
    bottom = np.array([12, 12, 16], np.float32)
    grad = np.clip(ty * 1.05, 0, 1)
    rgb = top * (1 - grad[..., None]) + bottom * grad[..., None]

    # Top-left cool graphite light.
    light = np.exp(-(((tx - 0.24) ** 2 + (ty - 0.18) ** 2) / 0.14)) * 0.34
    rgb += light[..., None] * np.array([92, 96, 120], np.float32)

    # Faint warm ember ambience low-center-right (ties to the orange seam).
    warm = np.exp(-(((tx - 0.58) ** 2 + (ty - 0.74) ** 2) / 0.11))
    rgb += warm[..., None] * np.array([110, 38, 14], np.float32) * 0.40

    # Subtle grain.
    rng = np.random.default_rng(7)
    rgb += rng.normal(0, 1.4, (S, S, 1)).astype(np.float32)

    # Inner rim: lit top edge, darkened bottom edge.
    edge = np.clip(1 - np.abs(d + 9) / 9, 0, 1) * (d < 0)
    rim_light = np.clip(-(yy / S - 0.5) * 2, 0, 1) * 0.85 + 0.15
    rgb += (edge * rim_light)[..., None] * np.array([70, 72, 86], np.float32) * 0.55
    rgb -= (edge * (1 - rim_light))[..., None] * 26

    return np.clip(rgb, 0, 255), alpha


def render_w_mask():
    """Render the W mask cropped to its bbox and centered on the S canvas."""
    font = ImageFont.truetype(FONT, 1000)
    tmp = Image.new("L", (1400, 1400), 0)
    ImageDraw.Draw(tmp).text((200, 100), "W", font=font, fill=255)
    bbox = tmp.getbbox()
    glyph = tmp.crop(bbox)

    # Scale to target width ~ 62.5% of the icon (with margins for extrusion).
    target_w = int(S * 0.625)
    scale = target_w / glyph.width
    new_size = (target_w, max(1, int(round(glyph.height * scale))))
    glyph = glyph.resize(new_size, Image.LANCZOS)

    canvas = Image.new("L", (S, S), 0)
    gx = (S - new_size[0]) // 2
    gy = (S - new_size[1]) // 2 - int(S * 0.035)
    canvas.paste(glyph, (gx, gy))
    return np.asarray(canvas, np.float32) / 255.0


def extrude(canvas_rgb, canvas_a, mask, dx_total, dy_total, steps, near_col, far_col):
    """Paint side walls from the farthest layer back to the nearest."""
    for k in range(steps, 0, -1):
        t = k / steps
        ox = int(round(dx_total * t))
        oy = int(round(dy_total * t))
        shifted = np.zeros_like(mask)
        if ox >= 0 and oy >= 0:
            shifted[oy:, ox:] = mask[: S - oy, : S - ox]
        elif ox >= 0:
            shifted[: S + oy, ox:] = mask[-oy:, : S - ox]
        else:
            shifted[:, :] = mask
        col = near_col * (1 - t) + far_col * t
        a = shifted * (0.96 - 0.18 * t)
        canvas_rgb[:] = canvas_rgb * (1 - a[..., None]) + col * a[..., None]
        canvas_a[:] = np.maximum(canvas_a, a)


def face_paint(mask, y_top, y_bot):
    """Cream face gradient + bevel highlight/shadow, returns rgb + alpha."""
    h, w = mask.shape
    yy = np.linspace(0, 1, h, dtype=np.float32)[:, None]
    top = np.array([255, 250, 242], np.float32)
    mid = np.array([244, 235, 222], np.float32)
    bot = np.array([214, 201, 184], np.float32)
    t = np.clip((yy - 0.0) / 1.0, 0, 1)[..., None]
    grad = np.where(t < 0.55, top + (mid - top) * (t / 0.55), mid + (bot - mid) * ((t - 0.55) / 0.45))
    rgb = np.broadcast_to(grad, (h, w, 3)).astype(np.float32).copy()

    # Inner bevel from distance transform.
    dist = distance_transform_edt(mask > 0.5)
    bevel = np.clip(dist / 26.0, 0, 1)
    # Edges catch a soft highlight on top, shade at bottom.
    topness = np.clip(1.0 - np.linspace(0, 1, h, dtype=np.float32)[:, None] * 1.2, 0, 1)
    rim = (1 - bevel) * mask
    rgb += (rim * (0.10 + 0.28 * topness))[..., None] * 255
    rgb -= (rim * (1 - topness) * 0.16)[..., None] * 255
    return np.clip(rgb, 0, 255)


def main():
    tile_rgb, tile_a = build_tile()

    mask = render_w_mask()
    cx, cy = S / 2.0, S / 2.0 - S * 0.005

    # Diagonal fracture line "/" leaning 68° up-right.
    ang = np.deg2rad(68.0)
    dirx, diry = np.cos(ang), -np.sin(ang)
    nx, ny = -diry, dirx            # unit normal pointing down-right
    yy, xx = np.mgrid[0:S, 0:S].astype(np.float32)
    signed = (xx - cx) * nx + (yy - cy) * ny

    # Soft anti-aliased split masks, then separate the two halves slightly.
    soft = 1.0
    part_a = mask * np.clip(0.5 - signed / soft, 0, 1)   # upper-left side
    part_b = mask * np.clip(0.5 + signed / soft, 0, 1)   # lower-right side

    def shift(arr, dx, dy):
        dx = int(round(dx))
        dy = int(round(dy))
        out = np.zeros_like(arr)
        src = arr[: S - dy, : S - dx] if dy >= 0 and dx >= 0 else None
        if dx >= 0 and dy >= 0:
            out[dy:, dx:] = arr[: S - dy, : S - dx]
        elif dx < 0 and dy >= 0:
            out[dy:, : S + dx] = arr[: S - dy, -dx:]
        elif dx >= 0 and dy < 0:
            out[: S + dy, dx:] = arr[-dy:, : S - dx]
        else:
            out[: S + dy, : S + dx] = arr[-dy:, -dx:]
        return out

    off = 11.5
    ax, ay = -nx * off, -ny * off
    bx, by = nx * off * 1.15, ny * off * 1.15
    part_a = shift(part_a, ax, ay)
    part_b = shift(part_b, bx, by)

    # Compose on transparent working layers, then onto the tile.
    rgb = np.zeros((S, S, 3), np.float32)
    alpha = np.zeros((S, S), np.float32)

    # Extrusion for each slab (slightly different depths give a forged feel).
    near = np.array([158, 144, 128], np.float32)
    far = np.array([46, 40, 42], np.float32)
    extrude(rgb, alpha, part_a, 20, 26, 22, near, far)
    extrude(rgb, alpha, part_b, 24, 31, 24, near, far)

    # Faces.
    for part, yy_shift in ((part_a, 0), (part_b, 0)):
        ys = np.where(part.max(axis=1) > 0.5)[0]
        if len(ys) == 0:
            continue
        y0, y1 = ys.min(), ys.max() + 1
        face = face_paint(part, y0, y1)
        a = np.clip(part, 0, 1)
        rgb[:] = rgb * (1 - a[..., None]) + face * a[..., None]
        alpha[:] = np.maximum(alpha, a)

    # ---- Glowing molten seam along the fracture --------------------------
    # Clip band: dilate the union of both slabs a bit so glow hugs the letter.
    union = np.clip(part_a + part_b, 0, 1)
    band = binary_dilation(union > 0.4, iterations=10).astype(np.float32)
    band = np.clip(gaussian_filter(band, 3.0) * 1.3, 0, 1)

    # Core seam line, anti-aliased by distance to the cut line in screen px.
    core_w = 10.5
    seam_mask = np.clip(1.0 - (np.abs(signed) - core_w) / 2.2, 0, 1) * band
    hot_w = 4.5
    hot_mask = np.clip(1.0 - (np.abs(signed) - hot_w) / 1.8, 0, 1) * band
    glow_wide = np.exp(-(signed ** 2) / (2 * 34.0 ** 2)) * band
    glow_near = np.exp(-(signed ** 2) / (2 * 13.0 ** 2)) * band

    orange = np.array([255, 108, 42], np.float32)
    deep = np.array([229, 53, 26], np.float32)
    hot = np.array([255, 236, 202], np.float32)

    def over(col, a):
        nonlocal rgb, alpha
        a3 = a[..., None]
        rgb = rgb * (1 - a3) + col * a3
        alpha = np.maximum(alpha, a)

    over(orange, np.clip(glow_wide * 0.62, 0, 1))
    over(deep, np.clip(glow_near * 0.86, 0, 1))
    over(orange, seam_mask)
    over(hot, hot_mask * 0.95)

    # Small flying sparks near the seam (forged sparks).
    spark_layer = Image.new("L", (S, S), 0)
    sd = ImageDraw.Draw(spark_layer)
    sparks = [(-360, -120, 11), (330, 180, 8), (-520, 260, 7), (470, -330, 6)]
    for ox, oy, r in sparks:
        px = cx + ox - nx * 0
        py = cy + oy
        sd.ellipse((px - r, py - r, px + r, py + r), fill=255)
    spark = np.asarray(spark_layer, np.float32) / 255.0
    spark_glow = gaussian_filter(spark, 16) * 1.6
    over(orange, np.clip(spark_glow, 0, 1) * 0.75)
    over(hot, np.clip(spark * 0.95, 0, 1))

    # ---- Composite letter onto tile --------------------------------------
    tile_rgba = np.dstack([tile_rgb, tile_a * 255]).astype(np.float32)
    # Letter clipped to tile shape so nothing spills past the rounded corners.
    la = (alpha * tile_a)[..., None]
    out_rgb = tile_rgb * (1 - la) + rgb * la
    out_a = np.maximum(tile_a, alpha * tile_a)

    # Letter glow slightly outside tile? keep clipped to tile for clean icon.
    arr = np.dstack([np.clip(out_rgb, 0, 255), np.clip(out_a * 255, 0, 255)]).astype(np.uint8)
    img = Image.fromarray(arr, "RGBA")
    img = img.resize((OUT_SIZE, OUT_SIZE), Image.LANCZOS)
    img.save(OUT)

    # Preview sheet for inspection (not shipped).
    prev = Image.new("RGBA", (1024 + 24 + 256 + 24 + 128 + 24, 1024), (239, 230, 217, 255))
    prev.alpha_composite(img, (0, 0))
    prev.alpha_composite(img.resize((256, 256), Image.LANCZOS), (1048, 0))
    prev.alpha_composite(img.resize((128, 128), Image.LANCZOS), (1328, 0))
    prev.alpha_composite(img.resize((48, 48), Image.LANCZOS), (1328, 180))
    prev.alpha_composite(img.resize((32, 32), Image.LANCZOS), (1328, 250))
    prev.alpha_composite(img.resize((16, 16), Image.LANCZOS), (1328, 310))
    dark = Image.new("RGBA", prev.size, (22, 22, 26, 255))
    dark.alpha_composite(img, (0, 0))
    dark.alpha_composite(img.resize((256, 256), Image.LANCZOS), (1048, 0))
    prev.save(ROOT / "tools" / "icon_preview_light.png")
    dark.save(ROOT / "tools" / "icon_preview_dark.png")
    print("wrote", OUT, OUT.stat().st_size, "bytes")


if __name__ == "__main__":
    main()
