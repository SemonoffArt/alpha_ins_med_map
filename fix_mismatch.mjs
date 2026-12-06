// Resolve house-number mismatches by scanning several candidates and keeping the exact house.
import fs from 'node:fs';

const CACHE = 'geo_cache.json';
const cache = JSON.parse(fs.readFileSync(CACHE, 'utf8'));
const sleep = ms => new Promise(r => setTimeout(r, ms));
const UA = 'ek-clinics-map/1.0 (local demo)';
const viewbox = '60.40,56.68,60.86,56.97';

async function search(q, limit = 6) {
  const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=${limit}&countrycodes=ru&addressdetails=1&viewbox=${viewbox}&bounded=1&q=${encodeURIComponent(q)}`;
  for (let i = 1; i <= 3; i++) {
    try {
      const res = await fetch(url, { headers: { 'User-Agent': UA, 'Accept-Language': 'ru' } });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      return await res.json();
    } catch (e) { await sleep(1500 * i); }
  }
  return [];
}

const JOBS = [
  ['ул. Дагестанская|3', 'улица Дагестанская, 3', '3'],
  ['ул. Репина|2', 'улица Репина, 2', '2'],
  ['ул. 8 марта|1', 'улица 8 Марта, 1', '1'],
  ['ул. 8 марта|3', 'улица 8 Марта, 3', '3'],
  ['ул. Космонавтов|31', 'проспект Космонавтов, 31', '31'],
  ['ул. Космонавтов|72', 'проспект Космонавтов, 72', '72'],
  ['ул. Ленина|16', 'проспект Ленина, 16', '16'],
  ['ул. Ленина|53', 'проспект Ленина, 53', '53'],
];

for (const [key, q, house] of JOBS) {
  const list = await search(q);
  await sleep(1200);
  const hit = list.find(it => {
    const m = (it.display_name || '').match(/^\s*(\d+[^\s,]*)/);
    return m && m[1].replace(/[^\d]/g, '').startsWith(house);
  }) || list[0];
  if (!hit) { console.log('NONE', key); continue; }
  cache[key] = {
    lat: +hit.lat, lon: +hit.lon, display: hit.display_name,
    precision: ['building', 'house', 'apartments', 'residential'].includes(hit.addresstype) ? 'house' : (hit.addresstype || hit.type),
    query: q
  };
  console.log('SET', key, '=>', hit.lat, hit.lon, '|', (hit.display_name || '').slice(0, 80));
  fs.writeFileSync(CACHE, JSON.stringify(cache, null, 1), 'utf8');
}
