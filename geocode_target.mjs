// Targeted address geocoding for a fixed city list (fills gaps and typos in street names).
import fs from 'node:fs';

const DEFAULT_CITIES = ['астрахань', 'магнитогорск', 'иркутск', 'красноярск', 'краснодар', 'сочи',
  'челябинск', 'омск', 'томск', 'магадан'];
const CITIES = process.env.CITIES ? process.env.CITIES.split(',').map(s => s.trim()).filter(Boolean) : DEFAULT_CITIES;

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

// typos and abbreviations found in the source table
const TYPO = [
  [/крассного/gi, 'Красного'],
  [/вехняя/gi, 'Верхняя'],
  [/калиниа\b/gi, 'Калинина'],
  [/джамбьская/gi, 'Джамбульская'],
  [/бьвар/gi, 'бульвар'],
  [/р\.\s*люксемьург/gi, 'Р. Люксембург'],
  [/250-лет\s+челябинска/gi, '250-летия Челябинска'],
  [/бр\.?\s*кашириных/gi, 'Братьев Кашириных'],
  [/5-ой\s+армии/gi, '5-й Армии'],
  [/декабрьский\s+событий/gi, 'Декабрьских Событий'],
  [/имени\s+газеты\s+правда/gi, 'Газеты Правды'],
  [/2я\s+хабаровская/gi, '2-я Хабаровская'],
  [/Карла-Маркса/gi, 'Карла Маркса'],
  [/Х\.Намсараева/gi, 'Хоца Намсараева'],
  [/Клашникова/gi, 'Калашникова'],
  [/Линхвоина/gi, 'Линховоина'],
  [/Стоителей/gi, 'Строителей'],
  [/Хахолова/gi, 'Хахалова'],
  [/В\.И\.\s*Ленина/gi, 'Ленина'],
  [/^станция\s+/i, ''],
  [/пр\.\s*Ильича/gi, 'проспект Ильича'],
];

function normStreet(raw, city) {
  let s = raw.replace(/\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim();
  s = s.replace(/^(край|обл\.?|область|респ\.?|республика)\s*[А-Яа-яЁё\-]*\.?,?\s*/i, '');
  if (city) s = s.replace(new RegExp('^' + city.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*,?\\s*', 'i'), '');
  s = s.replace(/^(г\.?|город)\s+/i, '').trim();
  // "Салда, пр-кт Ленина" -> убираем слово из названия города в начале улицы
  if (city) {
    for (const w of city.toLowerCase().split(/[\s\-]+/)) {
      if (w.length > 3) {
        const esc = w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        s = s.replace(new RegExp('^' + esc + '\\s*,\\s*', 'i'), '');
      }
    }
  }
  s = s.replace(/^(?:ул\.?\s+)?([А-Яа-яЁё]+),\s*ш\.\s*$/i, '$1 шоссе');
  for (const [re, rep] of TYPO) s = s.replace(re, rep);
  // "ул. М.Горького/Дантона/Ан.Сергеева" -> first street only
  s = s.split(/\s*\/\s*/)[0];
  s = s.replace(/(^|\s)им\.\s*/gi, '$1');
  s = s.replace(/(^|\s)газ\.\s*/gi, '$1газеты ');
  s = s.replace(/НОстровского/g, 'Н. Островского');
  s = s.replace(/,\s*(д|дом|д\.)\s*$/i, '');
  s = s.replace(/\s+/g, ' ').trim();
  s = s.replace(/(^|\s)ул\.?\s+(?=(шоссе|пр-кт|проспект|пер|наб|бул|пл|тракт|туп|проезд))/i, '');
  s = s.replace(/^мкр\.?\s+/i, 'микрорайон ');
  for (const [re, rep] of TYPE) { if (re.test(s)) { s = s.replace(re, rep); break; } }
  return s.replace(/^,\s*/, '').replace(/\s+/g, ' ').trim();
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
      await new Promise(r => setTimeout(r, 2500));
    }
  }
  return null;
}

if (process.env.SELFTEST) {
  for (const s of ['ул. пр-кт уральский', 'ул. Северное, ш.', 'станция Старатель', 'Салда, пр-кт Ленина', 'пр-кт В.И. Ленина', 'ул. пр.Ильича']) {
    console.log(JSON.stringify(s), '->', JSON.stringify(normStreet(s, 'Нижний Тагил')));
  }
  process.exit(0);
}

const jobs = [];
for (const r of records) {
  if (!CITIES.includes(r.ckey)) continue;
  let street = r.street;
  let house = r.house;
  if (!house) {
    const m = street.match(/^(.*?)[,\s]+(\d+[0-9A-Za-zА-Яа-яЁё\/\-]*)$/);
    if (m && m[1].trim().length > 2) { street = m[1].trim(); house = m[2]; }
  }
  const key = `${r.ckey}|${r.street}|${r.house}`;
  if (cache[key] && cache[key].lat) continue;
  if (jobs.some(j => j.key === key)) continue;
  jobs.push({ key, city: r.city, street, house });
}
console.log('cities:', CITIES.length, 'addresses to geocode:', jobs.length);

let done = 0, fixed = 0;
for (const job of jobs) {
  const street = normStreet(job.street, job.city);
  const house = /^[0-9]/.test(job.house) ? job.house : '';
  const tries = [];
  const bare = street.replace(/^(улица|проспект|переулок|бульвар|набережная|шоссе|площадь|тупик|проезд|микрорайон)\s+/i, '');
  if (street) {
    if (house) tries.push(`${job.city}, ${street}, ${house}`);
    tries.push(`${job.city}, ${street}`);
    if (bare && bare !== street) {
      if (house) tries.push(`${job.city}, ${bare}, ${house}`);
      tries.push(`${job.city}, ${bare}`);
    }
  }
  if (job.house && /^\d/.test(job.house) && /^[0-9]/.test(job.house) === false) tries.push(`${job.city}, ${job.house}`);

  let hit = null;
  for (const q of tries) {
    const res = await geocode(q);
    if (res && res.length) { hit = res[0]; break; }
  }
  if (hit) {
    const t = hit.addresstype || hit.type || '';
    const precision = ['building', 'house', 'apartments', 'residential'].includes(t) ? 'house' : 'approx';
    cache[job.key] = { lat: +hit.lat, lon: +hit.lon, precision, display: hit.display_name };
    fixed++;
  } else {
    cache[job.key] = { error: 'not found' };
  }
  done++;
  if (done % 10 === 0 || done === jobs.length) {
    fs.writeFileSync(OUT, JSON.stringify(cache), 'utf8');
    console.log(`${done}/${jobs.length} — ${job.city}, ${street} ${job.house} => ${hit ? 'ok' : 'miss'} (всего ok ${fixed})`);
  }
}
fs.writeFileSync(OUT, JSON.stringify(cache), 'utf8');
console.log('DONE', fixed, 'of', jobs.length);







