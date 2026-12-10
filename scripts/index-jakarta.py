"""Build Floodix's search index from the Jakarta OpenStreetMap PBF extract."""

import argparse
import json
from pathlib import Path

import osmium


class JakartaIndex(osmium.SimpleHandler):
    def __init__(self):
        super().__init__()
        self.places = {}

    def add(self, tags, location):
        name = tags.get('name:id') or tags.get('name', '')
        if not name.strip() or not location.valid():
            return

        lat, lon = location.lat, location.lon
        if not (-6.39 <= lat <= -6.06 and 106.63 <= lon <= 107.01):
            return

        if tags.get('highway') in {'primary', 'secondary', 'tertiary', 'unclassified', 'residential', 'living_street', 'service', 'pedestrian'}:
            kind, precision = 'street', 200
        elif tags.get('place') in {'suburb', 'quarter', 'neighbourhood', 'village', 'locality', 'municipality'}:
            kind, precision = 'area', 200
        elif any(tags.get(tag) for tag in ('amenity', 'shop', 'tourism', 'leisure')) or tags.get('railway') == 'station':
            kind, precision = 'place', 2000
        else:
            return

        address = ', '.join(dict.fromkeys(tags[tag] for tag in ('addr:street', 'addr:suburb', 'addr:district', 'addr:city') if tag in tags))
        key = (name.strip().casefold(), kind, round(lat * precision), round(lon * precision))
        self.places.setdefault(key, [name.strip(), round(lat, 5), round(lon, 5), kind, address])

    def node(self, node):
        self.add(node.tags, node.location)

    def way(self, way):
        if way.tags.get('name') and len(way.nodes):
            self.add(way.tags, way.nodes[len(way.nodes) // 2].location)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('extract', type=Path)
    parser.add_argument('output', type=Path)
    args = parser.parse_args()

    index = JakartaIndex()
    index.apply_file(str(args.extract), locations=True)
    rows = sorted(index.places.values(), key=lambda row: row[0].casefold())
    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(json.dumps(rows, ensure_ascii=False, separators=(',', ':')) + '\n', encoding='utf-8')
    print(f'{len(rows)} searchable locations')


if __name__ == '__main__':
    main()
