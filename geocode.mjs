// Geocode Yekaterinburg clinic addresses with Nominatim (1 req/sec policy).
import fs from 'node:fs';

const records = JSON.parse(fs.readFileSync('ek_records.json', 'utf8'));
const keys = [...new Set(records.map(r => `${r.street}|${r.house}`))].filter(k => k !== '|');
const byKey = new Map(records.map(r => [`${r.street}|${r.house}`, r]));

const CACHE = 'geo_cache.json';
let cache = {};
if (fs.existsSync(CACHE)) cache = JSON.parse(fs.readFileSync(CACHE, 'utf8'));

const sleep = ms => new Promise(r => setTimeout(r, ms));
const UA = 'ek-clinics-map/1.0 (local demo; contact: none)';

async function query(q) {
  const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&countrycodes=ru&addressdetails=1&q=${encodeURIComponent(q)}`;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const res = await fetch(url, { headers: { 'User-Agent': UA, 'Accept-Language': 'ru' } });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      return await res.json();
    } catch (e) {
      if (attempt === 3) { console.error('FAIL', q, e.message); return null; }
      await sleep(2000 * attempt);
    }
  }
}

function classify(item) {
  const t = item.addresstype || item.type || '';
  if (['building', 'house', 'apartments', 'residential'].includes(t)) return 'house';
  if (['road', 'pedestrian', 'footway', 'street'].includes(t)) return 'street';
  return t || 'other';
}

const todo = keys.filter(k => !cache[k]);
console.log(`total keys: ${keys.length}, cached: ${keys.length - todo.length}, todo: ${todo.length}`);

let done = 0;
for (const key of todo) {
  const r = byKey.get(key);
  const street = r.street.replace(/\s+/g, ' ').trim();
  const house = r.house;
  const attempts = [
    `Екатеринбург, ${street}, ${house}`,
    `Свердловская область, Екатеринбург, ${street} ${house}`,
    `Екатеринбург, ${street}`,
  ].filter((v, i, a) => a.indexOf(v) === i);

  let found = null;
  for (const q of attempts) {
    const res = await query(q);
    await sleep(1150);
    if (res && res.length) { found = res[0]; break; }
  }

  cache[key] = found
    ? { lat: +found.lat, lon: +found.lon, display: found.display_name, precision: classify(found), query: key }
    : { error: 'not found', query: key };

  done++;
  if (done % 10 === 0 || done === todo.length) {
    fs.writeFileSync(CACHE, JSON.stringify(cache, null, 1), 'utf8');
    console.log(`${done}/${todo.length} — ${key} => ${found ? found.lat + ',' + found.lon : 'NOT FOUND'}`);
  }
}
fs.writeFileSync(CACHE, JSON.stringify(cache, null, 1), 'utf8');
const ok = Object.values(cache).filter(v => v.lat).length;
console.log(`DONE. geocoded: ${ok}/${keys.length}`);
