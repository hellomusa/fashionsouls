#!/usr/bin/env python3
"""Build the high-resolution icon set (pages/<game>/hd/...) used by the outfit figure.

Two sources:
  * originals: Elden Ring (1024 px) and Dark Souls III (512 px) source renders that
    are still in this repository's git history (pages/<game>/images/*.png);
  * upscaled: every other game is upscaled 4x from the 200 px icons with
    Real-ESRGAN (x4plus), then downsampled, which also cleans up its artefacts.

Usage:
  python3 tools/build_hd_icons.py originals             # needs only Pillow
  python3 tools/build_hd_icons.py upscale <model.pth>   # needs torch + spandrel
Optional: --games ds1,ds2  --limit 10  --force
"""
import argparse
import io
import json
import os
import subprocess
import sys

import numpy as np
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SIZE = 400          # longest side of an HD icon
QUALITY = 84        # WebP quality
ORIGINAL_GAMES = ["eldenring", "ds3"]
UPSCALE_GAMES = ["ds1", "ds2", "demonssouls", "bloodborne"]


def items(game):
    with open(os.path.join(ROOT, "pages", game, "typed_items_for_web.json"), encoding="utf-8") as f:
        return json.load(f)


def out_path(game, image):
    return os.path.join(ROOT, "pages", game, "hd", image)


def save(img, path):
    """Fit inside a SIZE box on a square canvas the same shape as the icon."""
    os.makedirs(os.path.dirname(path), exist_ok=True)
    img = img.convert("RGBA")
    w, h = img.size
    scale = SIZE / max(w, h)
    if scale < 1:
        img = img.resize((round(w * scale), round(h * scale)), Image.LANCZOS)
    img.save(path, "WEBP", quality=QUALITY, method=6, alpha_quality=90)


def bleed(rgba):
    """Fill transparent pixels with nearby colour so resampling has no dark halo."""
    a = rgba[..., 3:4].astype(np.float32) / 255
    rgb = rgba[..., :3].astype(np.float32)
    acc = rgb * a
    weight = a.copy()
    out = rgb.copy()
    for radius in (1, 2, 4, 8, 16):
        k = np.ones((2 * radius + 1,), np.float32)
        blur = lambda x: np.apply_along_axis(lambda r: np.convolve(r, k, "same"), 0, np.apply_along_axis(lambda r: np.convolve(r, k, "same"), 1, x))
        num = np.stack([blur(acc[..., c]) for c in range(3)], -1)
        den = blur(weight[..., 0])[..., None]
        fill = (a[..., 0] < 0.02) & (den[..., 0] > 1e-3)
        out[fill] = (num / np.maximum(den, 1e-6))[fill]
        if not ((a[..., 0] < 0.02) & (den[..., 0] <= 1e-3)).any():
            break
    rgba = rgba.copy()
    rgba[..., :3] = np.clip(out, 0, 255).astype(np.uint8)
    return rgba


# ------------------------------------------------------------------ originals

def originals(games, force, limit):
    listing = subprocess.run(
        "git rev-list --objects --all | git cat-file --batch-check='%(objecttype) %(objectname) %(rest)'",
        shell=True, cwd=ROOT, capture_output=True, text=True, check=True,
    ).stdout.splitlines()
    blobs = {}
    for line in listing:
        kind, sha, *rest = line.split(" ", 2)
        if kind != "blob" or not rest:
            continue
        path = rest[0]
        parts = path.split("/")
        if len(parts) >= 4 and parts[0] == "pages" and parts[2] == "images" and parts[1] in games:
            key = (parts[1], "/".join(parts[3:]).rsplit(".", 1)[0].lower())
            blobs.setdefault(key, sha)

    for game in games:
        done = missing = 0
        for item in items(game)[: limit or None]:
            dest = out_path(game, item["image"])
            if os.path.exists(dest) and not force:
                done += 1
                continue
            key = (game, item["image"].rsplit(".", 1)[0].lower())
            sha = blobs.get(key)
            if not sha:
                missing += 1
                continue
            data = subprocess.run(["git", "cat-file", "-p", sha], cwd=ROOT, capture_output=True, check=True).stdout
            img = Image.open(io.BytesIO(data)).convert("RGBA")
            save(img, dest)
            done += 1
        print(f"{game}: {done} written, {missing} without an original", flush=True)


# ------------------------------------------------------------------ upscaling

def upscale(games, model_path, force, limit):
    import torch
    from spandrel import ModelLoader

    torch.set_num_threads(os.cpu_count() or 4)
    model = ModelLoader().load_from_file(model_path).eval()

    def run(rgb):
        t = torch.from_numpy(rgb).permute(2, 0, 1).unsqueeze(0).float() / 255
        with torch.no_grad():
            out = model(t)
        return (out.squeeze(0).permute(1, 2, 0).clamp(0, 1).numpy() * 255).round().astype(np.uint8)

    for game in games:
        todo = [it for it in items(game)[: limit or None] if force or not os.path.exists(out_path(game, it["image"]))]
        print(f"{game}: {len(todo)} to upscale", flush=True)
        for n, item in enumerate(todo, 1):
            src = os.path.join(ROOT, "pages", game, "icons", item["image"])
            rgba = np.array(Image.open(src).convert("RGBA"))
            rgba = bleed(rgba)
            rgb = run(rgba[..., :3])
            # Alpha: upscale through the model too (as greyscale) for crisp edges.
            alpha = run(np.repeat(rgba[..., 3:4], 3, axis=2))[..., 0]
            img = Image.fromarray(np.dstack([rgb, alpha]), "RGBA")
            save(img, out_path(game, item["image"]))
            if n % 25 == 0:
                print(f"  {game} {n}/{len(todo)}", flush=True)
        print(f"{game}: done", flush=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("mode", choices=["originals", "upscale"])
    parser.add_argument("model", nargs="?")
    parser.add_argument("--games")
    parser.add_argument("--limit", type=int, default=0)
    parser.add_argument("--force", action="store_true")
    args = parser.parse_args()
    if args.mode == "originals":
        originals(args.games.split(",") if args.games else ORIGINAL_GAMES, args.force, args.limit)
    else:
        if not args.model:
            sys.exit("upscale needs the path to a Real-ESRGAN .pth model")
        upscale(args.games.split(",") if args.games else UPSCALE_GAMES, args.model, args.force, args.limit)
