from pathlib import Path
from PIL import Image, ImageDraw

root = Path(__file__).resolve().parents[1]
files = sorted((root / 'validacao/pitch-renderizado/slide').glob('Slide*.PNG'), key=lambda p: int(p.stem[5:]))
assert len(files) == 9, f'Esperados 9 slides renderizados, recebidos {len(files)}'
w, h = 640, 360
sheet = Image.new('RGB', (w * 3, (h + 30) * 3), '#d9e0e5')
for i, path in enumerate(files):
    with Image.open(path) as source:
        thumb = source.convert('RGB')
        thumb.thumbnail((w, h))
    tile = Image.new('RGB', (w, h + 30), 'white')
    tile.paste(thumb, ((w - thumb.width) // 2, 0))
    ImageDraw.Draw(tile).text((8, h + 5), f'Slide {i + 1}', fill='black')
    sheet.paste(tile, ((i % 3) * w, (i // 3) * (h + 30)))
sheet.save(root / 'validacao/pitch-renderizado/contact-sheet.png')
print(f'{len(files)} slides do PowerPoint reunidos na folha de contato')
