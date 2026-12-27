// Natural Earth 1:50m countries (world-atlas) as plain rings, for bake.py.
//   node dump.mjs /tmp/rings.json
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
const require = createRequire(new URL('../../apps/web/package.json', import.meta.url));
const { feature } = require('topojson-client');
const topo = require('world-atlas/countries-50m.json');
const rings = (f) =>
  f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
const nations = feature(topo, topo.objects.countries).features.map((f) => ({
  iso: Number(f.id ?? 999),
  polys: rings(f),
}));
const land = nations.flatMap((n) => n.polys);
writeFileSync(process.argv[2], JSON.stringify({ land, nations }));
console.log(land.length, 'polygons,', nations.length, 'nations');
