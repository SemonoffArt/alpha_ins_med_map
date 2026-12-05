# -*- coding: utf-8 -*-
"""Manual fixes for addresses that the geocoder could not resolve from the source spelling."""
import json

CACHE = "geo_cache.json"
cache = json.load(open(CACHE, encoding="utf-8"))

PATCH = {
    # "пр-кт" typo written as "ул. пр-кт"
    "ул. пр-кт Космонавтов|47": (56.9035381, 60.6125749, "house", "проспект Космонавтов, 47"),
    # source spelling "Кировоградская" is a typo for "Кировградская улица" (Уралмаш)
    "ул. Кировоградская|20": (56.8898583, 60.6005370, "house", "Кировградская улица, 20"),
    "ул. Кировоградская|12": (56.8894088, 60.6017051, "house", "Кировградская улица, 12"),
    # suburban village Садовый: only the street is mapped
    "пос. Садовый, ул. Верстовая|2": (56.9568391, 60.6794852, "street", "Верстовая улица, пос. Садовый"),
}

for k, (lat, lon, prec, disp) in PATCH.items():
    cache[k] = {"lat": lat, "lon": lon, "display": disp + ", Екатеринбург", "precision": prec, "query": "manual"}

json.dump(cache, open(CACHE, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
bad = [k for k, v in cache.items() if not v.get("lat")]
print("patched:", len(PATCH), "still missing:", bad)
