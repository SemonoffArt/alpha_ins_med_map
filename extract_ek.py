# -*- coding: utf-8 -*-
"""Extract Yekaterinburg clinics from the workbook into a clean JSON dataset."""
import json, re

with open("dump.json", encoding="utf-8") as f:
    rows = json.load(f)["data"]["Лист1"]
body = rows[1:]

STREET_TYPES = ("ул", "пер", "пр", "пр-кт", "просп", "бул", "б-р", "наб", "ш", "пл", "тракт",
                "туп", "проезд", "км", "мкр", "мкрн", "с", "п", "ст")

def clean(s):
    s = (s or "").replace("\u000b", " ").replace("_x000D_", "").replace("\n", " ")
    s = re.sub(r"\s+", " ", s).strip()
    return s

def is_ek(r):
    # "Екатеринбур" also catches the typo "Екатеринбур" (missing final «г») in the source table
    return "екатеринбур" in ((r[1] or "") + " " + (r[5] or "")).lower()

def tail(addr):
    """Everything after the city, with street-name commas preserved."""
    a = clean(addr).strip(",")
    a = re.sub(r"^\d{6}\s*,?\s*", "", a)
    parts = [p.strip(" .") for p in a.split(",") if p.strip()]
    # drop region / city / district parts
    keep, skipped_city = [], False
    for p in parts:
        pl = p.lower()
        if "обл" in pl or "район" in pl or "р-н" in pl:
            continue
        if "екатеринбург" in pl:
            skipped_city = True
            continue
        if not skipped_city and (re.match(r"^г[\s.]", pl) or pl in ("г", "город")):
            continue
        keep.append(p)
    # merge comma-split street names: a piece with no house marker and no leading type
    # belongs to the previous piece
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

def parse(short):
    """Return (street, house, extra) from a short address."""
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

records, seen = [], set()
for r in body:
    if not is_ek(r):
        continue
    access, city = clean(r[0]), clean(r[1])
    legal, brand = clean(r[2]), clean(r[3])
    legal_addr, fact = clean(r[4]), clean(r[5])
    risks = clean(r[6])
    key = (legal.lower(), brand.lower(), fact.lower())
    if key in seen:
        continue
    seen.add(key)
    short = tail(fact)
    street, house, extra = parse(short)
    records.append({
        "id": len(records) + 1,
        "access": access,
        "city": city,
        "legal": "" if legal in ("-", "") else legal,
        "brand": "" if brand in ("-", "") else brand,
        "legal_addr": "" if legal_addr in ("-", "") else legal_addr,
        "address": fact,
        "short_address": short,
        "street": street,
        "house": house,
        "extra": extra,
        "risks": risks,
    })

print("records:", len(records))
keys = sorted(set((r["street"], r["house"]) for r in records))
print("unique street+house:", len(keys))
with open("ek_records.json", "w", encoding="utf-8") as f:
    json.dump(records, f, ensure_ascii=False, indent=1)

print("\nno house:", [r["short_address"] for r in records if not r["house"]])
print("\nstreet samples:")
for r in records[:8]:
    print(f'  {r["street"]!r:45} | {r["house"]!r:8} | {r["extra"]!r}')
print("\nstreets with comma:", sorted({r["street"] for r in records if "," in r["street"]}))
