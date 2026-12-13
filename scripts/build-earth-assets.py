#!/usr/bin/env python3
"""Build crisp Earth Clock assets from Natural Earth v5.1.2's 1:50m land GeoJSON.

Usage: python3 scripts/build-earth-assets.py /path/to/ne_50m_land.geojson
Requires Pillow. The browser needs only the generated static assets.
Source: https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.2/geojson/ne_50m_land.geojson
"""
import argparse
import hashlib
import json
from pathlib import Path

from PIL import Image, ImageDraw


def simplify(points, tolerance=0.02):
    """Iterative Douglas–Peucker; the tolerance is below a quarter of a map pixel."""
    keep = {0, len(points) - 1}
    pending = [(0, len(points) - 1)]
    while pending:
        first, last = pending.pop()
        ax, ay = points[first]
        bx, by = points[last]
        dx, dy = bx - ax, by - ay
        length = dx * dx + dy * dy
        furthest, distance = None, tolerance * tolerance
        for index in range(first + 1, last):
            x, y = points[index]
            t = max(0, min(1, ((x - ax) * dx + (y - ay) * dy) / length)) if length else 0
            error = (x - ax - t * dx) ** 2 + (y - ay - t * dy) ** 2
            if error > distance:
                furthest, distance = index, error
        if furthest is not None:
            keep.add(furthest)
            pending.extend([(first, furthest), (furthest, last)])
    return [points[index] for index in sorted(keep)]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source', type=Path)
    parser.add_argument('--output', type=Path, default=Path(__file__).resolve().parents[1] / 'assets')
    args = parser.parse_args()
    raw = args.source.read_bytes()
    data = json.loads(raw)
    width, height = 8192, 4096
    image = Image.new('L', (width, height), 0)
    draw = ImageDraw.Draw(image)
    lines = []
    for feature in data['features']:
        geometry = feature['geometry']
        polygons = geometry['coordinates'] if geometry['type'] == 'MultiPolygon' else [geometry['coordinates']]
        for polygon in polygons:
            for ring_index, ring in enumerate(polygon):
                points = [(float(point[0]), float(point[1])) for point in ring]
                draw.polygon([((lon + 180) / 360 * width, (90 - lat) / 180 * height) for lon, lat in points], fill=255 if ring_index == 0 else 0)
                simplified = simplify(points)
                segment = []
                for a, b in zip(simplified, simplified[1:]):
                    # Projection seams and the artificial polar boundary aren't coastlines.
                    seam = abs(a[0] - b[0]) > 180 or (abs(a[0]) > 179.999 and abs(b[0]) > 179.999) or abs(a[1]) > 89.999 or abs(b[1]) > 89.999
                    if seam:
                        if len(segment) >= 4:
                            lines.append(segment)
                        segment = []
                        continue
                    if not segment:
                        segment.extend(round(value * 1000) for value in a)
                    segment.extend(round(value * 1000) for value in b)
                if len(segment) >= 4:
                    lines.append(segment)
    args.output.mkdir(parents=True, exist_ok=True)
    image.resize((4096, 2048), Image.Resampling.LANCZOS).save(args.output / 'earth-land-mask.webp', lossless=True, method=6)
    coastlines = {'version': 1, 'precision': 1000, 'lines': lines}
    (args.output / 'earth-coastlines.json').write_text(json.dumps(coastlines, separators=(',', ':')) + '\n')
    for name in ['earth-land-mask.webp', 'earth-coastlines.json']:
        print(f'{name}: {(args.output / name).stat().st_size:,} bytes')
    print(f'{len(lines):,} coastline rings, {sum(len(line) // 2 for line in lines):,} points')
    print(f'Source SHA-256: {hashlib.sha256(raw).hexdigest()}')


if __name__ == '__main__':
    main()
