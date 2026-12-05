// Retry address geocoding failures with cleaner queries (strip regions, parentheticals, city repeats).
import fs from 'node:fs';

const records = JSON.parse(fs.readFileSync('all_records.json', 'utf8'));
const OUT = 'addr_cache.json';
const cache = JSON.parse(fs.readFileSync(OUT, 'utf8'));

const UA = 'ek-clinics-map/1.0 (local demo)';
let lastStart = 0;

const TYPE = [
  [/^пр-кт\.?\s+/i, 'проспект '], [/^пр-д\.?\s+/i, 'проезд '], [/^пр\.\s+/i, 'проезд '],
  [/^просп\.?\s+/i, 'проспект '], [/^ул\.?\s+/i, 'улица '], [/^пер\.?\s+/i, 'переулок '],
  [/^б-р\.?\s+/i, 'бульвар '], [/^бул\.?\s+/i, 'бульвар '], [/^наб\.?\s+/i, 'набережная '],
  [/^ш\.\s+/i, 'шоссе '], [/^пл\.?\s+/i, 'площадь '], [/^туп\.?\s+/i, 'тупик '],
];

function cleanStreet(street, city) {
  let s = street.replace(/\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim();
  // drop leading region/city mentions that leaked into the street field
  s = s.replace(/^(респ\.?|обл\.?|край|г\.?)\s+[А-Яа-яЁё\-\s]+?(?=,\s*|$)/i, (m) => (/^(респ|обл|край)/i.test(m) ? '' : m));
  s = s.replace(new RegExp('^' + city.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*,?\\s*', 'i'), '');
  s = s.replace(/^,\s*/, '');
  for (const [re, rep] of TYPE) { if (re.test(s)) { s = s.replace(re, rep); break; } }
  return s.trim();
}

async function geocode(query) {
  const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&countrycodes=ru&addressdetails=1&q=${encodeURIComponent(query)}`;
  for (let attempt = 1; attempt <= 2; attempt++) {
    const wait = Math.max(0, lastStart + 1050 - Date.now());
    if (wait) await new Promise(r => setTimeout(r, wait));
    lastStart = Date.now();
    try {
      const res = await fetch(url, { headers: { 'User-Agent': UA, 'Accept-Language': 'ru' }, signal: AbortSignal.timeout(25000) });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      return await res.json();
    } catch {
      if (attempt === 2) return null;
      await new Promise(r => setTimeout(r, 3000));
    }
  }
  return null;
}

const byKey = new Map();
for (const r of records) {
  const k = `${r.ckey}|${r.street}|${r.house}`;
  if (!byKey.has(k)) byKey.set(k, r);
}

const failed = Object.entries(cache).filter(([, v]) => !v.lat);
console.log('failed entries:', failed.length);

let fixed = 0, done = 0;
for (const [key, value] of failed) {
  const r = byKey.get(key);
  if (!r) continue;
  const street = cleanStreet(r.street, r.city);
  const attempts = [
    r.house ? `${r.city}, ${street} ${r.house}` : `${r.city}, ${street}`,
    `${r.city}, ${street}`,
  ];
  let hit = null;
  for (const q of attempts) {
    hit = (await geocode(q))?.[0] || null;
    if (hit) break;
  }
  if (hit) {
    const t = hit.addresstype || hit.type || '';
    const precision = ['building', 'house', 'apartments', 'residential'].includes(t) ? 'house' : 'approx';
    cache[key] = { lat: +hit.lat, lon: +hit.lon, precision, display: hit.display_name };
    fixed++;
  }
  done++;
  if (done % 25 === 0 || done === failed.length) {
    fs.writeFileSync(OUT, JSON.stringify(cache), 'utf8');
    console.log(`${done}/${failed.length} retried, fixed ${fixed}`);
  }
}
fs.writeFileSync(OUT, JSON.stringify(cache), 'utf8');
console.log('DONE fixed', fixed);

