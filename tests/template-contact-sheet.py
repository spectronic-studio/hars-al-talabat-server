"""Create an overview from the browser QA storefront screenshots."""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

directory = Path(__file__).resolve().parent.parent / "docs" / "ui-qa"
templates = [
    ("editorial", "Editorial Quiet"), ("boutique", "Boutique Atelier"),
    ("catalog", "Catalog Clear"), ("fashion", "Fashion Runway"),
    ("beauty", "Beauty Studio"), ("tech", "Tech Slate"),
    ("artisan", "Artisan Pantry"), ("heritage", "Heritage Luxe"),
    ("modern", "Modern Pro"), ("electro", "Electro Circuit"),
    ("digital", "Digital Workspace"),
]
width, height, gap, label = 400, 310, 14, 28
sheet = Image.new("RGB", (3 * (width + gap) + gap, 4 * (height + label + gap) + gap), "#151923")
draw = ImageDraw.Draw(sheet)
try:
    font = ImageFont.truetype("arial.ttf", 17)
except OSError:
    font = ImageFont.load_default()
for i, (key, title) in enumerate(templates):
    x = gap + (i % 3) * (width + gap)
    y = gap + (i // 3) * (height + label + gap)
    with Image.open(directory / f"template-{key}.png") as source:
        crop = source.crop((0, 0, min(source.width, 1265), min(source.height, 980)))
        crop = crop.resize((width, height), Image.Resampling.LANCZOS)
        sheet.paste(crop, (x, y + label))
    draw.text((x + 3, y + 3), title, font=font, fill="#f2f4fa")
sheet.save(directory / "templates-overview.png")
