# -*- coding: utf-8 -*-
"""Extract ALL clinics from the workbook: settlement, addresses, access, risk codes."""
import json, re
from collections import Counter

body = json.load(open("dump.json", encoding="utf-8"))["data"]["Лист1"][1:]

STREET_TYPES = ("ул", "пер", "пр", "пр-кт", "просп", "бул", "б-р", "наб", "ш", "пл", "тракт",
                "туп", "проезд", "км", "мкр", "мкрн", "ст", "д")

def clean(s):
    s = (s or "").replace("\u000b", " ").replace("_x000D_", "").replace("\n", " ")
    s = s.replace("«", '"').replace("»", '"')
    return re.sub(r"\s+", " ", s).strip()

SETTLE_RE = re.compile(
    r"\b(?:рабочий посёлок|город|пгт\s*\.?|пос\s*\.?|рп\s*\.?|село|станица|деревня|хутор|"
    r"г\s*\.?|с\s*\.?|п\s*\.?|д\s*\.?|ст\s*\.?|аул|х\s*\.?)\s*"
    r"([А-ЯЁ][А-Яа-яЁё\-\s]{2,28}?)(?=,|\s+ул|\s+д\.|\s+пер|\s+пр|\s+наб|\s+ш\.|\s+пл|\s+мкр|\s+корп|$)",
)

ALIASES = {
    "санкт-петебург": "санкт-петербург",
    "санкт-петербур": "санкт-петербург",
    "санкт-петеробург": "санкт-петербург",
    "саннкт-петербург": "санкт-петербург",
    "краснояррск": "красноярск",
    "калга": "калуга",
}

REGION_WORDS = ("обл", "край", "респ", "район", "р-н", "казахстан", "московская", "федеральный")

def city_from_address(addr):
    a = clean(addr)
    for m in SETTLE_RE.finditer(a):
        cand = m.group(1).strip(" .,-")
        low = cand.lower()
        if any(t in low for t in ("ул", "обл", "район", "р-н", "дом", "кварт")):
            continue
        if len(cand) < 3:
            continue
        return cand
    return ""

def norm_key(name):
    k = clean(name).lower().replace("ё", "е")
    k = re.sub(r"^(г\.?|город|пгт\.?|пос\.?|рп\.?|с\.?|село|дер\.?|деревня|ст\.?|станица|аул)\s+", "", k)
    k = k.replace("  ", " ").strip(" .,-")
    return k

LOWER_WORDS = {"на", "и", "в", "во", "по", "под", "за", "при", "к", "о", "об", "от", "до", "у"}

def display(name):
    words = []
    in_paren = False
    for i, w in enumerate(clean(name).split(" ")):
        if not w:
            continue
        opens = w.startswith("(")
        closes = w.endswith(")")
        parts = []
        for j, p in enumerate(w.split("-")):
            lead = "(" if p.startswith("(") else ""
            tail_ = ")" if p.endswith(")") else ""
            core = p[len(lead):len(p) - len(tail_)] if tail_ else p[len(lead):]
            low = core.lower()
            if in_paren and not opens:
                word = low
            elif (i > 0 or j > 0) and low in LOWER_WORDS:
                word = low
            else:
                word = (core[:1].upper() + core[1:].lower()) if core else core
            parts.append(lead + word + tail_)
        words.append("-".join(parts))
        if opens:
            in_paren = True
        if closes:
            in_paren = False
    return " ".join(words)

def tail(addr):
    a = clean(addr).strip(",")
    a = re.sub(r"^\d{6}\s*,?\s*", "", a)
    parts = [p.strip(" .") for p in a.split(",") if p.strip()]
    keep, skipped = [], False
    for p in parts:
        pl = p.lower()
        if "обл" in pl or "район" in pl or "р-н" in pl:
            continue
        if re.match(r"^(г|город|пгт|пос|рп|с|село|дер|деревня|ст|станица|аул)[\s.]", pl) or pl in ("г", "город"):
            skipped = True
            continue
        keep.append(p)
    merged = []
    for p in keep:
        pl = p.lower()
        starts_type = any(pl == t or pl.startswith(t + " ") or pl.startswith(t + ".") for t in STREET_TYPES)
        has_digits = bool(re.search(r"\d", p))
        if merged and not starts_type and not has_digits:
            merged[-1] = merged[-1] + ", " + p
        else:
            merged.append(p)
    return ", ".join(merged)

def parse_addr(short):
    s = short
    extra = ""
    m = re.search(r",\s*(корп\.?|к\.|стр\.?|литер[а]?)\s*([^,]*)$", s, re.I)
    if not m:
        m2 = re.search(r",\s*(корп\.?|стр\.?)\s*([^,]*?),", s, re.I)
        if m2:
            extra = (m2.group(1) + " " + m2.group(2)).strip()
            s = (s[:m2.start()] + s[m2.end():]).strip(", ")
    else:
        extra = (m.group(1) + " " + m.group(2)).strip()
        s = s[:m.start()].strip(", ")
    street, house = s, ""
    hm = re.search(r",?\s*(?:д\.?|дом)\s*([0-9]+[0-9a-zA-Zа-яА-Я/\-]*)", s)
    if hm:
        street = s[:hm.start()].strip(", ")
        house = hm.group(1)
    else:
        sm = re.search(r",?\s*(?:стр\.?|с\.)\s*([0-9]+[0-9a-zA-Zа-яА-Я/\-]*)", s)
        if sm:
            street = s[:sm.start()].strip(", ")
            extra = "стр. " + sm.group(1)
    return street.strip(" ,"), house.strip(), extra.strip(" ,")

def pretty_addr(fact, city):
    a = clean(fact).strip().strip(",")
    a = re.sub(r"^\d{6}\s*,?\s*", "", a)
    a = re.sub(r"^обл\.?\s*[А-Яа-яЁё\-]+\s*,?\s*", "", a)
    a = re.sub(r"^(г\.?|город)\s*[А-Яа-яЁё\-\s]+?\s*,\s*", "", a)
    a = a.strip(" ,")
    return a or clean(fact)

def codes(risks):
    known = set("псгвэа")
    out = []
    for part in re.split(r"[,;/]", risks or ""):
        p = part.strip().lower()
        if not p or p == "-":
            continue
        # "пв", "псв" -> separate codes
        if len(p) > 1 and set(p) <= known:
            for ch in p:
                if ch not in out:
                    out.append(ch)
        elif p not in out:
            out.append(p)
    return out

records, seen = [], set()
no_city = 0
for r in body:
    access, city_raw = clean(r[0]), clean(r[1])
    legal, brand = clean(r[2]), clean(r[3])
    legal_addr, fact = clean(r[4]), clean(r[5])
    risks = clean(r[6])

    if not fact or fact == "-":
        continue

    key_raw = norm_key(city_raw)
    bad_city = (key_raw in ("", "-", "null", "none")
                or any(w in key_raw for w in REGION_WORDS))
    if "алматы" in key_raw:
        city_name = "Алматы"
    elif bad_city:
        city_name = (city_from_address(fact)
                     or city_from_address(legal_addr)
                     or "")
    else:
        city_name = city_raw
    if not city_name:
        no_city += 1
        city_name = "Не определён"
    ckey = norm_key(city_name)
    # Железногорск есть и в Красноярском крае, и в Курской области — разводим по регионам
    if ckey == "железногорск" and "курск" in fact.lower():
        city_name = "Железногорск (Курская область)"
        ckey = "железногорск (курская область)"
    ckey = ALIASES.get(ckey, ckey)
    if ckey != norm_key(city_name):
        city_name = display(ckey)

    short = tail(fact)
    street, house, extra = parse_addr(short)
    sig = (legal.lower(), brand.lower(), fact.lower(), ckey)
    if sig in seen:
        continue
    seen.add(sig)
    records.append({
        "id": len(records) + 1,
        "city": display(city_name),
        "ckey": ckey,
        "access": access,
        "legal": "" if legal in ("-", "") else legal,
        "brand": "" if brand in ("-", "") else brand,
        "address": pretty_addr(fact, city_name),
        "short": short,
        "street": street,
        "house": house,
        "extra": extra,
        "risks": risks,
        "codes": codes(risks),
    })

print("records:", len(records), "| without city:", no_city)
c = Counter(r["ckey"] for r in records)
print("unique settlements:", len(c))
print("top 20:", c.most_common(20))
print("singletons:", sum(1 for v in c.values() if v == 1))
print("\nsample:")
for r in records[:3]:
    print(" ", r["city"], "|", r["brand"], "|", r["short"], "|", r["codes"])
json.dump(records, open("all_records.json", "w", encoding="utf-8"), ensure_ascii=False)
json.dump(sorted(c.keys()), open("city_keys.json", "w", encoding="utf-8"), ensure_ascii=False, indent=0)
print("\ncities with smallest counts:", sorted(c.items(), key=lambda x: x[1])[:10])



