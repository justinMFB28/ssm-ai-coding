"""Build platform icon assets from the transparent SSM master logo."""
from pathlib import Path
from PIL import Image

root = Path(__file__).resolve().parents[1]
source = Image.open(root / "build" / "icon.png").convert("RGBA")
bbox = source.getbbox()
mark = source.crop(bbox)
side = max(mark.size)
canvas = Image.new("RGBA", (side, side), (0, 0, 0, 0))
canvas.alpha_composite(mark, ((side - mark.width) // 2, (side - mark.height) // 2))
master = canvas.resize((1024, 1024), Image.Resampling.LANCZOS)
master.save(root / "build" / "icon.png")
master.save(root / "src" / "assets" / "logo.png")
master.save(root / "build" / "icon.ico", sizes=[(16,16),(24,24),(32,32),(48,48),(64,64),(128,128),(256,256)])
master.save(root / "build" / "icon.icns", sizes=[(16,16),(32,32),(64,64),(128,128),(256,256),(512,512),(1024,1024)])
print("Built icon.png, icon.ico, and icon.icns")
