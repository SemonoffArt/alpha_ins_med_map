// Geocode every settlement (one Nominatim request per name, resumable).
import fs from 'node:fs';

const records = JSON.parse(fs.readFileSync('all_records.json', 'utf8'));
const names = new Map();
for (const r of records) if (!names.has(r.ckey)) names.set(r.ckey, r.city);

const OUT = 'cities_geo.json';
let cache = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, 'utf8')) : {};

const sleep = ms => new Promise(r => setTimeout(r, ms));
const UA = 'ek-clinics-map/1.0 (local demo)';

async function q(query, opts) {
  const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&addressdetails=1${opts}&q=${encodeURIComponent(query)}`;
  for (let i = 1; i <= 2; i++) {
    try {
      const res = await fetch(url, { headers: { 'User-Agent': UA, 'Accept-Language': 'ru' }, signal: AbortSignal.timeout(20000) });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      return await res.json();
    } catch (e) { await sleep(1200); }
  }
  return null;
}

const isPlace = t => ['city', 'town', 'village', 'hamlet', 'municipality', 'administrative', 'suburb', 'quarter', 'locality'].includes(t);

const todo = [...names.keys()].filter(k => !cache[k] || !cache[k].lat);
console.log('settlements:', names.size, 'todo:', todo.length);

let done = 0;
const t0 = Date.now();
for (const key of todo) {
  const name = names.get(key);
  let hit = null, used = '';
  const isKz = /алматы|казахстан/i.test(key);
  const base = isKz ? `${name}, Казахстан` : `${name}, Россия`;

  let res = await q(base, '');
  await sleep(1050);
  if (res && res.length) {
    const t = res[0].addresstype || res[0].type || '';
    if (isPlace(t) || isKz) { hit = res[0]; used = base; }
    else {
      // first hit is a street/building with the same name — retry as a settlement
      const res2 = await q(base, '&featureType=settlement');
      await sleep(1050);
      if (res2 && res2.length) { hit = res2[0]; used = base + ' (settlement)'; }
      else { hit = res[0]; used = base; }
    }
  }

  cache[key] = hit
    ? { lat: +hit.lat, lon: +hit.lon, display: hit.display_name, type: hit.addresstype || hit.type, query: used }
    : { error: 'not found' };
  done++;
  if (done % 25 === 0 || done === todo.length) {
    fs.writeFileSync(OUT, JSON.stringify(cache), 'utf8');
    const rate = (Date.now() - t0) / 1000 / done;
    console.log(`${done}/${todo.length} — ${name} => ${hit ? hit.lat + ',' + hit.lon : 'NOT FOUND'} (${rate.toFixed(1)}s each)`);
  }
}
fs.writeFileSync(OUT, JSON.stringify(cache), 'utf8');
console.log(`DONE ${Object.values(cache).filter(v => v.lat).length}/${names.size}`);
