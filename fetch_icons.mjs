import fs from 'node:fs';
const files = [
  ['https://unpkg.com/leaflet@1.9.4/dist/images/layers.png', 'ek_clinics_map/vendor/leaflet/images/layers.png'],
  ['https://unpkg.com/leaflet@1.9.4/dist/images/layers-2x.png', 'ek_clinics_map/vendor/leaflet/images/layers-2x.png'],
];
for (const [url, out] of files) {
  const res = await fetch(url, { headers: { 'User-Agent': 'ek-clinics-map/1.0' } });
  const buf = Buffer.from(await res.arrayBuffer());
  fs.writeFileSync(out, buf);
  console.log('ok', out, buf.length);
}
