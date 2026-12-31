"""Assemble optional browser preview frames. Requires Pillow."""
import glob
import sys
from PIL import Image

paths = sorted(glob.glob(sys.argv[1] + "/*.png"))
frames = [Image.open(path).convert("RGB") for path in paths]
if not frames:
    raise SystemExit("No frames found")
palette = frames[0].quantize(colors=256)
indexed = [frame.quantize(palette=palette, dither=Image.Dither.NONE) for frame in frames]
indexed[0].save(sys.argv[2], save_all=True, append_images=indexed[1:],
                duration=90, loop=0, optimize=False, disposal=2)
