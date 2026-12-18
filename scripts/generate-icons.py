#!/usr/bin/env python3
"""
Generate cohesive JPT 실전 학습장 icons for PWA and Android Capacitor.
Aesthetic: warm exam paper (#F3EFE3 / #FFFDF5), vermilion stamp (#C2382B),
and deep indigo accent (#2C4C7C).
"""
import argparse
import os
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

PAPER_BG = (243, 239, 227, 255)      # #F3EFE3
CARD_BG = (255, 253, 245, 255)       # #FFFDF5
RULE = (220, 211, 188, 255)          # #DCD3BC
SHU = (194, 56, 43, 255)             # #C2382B
AI = (44, 76, 124, 255)              # #2C4C7C
INK = (29, 32, 39, 255)              # #1D2027
MATCHA = (44, 122, 85, 255)          # #2C7A55

FONT_BOLD_CANDIDATES = [
    "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
    "/usr/share/fonts/truetype/freefont/FreeSansBold.ttf",
]
FONT_JP_CANDIDATES = [
    "/usr/share/fonts/opentype/ipafont-gothic/ipagp.ttf",
    "/usr/share/fonts/opentype/ipafont-gothic/ipag.ttf",
]


def load_font(candidates, size):
    for p in candidates:
        if os.path.exists(p):
            return ImageFont.truetype(p, size=size)
    return ImageFont.load_default()


def draw_jpt_emblem(size: int, pad_ratio: float = 0.14, transparent_bg: bool = False, circle_mask: bool = False) -> Image.Image:
    # Supersample 4x for razor-sharp edges and anti-aliasing
    scale = 4
    S = size * scale
    bg = (0, 0, 0, 0) if transparent_bg else PAPER_BG
    img = Image.new("RGBA", (S, S), bg)
    draw = ImageDraw.Draw(img)

    if not transparent_bg:
        # Subtle exam paper sheet card inside background
        m = int(S * (0.06 if pad_ratio <= 0.16 else 0.18))
        card_r = int(S * 0.12)
        draw.rounded_rectangle([m, m, S - m, S - m], radius=card_r, fill=CARD_BG, outline=RULE, width=max(2, S // 96))

        # Top indigo rule bar + faint horizontal paper rules
        top_y = m + int((S - 2 * m) * 0.17)
        draw.line([(m + int(S * 0.06), top_y), (S - m - int(S * 0.06), top_y)], fill=AI, width=max(3, S // 72))
        for frac in (0.36, 0.56, 0.76):
            ry = m + int((S - 2 * m) * frac)
            draw.line([(m + int(S * 0.07), ry), (S - m - int(S * 0.07), ry)], fill=(239, 233, 217, 255), width=max(2, S // 128))

    # Central tilted vermilion stamp emblem on a separate layer
    stamp_size = int(S * (1.0 - 2 * pad_ratio))
    stamp_layer = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    sd = ImageDraw.Draw(stamp_layer)

    sw = int(stamp_size * 0.86)
    sh = int(stamp_size * 0.56)
    cx, cy = S // 2, S // 2 - int(S * 0.02)
    x0, y0 = cx - sw // 2, cy - sh // 2
    x1, y1 = cx + sw // 2, cy + sh // 2
    stroke = max(4, int(sw * 0.075))
    r = max(8, int(sh * 0.16))

    # Inner stamp fill + double-look vermilion stamp frame
    sd.rounded_rectangle([x0, y0, x1, y1], radius=r, fill=CARD_BG, outline=SHU, width=stroke)
    inset = max(4, stroke + int(sw * 0.025))
    sd.rounded_rectangle(
        [x0 + inset, y0 + inset, x1 - inset, y1 - inset],
        radius=max(4, r - inset // 2),
        outline=(194, 56, 43, 90),
        width=max(2, stroke // 3),
    )

    # Bold "JPT" text centered in stamp
    font_jpt = load_font(FONT_BOLD_CANDIDATES, int(sh * 0.58))
    bbox = sd.textbbox((0, 0), "JPT", font=font_jpt)
    tw, th = bbox[2] - bbox[0], bbox[3] - bbox[1]
    tx = cx - tw // 2 - bbox[0]
    ty = cy - th // 2 - bbox[1]
    sd.text((tx, ty), "JPT", font=font_jpt, fill=SHU)

    # Rotate stamp slightly (-6 deg, matching .stamp in index.html)
    rotated = stamp_layer.rotate(6, resample=Image.Resampling.BICUBIC)
    img = Image.alpha_composite(img, rotated)

    # Bottom accent pill ("実戦 860" / "620·860")
    d2 = ImageDraw.Draw(img)
    pill_w = int(stamp_size * 0.56)
    pill_h = int(stamp_size * 0.16)
    px0 = S // 2 - pill_w // 2
    py0 = cy + sh // 2 + int(stamp_size * 0.08)
    d2.rounded_rectangle([px0, py0, px0 + pill_w, py0 + pill_h], radius=pill_h // 2, fill=AI)

    font_sub = load_font(FONT_JP_CANDIDATES, int(pill_h * 0.62))
    label = "日本語"
    sb = d2.textbbox((0, 0), label, font=font_sub)
    stw, sth = sb[2] - sb[0], sb[3] - sb[1]
    d2.text(
        (S // 2 - stw // 2 - sb[0], py0 + (pill_h - sth) // 2 - sb[1]),
        label,
        font=font_sub,
        fill=(255, 253, 245, 255),
    )

    if circle_mask and not transparent_bg:
        mask = Image.new("L", (S, S), 0)
        md = ImageDraw.Draw(mask)
        md.ellipse([0, 0, S - 1, S - 1], fill=255)
        out = Image.new("RGBA", (S, S), (0, 0, 0, 0))
        out.paste(img, (0, 0), mask)
        img = out

    return img.resize((size, size), Image.Resampling.LANCZOS)


def draw_splash(width: int, height: int) -> Image.Image:
    img = Image.new("RGBA", (width, height), PAPER_BG)
    emblem_size = min(width, height) // 2
    emblem = draw_jpt_emblem(emblem_size, pad_ratio=0.14, transparent_bg=False)
    x = (width - emblem_size) // 2
    y = (height - emblem_size) // 2
    img.paste(emblem, (x, y), emblem)
    return img.convert("RGB")


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--android", action="store_true", help="Also generate Android mipmaps and splashes")
    args = parser.parse_args()

    root = Path(__file__).resolve().parent.parent
    icons_dir = root / "icons"
    icons_dir.mkdir(parents=True, exist_ok=True)

    for sz in (192, 512):
        im = draw_jpt_emblem(sz, pad_ratio=0.14, transparent_bg=False)
        out_path = icons_dir / f"icon-{sz}.png"
        im.save(out_path, format="PNG", optimize=True)
        print(f"Generated {out_path} ({sz}x{sz})")

    if args.android:
        res_dir = root / "android" / "app" / "src" / "main" / "res"
        if not res_dir.exists():
            raise SystemExit(f"Android res directory not found: {res_dir}")

        densities = {
            "mdpi": (48, 108),
            "hdpi": (72, 162),
            "xhdpi": (96, 216),
            "xxhdpi": (144, 324),
            "xxxhdpi": (192, 432),
        }
        for dens, (legacy_sz, fg_sz) in densities.items():
            mdir = res_dir / f"mipmap-{dens}"
            mdir.mkdir(parents=True, exist_ok=True)
            draw_jpt_emblem(legacy_sz, pad_ratio=0.14, transparent_bg=False).save(mdir / "ic_launcher.png", optimize=True)
            draw_jpt_emblem(legacy_sz, pad_ratio=0.14, transparent_bg=False, circle_mask=True).save(mdir / "ic_launcher_round.png", optimize=True)
            draw_jpt_emblem(fg_sz, pad_ratio=0.25, transparent_bg=True).save(mdir / "ic_launcher_foreground.png", optimize=True)
            print(f"Updated mipmap-{dens}")

        splashes = {
            "drawable/splash.png": (480, 320),
            "drawable-port-mdpi/splash.png": (320, 480),
            "drawable-port-hdpi/splash.png": (480, 800),
            "drawable-port-xhdpi/splash.png": (720, 1280),
            "drawable-port-xxhdpi/splash.png": (960, 1600),
            "drawable-port-xxxhdpi/splash.png": (1280, 1920),
            "drawable-land-mdpi/splash.png": (480, 320),
            "drawable-land-hdpi/splash.png": (800, 480),
            "drawable-land-xhdpi/splash.png": (1280, 720),
            "drawable-land-xxhdpi/splash.png": (1600, 960),
            "drawable-land-xxxhdpi/splash.png": (1920, 1280),
        }
        for rel, (w, h) in splashes.items():
            sp = res_dir / rel
            sp.parent.mkdir(parents=True, exist_ok=True)
            draw_splash(w, h).save(sp, format="PNG", optimize=True)
        print("Updated Android splash screens")


if __name__ == "__main__":
    main()
