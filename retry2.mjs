// Retry the remaining failures with normalized street names + typed-dictionary fixes.
import fs from 'node:fs';

const records = JSON.parse(fs.readFileSync('ek_records.json', 'utf8'));
const byKey = new Map(records.map(r => [`${r.street}|${r.house}`, r]));
const CACHE = 'geo_cache.json';
const cache = JSON.parse(fs.readFileSync(CACHE, 'utf8'));

const TYPE = [
  [/^пр-кт\s*/i, 'проспект '], [/^пр-д\s*/i, 'проезд '], [/^пр\.\s*/i, 'проезд '],
  [/^просп\.?\s*/i, 'проспект '], [/^ул\.?\s*/i, 'улица '], [/^пер\.?\s*/i, 'переулок '],
  [/^б-р\s*/i, 'бульвар '], [/^бул\.?\s*/i, 'бульвар '], [/^наб\.?\s*/i, 'набережная '],
  [/^ш\.?\s*/i, 'шоссе '], [/^пл\.?\s*/i, 'площадь '], [/^туп\.?\s*/i, 'тупик '],
];
const TYPO = [
  ['Николая Островкого', 'Николая Островского'],
  ['кадемика Бардина', 'Академика Бардина'],
  ['Вильгельма де Генина', 'Вильгельма де Геннина'],
  ['8-е марта', '8 Марта'],
  ['Сакко, и, Ванцетти', 'Сакко и Ванцетти'],
  ['40 лет Октября', '40-летия Октября'],
  ['тракт Чусовской', 'Чусовской тракт'],
];

function variants(street) {
  let s = street.replace(/\s+/g, ' ').trim();
  for (const [a, b] of TYPO) s = s.split(a).join(b);
  let typed = s;
  for (const [re, rep] of TYPE) { if (re.test(typed)) { typed = typed.replace(re, rep); break; } }
  const out = new Set([typed]);
  // "улица X" -> "X улица" (OSM sometimes stores reversed order for бульвар/тракт)
  const m = typed.match(/^(улица|проспект|переулок|бульвар|набережная|шоссе|площадь|тупик|проезд|тракт)\s+(.+)$/i);
  if (m) out.add(m[2] + ' ' + m[1].toLowerCase());
  out.add(typed.replace(/^(улица|проспект|переулок|бульвар|набережная|шоссе|площадь|тупик|проезд|тракт)\s+/i, ''));
  return [...out];
}

const sleep = ms => new Promise(r => setTimeout(r, ms));
const UA = 'ek-clinics-map/1.0 (local demo)';

async function query(q) {
  const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&countrycodes=ru&addressdetails=1&q=${encodeURIComponent(q)}`;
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

const failures = Object.keys(cache).filter(k => !cache[k].lat);
console.log('retrying', failures.length);

for (const key of failures) {
  const r = byKey.get(key);
  if (!r) continue;
  const vs = variants(r.street);
  const house = r.house || '';
  const tries = [];
  for (const v of vs) {
    if (house) tries.push(`Екатеринбург, ${v}, ${house}`, `Свердловская область, Екатеринбург, ${v} ${house}`);
    tries.push(`Екатеринбург, ${v}`);
  }
  if (/Верстовая/i.test(r.street)) tries.unshift(`Екатеринбург, поселок Садовый, улица Верстовая, ${house}`);

  let found = null, used = '';
  for (const q of tries) {
    const res = await query(q);
    await sleep(1200);
    if (res && res.length) { found = res[0]; used = q; break; }
  }
  cache[key] = found
    ? { lat: +found.lat, lon: +found.lon, display: found.display_name, precision: classify(found), query: used }
    : { error: 'not found', query: key };
  console.log(found ? 'OK  ' : 'MISS', key, '=>', used, found ? classify(found) : '');
  fs.writeFileSync(CACHE, JSON.stringify(cache, null, 1), 'utf8');
}
