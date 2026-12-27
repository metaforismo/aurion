"""The real Earth, in the three numbers the living-planet engine reads.

Writes apps/web/public/worlds/earth.png (2048x1024, equirectangular):
  R  how far from the coast, signed: 128 is the shoreline, land above
  G  on land how high the ranges stand; at sea how deep the water is
  B  how wet the climate is
and earth-nations.png (2048x1024): the ISO 3166 number of whoever holds each
point, high byte in R, low byte in G, 0 at sea.
Coasts are Natural Earth's (public domain), climate is read off the Blue
Marble picture the game already ships, ranges are the list below.

    node dump.mjs /tmp/rings.json && python3 bake.py /tmp/rings.json
"""
import json
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parents[2] / 'apps/web/public'
W, H = 2048, 1024
Image.MAX_IMAGE_PIXELS = None

# Ranges: height 0..1, half width in degrees, then lat,lon along the crest.
RANGES = [
    (.95, 2.6, '36,72 34,76 31,80 28.5,85 27.8,89 28,93 28,97'),  # Himalaya
    (.72, 5.5, '34,80 33,86 33,92 34,98'),  # Tibet
    (.8, 2.2, '36,71 38,73 41,76 42.5,81 43.5,87'),  # Pamir, Tian Shan
    (.62, 2.2, '49,87 50,92 52,98 52,106'),  # Altai, Sayan
    (.5, 2.0, '36,95 38,99 36,103 33,105'),  # Qilian, Qinling
    (.55, 1.6, '36.5,61 36,55 34,50 31.5,51 29,54 28,58'),  # Alborz, Zagros
    (.6, 1.2, '43.8,41 42.8,44 41.8,47'),  # Caucasus
    (.45, 1.8, '37,31 38,36 39.5,41 38,44'),  # Taurus, Armenia
    (.72, 0.9, '44.2,7 45.8,7.3 46.4,9.5 46.9,11.5 47.1,13.5'),  # Alps
    (.42, 0.6, '44.3,9 43.6,11.5 42.4,13.6 41,15.2 39.3,16.3'),  # Apennines
    (.5, 0.6, '43,-1.4 42.7,0.8 42.4,2.4'),  # Pyrenees
    (.42, 0.7, '37,-3.4 37.3,-2.4'),  # Sierra Nevada
    (.34, 0.8, '43,-6 42.9,-4 41,-4.5 40.4,-5.4'),  # Cantabria, Centro
    (.42, 0.9, '49.3,20 48.4,23.5 46.8,25.5 45.5,25 45.4,23'),  # Carpathians
    (.4, 1.0, '45.2,15 43.6,18 42.3,20.2 40.5,21.2 38.8,21.8'),  # Dinarides, Pindus
    (.36, 0.7, '42.7,23.5 42.7,26'),  # Balkan
    (.46, 1.5, '59.5,7 61.5,8.5 64,13 67,17 69,20'),  # Scandinavia
    (.3, 0.6, '57,-5 57.2,-3.6'),  # Highlands
    (.3, 1.1, '51,59 56,59 61,59.5 66,63 68,66'),  # Urals
    (.4, 2.6, '62,130 66,136 68,145 64,150 62,160'),  # Verkhoyansk
    (.5, 0.9, '52,157.5 56,160'),  # Kamchatka
    (.3, 1.6, '56,125 55,131'),  # Stanovoy
    (.45, 0.7, '35.5,137.5 36.5,138 38,140 40,140.8'),  # Japan
    (.3, 0.7, '37,128.6 41,127.5'),  # Korea
    (.5, 1.1, '31,-8 32,-5 33.6,-2 35,1 36,6'),  # Atlas
    (.4, 1.1, '23,5 23.5,6.5'),  # Hoggar
    (.42, 1.2, '20,17 21,18'),  # Tibesti
    (.6, 1.9, '14,38.5 11,38.5 8,38.5 6.5,38'),  # Ethiopia
    (.55, 1.1, '1,30 -1,35 -3,36.5 -8,34'),  # Great Rift
    (.42, 1.1, '-28,29 -31,28 -33,23'),  # Drakensberg
    (.34, 1.0, '4,9 7,11'),  # Cameroon
    (.32, 0.8, '-15,49 -19,47 -23,46'),  # Madagascar
    (.42, 1.0, '21,42 17,44 14.5,44.5'),  # Hejaz, Yemen
    (.3, 0.8, '20,73.8 15,74.5 10,77'),  # Ghats
    (.4, 1.4, '26,98 21,99 16,99'),  # Burma
    (.38, 0.9, '22,103 18,105 13,108.5'),  # Annam
    (.42, 0.7, '4,97 0,100 -4,103'),  # Sumatra
    (.4, 0.4, '-7,107 -7.8,112 -8.2,115'),  # Java
    (.4, 1.2, '4,115 1,113'),  # Borneo
    (.6, 1.0, '-4,136 -5,140 -6,144 -9,148'),  # New Guinea
    (.32, 1.2, '-17,145 -24,149 -30,152 -36.5,148.5'),  # Great Dividing
    (.55, 0.7, '-45,168 -43.4,170.5 -42,173'),  # Southern Alps
    (.62, 2.0, '61,-150 62.5,-144 60.5,-139 57,-131'),  # Alaska
    (.58, 2.2, '56,-126 52,-118 48,-114 44,-110 40,-106 36,-106'),  # Rockies
    (.4, 3.6, '44,-114 40,-111 37,-110'),  # Plateau
    (.46, 0.9, '48,-121.5 44,-121.8 40,-121 37,-118.8'),  # Cascades, Sierra Nevada
    (.46, 1.4, '30,-107 25,-105 21,-103 19,-99'),  # Sierra Madre
    (.4, 0.8, '17,-96 15,-91 12.5,-86 9.5,-83.5'),  # Central America
    (.26, 1.4, '34.5,-84 37,-81 41,-77 44,-72'),  # Appalachians
    (.78, 1.3, '10,-73 6,-74 2,-76 -2,-78.6 -6,-78 -10,-76.5 -14,-73'),  # Andes
    (.82, 2.4, '-14,-72 -17,-69 -21,-67.5 -25,-67.5'),
    (.8, 1.1, '-25,-68 -30,-69.8 -34,-70 -38,-71 -43,-71.8 -48,-73 -51,-73'),
    (.28, 1.6, '-15,-43 -20,-44 -23,-46'),  # Brazil
    (.3, 1.2, '5,-61 4,-64'),  # Guiana
    (.55, 5.0, '66,-40 72,-39 77,-42'),  # Greenland
    (.6, 9.0, '-80,60 -80,100 -82,130'),  # Antarctica
    (.5, 2.0, '-66,-64 -72,-64 -78,-85 -84,-170 -76,162'),
    (.34, 0.8, '64.5,-18'),  # Iceland
]
# Great lakes: lat, lon, half height, half width in degrees, tilt.
LAKES = [
    (47.6, -87.5, 1.0, 3.6), (44, -87, 2.2, .8), (44.8, -82.4, 1.4, 1.1), (42.2, -81.2, .5, 1.9),
    (43.7, -77.9, .4, 1.6), (-1, 33, 1.5, 1.4), (-6, 29.6, 2.8, .5), (-12, 34.5, 2.4, .45),
    (54, 108.5, 2.0, 1.1), (61, 31.6, .9, .9), (61.7, 35.5, .8, .7), (66, -121, 1.0, 2.2),
    (61.6, -114, .8, 2.4), (52.5, -97.8, 1.8, .6), (13.2, 14.3, .5, .5), (45, 60, .9, .9), (42.4, 77.2, .4, 1.2),
]


def blur(a: np.ndarray, sigma: float) -> np.ndarray:
    """Gaussian, wrapping round the date line, exact enough and quick."""
    r = int(sigma * 3 + 1)
    k = np.exp(-0.5 * (np.arange(-r, r + 1) / sigma) ** 2)
    k /= k.sum()
    p = np.pad(a, ((0, 0), (r, r)), mode='wrap')
    p = np.apply_along_axis(lambda m: np.convolve(m, k, 'valid'), 1, p)
    p = np.pad(p, ((r, r), (0, 0)), mode='edge')
    return np.apply_along_axis(lambda m: np.convolve(m, k, 'valid'), 0, p)


def main() -> None:
    data = json.load(open(sys.argv[1]))
    polys = data['land']
    S = 4
    big = Image.new('L', (W * S, H * S), 0)
    draw = ImageDraw.Draw(big)

    def ring(points: list, fill, draw=draw, S=S) -> None:
        """One outline, walked on past the date line and drawn on each side of it."""
        out, turn, last = [], 0, points[0][0]
        for x, y in points:
            if x - last > 180:
                turn -= 360
            elif x - last < -180:
                turn += 360
            last = x
            out.append((x + turn, y))
        if abs(out[-1][0] - out[0][0]) > 180:  # Round the pole: close it there.
            out += [(out[-1][0], -90.0), (out[0][0], -90.0)]
        for k in (-360, 0, 360):
            draw.polygon([((x + k + 180) / 360 * W * S, (90 - y) / 180 * H * S) for x, y in out], fill=fill)

    for poly in polys:
        ring(poly[0], 255)
        for hole in poly[1:]:
            ring(hole, 0)
    held = Image.new('RGB', (W, H), 0)
    pen = ImageDraw.Draw(held)
    for nation in data['nations']:
        for poly in nation['polys']:
            ring(poly[0], (nation['iso'] >> 8, nation['iso'] & 255, 0), pen, 1)
    held.save(ROOT / 'worlds/earth-nations.png', optimize=True)

    for lat, lon, h, w in LAKES:
        x, y = (lon + 180) / 360 * W * S, (90 - lat) / 180 * H * S
        kx, ky = w / 360 * W * S, h / 180 * H * S
        draw.ellipse((x - kx, y - ky, x + kx, y + ky), fill=0)
    cover = np.asarray(big.resize((W, H), Image.BOX), np.float32) / 255
    land = (cover > 0.5).astype(np.float32)

    # Signed distance from the shore: sharp at the coast, broad further off.
    near = blur(cover, 1.0) * 2 - 1
    wide = blur(cover, 5.0) * 2 - 1
    shore = np.where(land > 0, np.maximum(0.02, near * 0.55 + wide * 0.45), np.minimum(-0.02, near * 0.55 + wide * 0.45))

    # Crests, on a coarser sheet.
    w, h = W // 2, H // 2
    lon = (np.arange(w) + 0.5) / w * 360 - 180
    lat = 90 - (np.arange(h) + 0.5) / h * 180
    gx, gy = np.meshgrid(lon, lat)
    crest = np.zeros((h, w), np.float32)
    for peak, half, line in RANGES:
        pts = [tuple(map(float, p.split(','))) for p in line.split()]
        if len(pts) == 1:
            pts = pts * 2
        best = np.full((h, w), 1e9)
        for (a, b), (c, d) in zip(pts, pts[1:]):
            if abs(d - b) > 180:
                d += 360 if d < b else -360
            k = np.cos(np.radians((a + c) / 2))
            for turn in (-360, 0, 360):
                px, py = (gx + turn - b) * k, gy - a
                vx, vy = (d - b) * k, c - a
                t = np.clip((px * vx + py * vy) / (vx * vx + vy * vy + 1e-9), 0, 1)
                best = np.minimum(best, np.hypot(px - vx * t, py - vy * t))
        crest = np.maximum(crest, peak * np.exp(-((best / half) ** 2) * 0.9))
    crest = np.asarray(Image.fromarray(crest).resize((W, H), Image.BICUBIC))
    # Old uplands where nothing else is said, so no plain is dead flat.
    inland = np.clip(blur(cover, 14) * 2 - 1, 0, 1)
    high = np.clip(np.maximum(crest, inland * 0.07), 0, 1)
    depth = np.clip(1 - blur(cover, 20) * 1.5 - blur(cover, 7) * 1.2, 0, 1)
    second = np.where(land > 0, high, depth)

    # Climate off the picture, land only, so the sea does not water the coast.
    day = np.asarray(Image.open(ROOT / 'textures/earth_day.jpg').convert('RGB').resize((W, H), Image.LANCZOS), np.float32) / 255
    r, g, b = day[..., 0], day[..., 1], day[..., 2]
    dry_ink = (b > r * 1.35) & (b > g * 1.15)
    weight = blur(land * (~dry_ink), 3.0) + 1e-4
    mean = lambda c: blur(c * land * (~dry_ink), 3.0) / weight
    r, g, b = mean(r), mean(g), mean(b)
    veg = (g - r) / (g + r + 0.01)
    lum = (r + g + b) / 3
    rain = np.clip(0.53 + veg * 1.5 - (lum - 0.3) * 0.6, 0, 1)
    rain = np.where(weight > 0.02, rain, 0.5)

    out = np.stack([np.clip(128 + shore * 127, 0, 255), second * 255, rain * 255], -1).round().astype(np.uint8)
    path = ROOT / 'worlds/earth.png'
    Image.fromarray(out).save(path, optimize=True)
    print(path, path.stat().st_size // 1024, 'KB')


main()
