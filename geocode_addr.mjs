// Address-level geocoding for the biggest cities (Nominatim, 1 request/sec, resumable).
import fs from 'node:fs';

const MIN_CITIES = Number(process.env.MIN_CITIES || 300); // cities with at least this many clinics
const SKIP = new Set(['екатеринбург']); // already geocoded down to houses

const records = JSON.parse(fs.readFileSync('all_records.json', 'utf8'));
const citiesGeo = JSON.parse(fs.readFileSync('cities_geo.json', 'utf8'));

const byCity = new Map();
for (const r of records) {
  if (!byCity.has(r.ckey)) byCity.set(r.ckey, []);
  byCity.get(r.ckey).push(r);
}

const targets = [...byCity.entries()]
  .filter(([k, rs]) => rs.length >= MIN_CITIES && !SKIP.has(k) && citiesGeo[k] && citiesGeo[k].lat)
  .sort((a, b) => b[1].length - a[1].length);

const jobs = [];
for (const [ckey, recs] of targets) {
  const seen = new Set();
  for (const r of recs) {
    if (!r.house && !r.street) continue;
    const key = `${ckey}|${r.street}|${r.house}`;
    if (seen.has(key)) continue;
    seen.add(key);
    jobs.push({ key, ckey, city: r.city, street: r.street, house: r.house });
  }
}
console.log('cities:', targets.length, 'addresses:', jobs.length);

const OUT = 'addr_cache.json';
let cache = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, 'utf8')) : {};
const todo = jobs.filter(j => !cache[j.key]);
console.log('todo:', todo.length);

const UA = 'ek-clinics-map/1.0 (local demo)';
let lastStart = 0;

const TYPE = [
  [/^пр-кт\.?\s+/i, 'проспект '], [/^пр-д\.?\s+/i, 'проезд '], [/^пр\.\s+/i, 'проезд '],
  [/^просп\.?\s+/i, 'проспект '], [/^ул\.?\s+/i, 'улица '], [/^пер\.?\s+/i, 'переулок '],
  [/^б-р\.?\s+/i, 'бульвар '], [/^бул\.?\s+/i, 'бульвар '], [/^наб\.?\s+/i, 'набережная '],
  [/^ш\.\s+/i, 'шоссе '], [/^пл\.?\s+/i, 'площадь '], [/^туп\.?\s+/i, 'тупик '],
];
const REGION_PREFIX = /^(респ\.?|республика|обл\.?|область|край|г\.?|город)\s*[А-Яа-яЁё][А-Яа-яЁё\-\s]*?\s*,\s*/i;

function normStreet(s, city) {
  let out = s.replace(/\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim();
  out = out.replace(REGION_PREFIX, '').trim();          // "респ. Татарстан, ул. …"
  out = out.replace(/^(респ\.?|обл\.?|край)\s+\S+\s+/i, '').trim();
  if (city) {
    const esc = city.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    out = out.replace(new RegExp('^' + esc + '\\s*,?\\s*', 'i'), '').trim();
  }
  out = out.replace(/^(г\.?|город)\s+/i, '').trim();
  for (const [re, rep] of TYPE) { if (re.test(out)) { out = out.replace(re, rep); break; } }
  return out.replace(/^,\s*/, '').trim();
}

// sanity check on a few real-world forms
if (process.env.SELFTEST) {
  const samples = [
    ['респ. Татарстан, ул. Восстания', 'Казань'],
    ['Респ Татарстан, ул Нигматуллина', 'Казань'],
    ['Санкт-Петербург, Московский проспект', 'Санкт-Петербург'],
    ['г. Казань, ул. Баумана', 'Казань'],
    ['улица Ростовская (Территория Славянка)', 'Санкт-Петербург'],
    ['ул. Ленина', 'Москва'],
  ];
  for (const [s, c] of samples) console.log(JSON.stringify(s), '->', JSON.stringify(normStreet(s, c)));
  process.exit(0);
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
    } catch (e) {
      if (attempt === 2) return null;
      await new Promise(r => setTimeout(r, 3000));
    }
  }
  return null;
}

function precisionOf(item) {
  const t = item.addresstype || item.type || '';
  if (['building', 'house', 'apartments', 'residential'].includes(t)) return 'house';
  if (['road', 'pedestrian', 'footway', 'street'].includes(t)) return 'approx';
  return item.lat ? 'approx' : 'city';
}

let done = 0;
const t0 = Date.now();
for (const job of todo) {
  const street = normStreet(job.street);
  let hit = null;
  if (job.house) hit = (await geocode(`${job.city}, ${street}, ${job.house}`))?.[0] || null;
  if (!hit) hit = (await geocode(`${job.city}, ${street}`))?.[0] || null;

  cache[job.key] = hit
    ? { lat: +hit.lat, lon: +hit.lon, precision: precisionOf(hit), display: hit.display_name }
    : { error: 'not found' };

  done++;
  if (done % 50 === 0 || done === todo.length) {
    fs.writeFileSync(OUT, JSON.stringify(cache), 'utf8');
    const rate = ((Date.now() - t0) / 1000 / done).toFixed(2);
    const ok = Object.values(cache).filter(v => v.lat).length;
    console.log(`${done}/${todo.length} — ${job.city}, ${street} ${job.house} => ${hit ? 'ok' : 'miss'} (${rate}s, ok ${ok})`);
  }
}
fs.writeFileSync(OUT, JSON.stringify(cache), 'utf8');
console.log('DONE', Object.values(cache).filter(v => v.lat).length, '/', jobs.length);


