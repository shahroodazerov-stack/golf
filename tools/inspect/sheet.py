# python3 sheet.py OUT.jpg COLUMNS WIDTH IMAGE...   (needs Pillow)
# Puts pictures side by side with their names, to compare before and after.
import sys
from PIL import Image, ImageDraw

out, columns, width = sys.argv[1], int(sys.argv[2]), int(sys.argv[3])
tiles = []
for path in sys.argv[4:]:
    image = Image.open(path).convert('RGB')
    image = image.resize((width, round(image.height * width / image.width)), Image.LANCZOS)
    ImageDraw.Draw(image).text((4, 4), path.split('/')[-1], fill=(255, 255, 0))
    tiles.append(image)
height = max(t.height for t in tiles)
sheet = Image.new('RGB', (columns * width, (len(tiles) + columns - 1) // columns * height))
for i, tile in enumerate(tiles):
    sheet.paste(tile, (i % columns * width, i // columns * height))
sheet.save(out, quality=92)
