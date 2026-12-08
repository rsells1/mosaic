// The logo tool the director agent runs in its sandbox (Python, Pillow): it
// puts the brand's real logo on an ad transparent, trimmed and in the colour
// that reads on the picture behind it, with no pill, box or plate behind it.
// Mounted into every session at LOGO_TOOL_PATH.

export const LOGO_TOOL_PATH = '/mnt/session/uploads/tools/logo_tool.py';

export const LOGO_TOOL = `"""Logo tool for the ad studio's director agent.

Puts the brand's real logo file on an ad the way a designer would: on a
transparent background, trimmed, sized, in the colour that reads best on the
part of the picture it sits on - and never inside a pill, box, badge or plate.

    import sys; sys.path.insert(0, "/mnt/session/uploads/tools")
    from logo_tool import clean_logo, place_logo, calm_spot

    logo = clean_logo("/mnt/session/uploads/brand/logo-1.png")   # RGBA, transparent, trimmed
    ad = place_logo(ad, logo, where="auto", width=0.2, palette=["#1C1A17", "#E0784A"])

clean_logo   keys out a flat background (white, black or any solid colour the
             file was saved on), keeps real transparency, rasterises SVG, trims.
recolor      the logo as one solid colour (its shape kept, every pixel one ink).
pick_color   the colour the logo should take on a region of the ad: its own
             colours when they read, else a one-colour version in white or the
             brand ink / colour that reads best.
calm_spot    the calmest candidate area of the ad for the logo.
place_logo   all of the above, composited with no shape behind it.

Run it as a script to check a file:  python3 logo_tool.py logo.png out.png
"""

import io
import math
import sys

from PIL import Image, ImageFilter, ImageStat


# --- loading -------------------------------------------------------------------------

def _open(path):
    if str(path).lower().endswith(".svg"):
        import cairosvg  # noqa: PLC0415 - only needed for SVG

        data = cairosvg.svg2png(url=str(path), output_width=1600)
        return Image.open(io.BytesIO(data)).convert("RGBA")
    img = Image.open(path).convert("RGBA")
    # Big enough for any ad, small enough to key quickly.
    if max(img.size) > 1600:
        img.thumbnail((1600, 1600), Image.LANCZOS)
    return img


def _has_alpha(img):
    alpha = img.getchannel("A")
    w, h = img.size
    # Real transparency shows at the edges of a logo file.
    border = [alpha.getpixel((x, 0)) for x in range(0, w, max(1, w // 64))]
    border += [alpha.getpixel((x, h - 1)) for x in range(0, w, max(1, w // 64))]
    border += [alpha.getpixel((0, y)) for y in range(0, h, max(1, h // 64))]
    border += [alpha.getpixel((w - 1, y)) for y in range(0, h, max(1, h // 64))]
    return sum(1 for a in border if a < 200) > len(border) * 0.5


def _border_color(img):
    """The colour the file was saved on, and how flat it is."""
    rgb = img.convert("RGB")
    w, h = rgb.size
    strip = max(1, min(w, h) // 50)
    parts = [
        rgb.crop((0, 0, w, strip)),
        rgb.crop((0, h - strip, w, h)),
        rgb.crop((0, 0, strip, h)),
        rgb.crop((w - strip, 0, w, h)),
    ]
    pixels = []
    for part in parts:
        pixels.extend(part.getdata())
    n = len(pixels)
    mean = tuple(sum(p[i] for p in pixels) / n for i in range(3))
    spread = math.sqrt(sum(sum((p[i] - mean[i]) ** 2 for i in range(3)) for p in pixels) / n)
    return mean, spread


def clean_logo(path, pad=0.02):
    """The logo on a transparent background, trimmed to its shape."""
    img = _open(path)
    if not _has_alpha(img):
        bg, spread = _border_color(img)
        if spread < 18:
            # A flat background: alpha from the distance to it, with soft
            # edges, and the background's tint taken back out of the edges.
            near, far = 18.0, 70.0
            px = img.load()
            w, h = img.size
            for y in range(h):
                for x in range(w):
                    r, g, b, a = px[x, y]
                    d = math.sqrt((r - bg[0]) ** 2 + (g - bg[1]) ** 2 + (b - bg[2]) ** 2)
                    k = 0.0 if d <= near else 1.0 if d >= far else (d - near) / (far - near)
                    if k <= 0:
                        px[x, y] = (0, 0, 0, 0)
                    elif k < 1:
                        un = [min(255, max(0, round((c - bg[i] * (1 - k)) / k))) for i, c in enumerate((r, g, b))]
                        px[x, y] = (un[0], un[1], un[2], round(a * k))
    box = img.getchannel("A").point(lambda a: 255 if a > 8 else 0).getbbox()
    if box:
        img = img.crop(box)
    if pad:
        m = round(max(img.size) * pad)
        out = Image.new("RGBA", (img.width + 2 * m, img.height + 2 * m), (0, 0, 0, 0))
        out.paste(img, (m, m))
        img = out
    return img


# --- colour --------------------------------------------------------------------------

def _hex(value):
    value = value.lstrip("#")
    if len(value) == 3:
        value = "".join(c * 2 for c in value)
    return tuple(int(value[i : i + 2], 16) for i in (0, 2, 4))


def _lum(rgb):
    def ch(c):
        c = c / 255
        return c / 12.92 if c <= 0.03928 else ((c + 0.055) / 1.055) ** 2.4

    r, g, b = rgb
    return 0.2126 * ch(r) + 0.7152 * ch(g) + 0.0722 * ch(b)


def contrast(a, b):
    la, lb = _lum(a), _lum(b)
    hi, lo = max(la, lb), min(la, lb)
    return (hi + 0.05) / (lo + 0.05)


def logo_colors(logo):
    """The logo's main ink (weighted by coverage) and whether it is one colour."""
    small = logo.copy()
    small.thumbnail((200, 200))
    pixels = [p for p in small.getdata() if p[3] > 160]
    if not pixels:
        return (0, 0, 0), True
    n = len(pixels)
    mean = tuple(sum(p[i] for p in pixels) / n for i in range(3))
    spread = math.sqrt(sum(sum((p[i] - mean[i]) ** 2 for i in range(3)) for p in pixels) / n)
    return tuple(round(c) for c in mean), spread < 40


def recolor(logo, color):
    """The logo as one solid colour: same shape, every pixel one ink."""
    rgb = _hex(color) if isinstance(color, str) else tuple(color)
    solid = Image.new("RGBA", logo.size, rgb + (255,))
    solid.putalpha(logo.getchannel("A"))
    return solid


def _region(img, box):
    x, y, w, h = [round(v) for v in box]
    return img.convert("RGB").crop((max(0, x), max(0, y), min(img.width, x + w), min(img.height, y + h)))


def pick_color(ad, box, logo, palette=(), prefer=None):
    """The colour the logo should take where it sits.

    Its own colours when they read well there (contrast >= 3 against the
    area behind it); else a one-colour version: "prefer" (e.g. the headline
    colour) when it reads, then the brand palette and white/near-black,
    whichever reads best. Returns None for "keep the original colours", or
    an (r, g, b) ink.
    """
    region = _region(ad, box)
    stat = ImageStat.Stat(region)
    behind = tuple(stat.mean[:3])
    ink, _mono = logo_colors(logo)
    if contrast(ink, behind) >= 3.0:
        return None
    options = []
    if prefer:
        options.append(_hex(prefer) if isinstance(prefer, str) else tuple(prefer))
    options += [_hex(c) for c in palette]
    options += [(255, 255, 255), (20, 20, 20)]
    for option in options[: 1 if prefer else 0]:
        if contrast(option, behind) >= 4.5:
            return option
    return max(options, key=lambda c: contrast(c, behind))


def calm_spot(ad, size, candidates=None, margin=0.06):
    """The calmest of the candidate spots for a logo of "size" (w, h) px:
    the one whose picture behind is flattest. Candidates are names
    (tl, tc, tr, bl, bc, br) or (x, y) top-left corners in px."""
    w, h = size
    mx, my = round(ad.width * margin), round(ad.height * margin)
    spots = {
        "tl": (mx, my),
        "tc": ((ad.width - w) // 2, my),
        "tr": (ad.width - w - mx, my),
        "bl": (mx, ad.height - h - my),
        "bc": ((ad.width - w) // 2, ad.height - h - my),
        "br": (ad.width - w - mx, ad.height - h - my),
    }
    names = candidates or list(spots)
    scored = []
    for name in names:
        x, y = spots[name] if isinstance(name, str) else name
        region = _region(ad, (x, y, w, h))
        edges = ImageStat.Stat(region.filter(ImageFilter.FIND_EDGES).convert("L")).mean[0]
        busy = edges + ImageStat.Stat(region.convert("L")).stddev[0] * 0.5
        scored.append((busy, (x, y)))
    return min(scored)[1]


def place_logo(ad, logo, where="auto", width=0.18, palette=(), prefer=None, margin=0.06, candidates=None):
    """Composites the logo on the ad with nothing behind it.

    where:  "auto" (the calmest of the corners/edges, or of "candidates"),
            a name (tl, tc, tr, bl, bc, br) or an (x, y) top-left in px.
    width:  the logo's width as a fraction of the ad's width (wordmarks
            0.16-0.26, square marks 0.08-0.12).
    Returns the new image; the colour it chose is in .info["logo_color"].
    """
    ad = ad.convert("RGBA")
    if isinstance(logo, str):
        logo = clean_logo(logo)
    target_w = round(ad.width * width)
    scale = target_w / logo.width
    sized = logo.resize((target_w, max(1, round(logo.height * scale))), Image.LANCZOS)
    if where == "auto":
        x, y = calm_spot(ad, sized.size, candidates, margin)
    elif isinstance(where, str):
        x, y = calm_spot(ad, sized.size, [where], margin)
    else:
        x, y = where
    ink = pick_color(ad, (x, y, sized.width, sized.height), sized, palette, prefer)
    if ink is not None:
        sized = recolor(sized, ink)
    out = ad.copy()
    out.alpha_composite(sized, (round(x), round(y)))
    out.info["logo_color"] = "original" if ink is None else "#%02x%02x%02x" % tuple(ink)
    out.info["logo_box"] = (round(x), round(y), sized.width, sized.height)
    return out


if __name__ == "__main__":
    src = sys.argv[1]
    dst = sys.argv[2] if len(sys.argv) > 2 else "logo-clean.png"
    cleaned = clean_logo(src)
    cleaned.save(dst)
    ink, mono = logo_colors(cleaned)
    print({"size": cleaned.size, "ink": "#%02x%02x%02x" % ink, "one_colour": mono, "saved": dst})
`;
