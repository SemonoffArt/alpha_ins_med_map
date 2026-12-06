// Validate geocodes: flag hits outside Yekaterinburg and re-resolve them with a bounded search.
import fs from 'node:fs';

const records = JSON.parse(fs.readFileSync('ek_records.json', 'utf8'));
const byKey = new Map(records.map(r => [`${r.street}|${r.house}`, r]));
const CACHE = 'geo_cache.json';
const cache = JSON.parse(fs.readFileSync(CACHE, 'utf8'));

const CENTER = [56.8389, 60.6057];
const BBOX = { minLat: 56.68, maxLat: 56.97, minLon: 60.40, maxLon: 60.86 };
const viewbox = `${BBOX.minLon},${BBOX.minLat},${BBOX.maxLon},${BBOX.maxLat}`;

function km(a, b, c, d) {
  const R = 6371, toRad = x => x * Math.PI / 180;
  const dLat = toRad(c - a), dLon = toRad(d - b);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a)) * Math.cos(toRad(c)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

function suspicious(key, v) {
  if (!v.lat) return true;
  if (v.query === 'manual') return false;
  const inCity = /е[кk]атеринбург/i.test(v.display || '');
  const dist = km(CENTER[0], CENTER[1], v.lat, v.lon);
  return !inCity || dist > 30 || v.lat < BBOX.minLat || v.lat > BBOX.maxLat || v.lon < BBOX.minLon || v.lon > BBOX.maxLon;
}

const flagged = Object.keys(cache).filter(k => suspicious(k, cache[k]));
console.log('flagged:', flagged.length);
flagged.forEach(k => console.log('  ', k, '=>', cache[k].lat, cache[k].lon, (cache[k].display || '').slice(0, 90)));

const sleep = ms => new Promise(r => setTimeout(r, ms));
const UA = 'ek-clinics-map/1.0 (local demo)';
async function query(q) {
  const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&countrycodes=ru&addressdetails=1&viewbox=${viewbox}&bounded=1&q=${encodeURIComponent(q)}`;
  for (let i = 1; i <= 3; i++) {
    try {
      const res = await fetch(url, { headers: { 'User-Agent': UA, 'Accept-Language': 'ru' } });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      return await res.json();
    } catch (e) { await sleep(1500 * i); }
  }
  return null;
}
function classify(item) {
  const t = item.addresstype || item.type || '';
  if (['building', 'house', 'apartments', 'residential'].includes(t)) return 'house';
  if (['road', 'pedestrian', 'footway', 'street'].includes(t)) return 'street';
  return t || 'other';
}

for (const key of flagged) {
  const r = byKey.get(key);
  if (!r) continue;
  const street = r.street
    .replace(/^пр-кт\s*/i, 'проспект ').replace(/^ул\.?\s*/i, 'улица ')
    .replace(/^б-р\s*/i, 'бульвар ').replace(/^пер\.?\s*/i, 'переулок ')
    .replace(/^наб\.?\s*/i, 'набережная ').replace(/^бул\.?\s*/i, 'бульвар ')
    .replace(/^пр-д\s*/i, 'проезд ');
  const tries = [];
  if (r.house) tries.push(`Екатеринбург, ${street}, ${r.house}`);
  tries.push(`Екатеринбург, ${street}`);
  let found = null, used = '';
  for (const q of tries) {
    const res = await query(q);
    await sleep(1200);
    if (res && res.length) { found = res[0]; used = q; break; }
  }
  if (found) {
    cache[key] = { lat: +found.lat, lon: +found.lon, display: found.display_name, precision: classify(found), query: used };
    console.log('FIXED', key, '=>', found.lat, found.lon, classify(found), '|', found.display_name.slice(0, 70));
  } else {
    console.log('STILL WRONG', key);
  }
  fs.writeFileSync(CACHE, JSON.stringify(cache, null, 1), 'utf8');
}
