// Fix settlements that resolved to a region/POI instead of a city (Москва, Санкт-Петербург, …).
import fs from 'node:fs';

const OUT = 'cities_geo.json';
const cache = JSON.parse(fs.readFileSync(OUT, 'utf8'));
const GOOD = ['city', 'town', 'village', 'hamlet', 'municipality', 'locality', 'suburb', 'administrative'];
const sleep = ms => new Promise(r => setTimeout(r, ms));
const UA = 'ek-clinics-map/1.0 (local demo)';

async function search(query, extra, limit = 3) {
  const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=${limit}&addressdetails=1&countrycodes=ru${extra}&q=${encodeURIComponent(query)}`;
  for (let i = 1; i <= 2; i++) {
    try {
      const res = await fetch(url, { headers: { 'User-Agent': UA, 'Accept-Language': 'ru' }, signal: AbortSignal.timeout(20000) });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      return await res.json();
    } catch { await sleep(1200); }
  }
  return [];
}

const records = JSON.parse(fs.readFileSync('all_records.json', 'utf8'));
const names = new Map();
for (const r of records) if (!names.has(r.ckey)) names.set(r.ckey, r.city);

const bad = Object.entries(cache).filter(([, v]) => !GOOD.includes(v.type));
console.log('to fix:', bad.length);

for (const [key, value] of bad) {
  const name = names.get(key) || value.display || key;
  let found = null;
  for (const extra of ['&featureType=city', '&featureType=settlement', '']) {
    const list = await search(`${name}, Россия`, extra);
    await sleep(1150);
    const hit = list.find(x => GOOD.includes(x.addresstype) || ['city', 'town', 'village', 'hamlet'].includes(x.type));
    if (hit) {
      found = hit;
      break;
    }
  }
  if (found) {
    cache[key] = {
      lat: +found.lat, lon: +found.lon, display: found.display_name,
      type: found.addresstype || found.type, query: name + ' (fix)'
    };
    console.log('FIXED', key, '=>', found.lat, found.lon, found.addresstype, '|', found.display_name.slice(0, 60));
  } else {
    console.log('keep', key, '|', value.type, '|', (value.display || '').slice(0, 60));
  }
  fs.writeFileSync(OUT, JSON.stringify(cache), 'utf8');
}
