"""
Turns one source photo into the files the site serves: WebP renditions at
480, 800, 1200, 1600 and 2400px wide (never wider than the source), plus a
tiny blurred placeholder, and prints the image object in the API's shape
(public-api.md: id, alt, width, height, focal_point, renditions, placeholder,
credit) to paste into a mock fixture.

  python3 scripts/renditions.py SOURCE NAME --alt "..." --credit "..." \
      [--crop x0,y0,x1,y1] [--focal 0.5,0.3] [--id 101] [--max 1600] [--quality 74]

Files land in public/demo/NAME-<width>.webp. Demo media only: real content
comes from the backend's media library.
"""
import argparse, base64, io, json, sys
from pathlib import Path
from PIL import Image, ImageFilter, ImageOps

WIDTHS = [480, 800, 1200, 1600, 2400]
OUT = Path(__file__).resolve().parent.parent / "public" / "demo"

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("source"); ap.add_argument("name")
    ap.add_argument("--alt", required=True); ap.add_argument("--credit", required=True)
    ap.add_argument("--crop"); ap.add_argument("--focal", default="0.5,0.5")
    ap.add_argument("--id", type=int, default=0); ap.add_argument("--quality", type=int, default=82)
    ap.add_argument("--max", type=int, default=2400, help="widest rendition, for slots that never show larger")
    ap.add_argument("--denoise", type=float, default=0, help="soften heavy film grain at full size (px radius, e.g. 1.5)")
    a = ap.parse_args()

    im = ImageOps.exif_transpose(Image.open(a.source)).convert("RGB")
    if a.crop:
        im = im.crop(tuple(int(v) for v in a.crop.split(",")))
    if a.denoise:
        im = im.filter(ImageFilter.GaussianBlur(a.denoise))
    OUT.mkdir(parents=True, exist_ok=True)

    renditions = []
    for w in [w for w in WIDTHS if w <= min(im.width, a.max)] or [im.width]:
        h = round(im.height * w / im.width)
        r = im.resize((w, h), Image.LANCZOS)
        # A touch of sharpening after downscaling keeps detail crisp.
        r = r.filter(ImageFilter.UnsharpMask(radius=0.8, percent=45, threshold=2))
        path = OUT / f"{a.name}-{w}.webp"
        r.save(path, "WEBP", quality=a.quality, method=6)
        renditions.append({"width": w, "url": f"/demo/{path.name}"})

    tiny = im.resize((24, max(1, round(24 * im.height / im.width))), Image.LANCZOS).filter(ImageFilter.GaussianBlur(1.2))
    buf = io.BytesIO(); tiny.save(buf, "WEBP", quality=40)
    fx, fy = (float(v) for v in a.focal.split(","))
    top = renditions[-1]["width"]
    print(json.dumps({
        "id": a.id, "alt": a.alt, "width": top, "height": round(im.height * top / im.width),
        "focal_point": {"x": fx, "y": fy}, "renditions": renditions,
        "placeholder": "data:image/webp;base64," + base64.b64encode(buf.getvalue()).decode(),
        "caption": None, "credit": a.credit,
    }, indent=2))

if __name__ == "__main__":
    sys.exit(main())
