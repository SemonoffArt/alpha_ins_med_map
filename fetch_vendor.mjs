// Download Leaflet + markercluster into vendor/ so the app works without a CDN.
import fs from 'node:fs';
import path from 'node:path';

const dirs = ['ek_clinics_map/vendor/leaflet', 'ek_clinics_map/vendor/leaflet/images', 'ek_clinics_map/vendor/markercluster'];
for (const d of dirs) fs.mkdirSync(d, { recursive: true });

const files = [
  ['https://unpkg.com/leaflet@1.9.4/dist/leaflet.js', 'ek_clinics_map/vendor/leaflet/leaflet.js'],
  ['https://unpkg.com/leaflet@1.9.4/dist/leaflet.css', 'ek_clinics_map/vendor/leaflet/leaflet.css'],
  ['https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png', 'ek_clinics_map/vendor/leaflet/images/marker-icon.png'],
  ['https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png', 'ek_clinics_map/vendor/leaflet/images/marker-icon-2x.png'],
  ['https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png', 'ek_clinics_map/vendor/leaflet/images/marker-shadow.png'],
  ['https://unpkg.com/leaflet.markercluster@1.5.3/dist/leaflet.markercluster.js', 'ek_clinics_map/vendor/markercluster/leaflet.markercluster.js'],
  ['https://unpkg.com/leaflet.markercluster@1.5.3/dist/MarkerCluster.css', 'ek_clinics_map/vendor/markercluster/MarkerCluster.css'],
  ['https://unpkg.com/leaflet.markercluster@1.5.3/dist/MarkerCluster.Default.css', 'ek_clinics_map/vendor/markercluster/MarkerCluster.Default.css'],
];

for (const [url, out] of files) {
  let ok = false;
  for (let i = 0; i < 3 && !ok; i++) {
    try {
      const res = await fetch(url, { headers: { 'User-Agent': 'ek-clinics-map/1.0' } });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const buf = Buffer.from(await res.arrayBuffer());
      fs.writeFileSync(out, buf);
      console.log('ok', out, buf.length);
      ok = true;
    } catch (e) {
      console.log('retry', url, e.message);
      await new Promise(r => setTimeout(r, 1500));
    }
  }
  if (!ok) console.log('FAILED', url);
}
