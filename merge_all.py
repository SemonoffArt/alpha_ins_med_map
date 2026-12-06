# -*- coding: utf-8 -*-
"""Build ek_clinics_map/data.js from all workbook records + geocoded settlements/addresses."""
import json, os, math
from collections import defaultdict


def distance_km(lat1, lon1, lat2, lon2):
    r = 6371.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = p2 - p1
    dl = math.radians(lon2 - lon1)
    h = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.asin(math.sqrt(h))

records = json.load(open("all_records.json", encoding="utf-8"))
cities_geo = json.load(open("cities_geo.json", encoding="utf-8"))
city_addr = json.load(open("addr_cache.json", encoding="utf-8")) if os.path.exists("addr_cache.json") else {}
ekb_addr = json.load(open("geo_cache.json", encoding="utf-8")) if os.path.exists("geo_cache.json") else {}


def compact(r, with_addr=False):
    legal = r["legal"]
    brand = r["brand"]
    if legal and brand and legal.lower().replace("ё", "е") == brand.lower().replace("ё", "е"):
        legal = ""
    out = {
        "b": brand or legal,
        "l": legal,
        "ac": "g" if r["access"].lower().startswith("по") else "d",
        "k": ",".join(r["codes"]),
    }
    if with_addr:
        out["a"] = r["short"] or r["address"]
    return out


def house_coords(r):
    """(lat, lon, precision) for a record or None."""
    if r["ckey"] == "екатеринбург":
        g = ekb_addr.get(r["street"] + "|" + r["house"]) or {}
        if g.get("lat"):
            return g["lat"], g["lon"], "house" if g.get("precision") == "house" else "approx"
        return None
    g = city_addr.get(f'{r["ckey"]}|{r["street"]}|{r["house"]}') or {}
    if g.get("lat"):
        return g["lat"], g["lon"], g.get("precision", "approx")
    return None
by_key = defaultdict(list)
for r in records:
    by_key[r["ckey"]].append(r)

cities = []
skipped = []
for key, recs in by_key.items():
    g = cities_geo.get(key) or {}
    if not g.get("lat"):
        skipped.append({"key": key, "name": recs[0]["city"], "n": len(recs)})
        continue
    cities.append({
        "i": len(cities),
        "n": recs[0]["city"],
        "la": round(g["lat"], 5),
        "lo": round(g["lon"], 5),
        "c": len(recs),
        "key": key,
    })

cities.sort(key=lambda c: (-c["c"], c["n"]))
HOME_KEY = "екатеринбург"
# домашний город всегда первым в списке
cities.sort(key=lambda c: (0 if c["key"] == HOME_KEY else 1, -c["c"], c["n"]))
for idx, c in enumerate(cities):
    c["i"] = idx
index_by_key = {c["key"]: c["i"] for c in cities}

points = []
unplaced = 0
for key, recs in by_key.items():
    ci = index_by_key.get(key)
    if ci is None:
        continue
    city = cities[ci]

    groups = defaultdict(list)
    loose = []
    for r in recs:
        coords = house_coords(r)
        # guard against matches in a different region (same street name elsewhere)
        if coords and distance_km(city["la"], city["lo"], coords[0], coords[1]) > 70:
            coords = None
        if coords:
            groups[(round(coords[0], 5), round(coords[1], 5), coords[2])].append(r)
        else:
            loose.append(r)
            unplaced += 1

    for (lat, lon, prec), grs in groups.items():
        points.append({
            "i": len(points), "ci": ci, "la": lat, "lo": lon,
            "a": grs[0]["address"], "s": grs[0]["short"], "p": prec,
            "cl": [compact(r) for r in grs],
        })

    if loose:
        points.append({
            "i": len(points), "ci": ci, "la": city["la"], "lo": city["lo"],
            "a": city["n"], "s": city["n"], "p": "city",
            "cl": [compact(r, True) for r in loose],
        })

codes = defaultdict(int)
for r in records:
    for k in r["codes"]:
        codes[k] += 1
code_list = sorted(codes.items(), key=lambda x: -x[1])

total_clinics = sum(len(p["cl"]) for p in points)
house_points = sum(1 for p in points if p["p"] == "house")
meta = {
    "generated": "2026-12-05",
    "source": "Клиники по программе.xlsx",
    "homeCity": next((c["n"] for c in cities if c["key"] == HOME_KEY), ""),
    "totalClinics": total_clinics,
    "totalPoints": len(points),
    "totalCities": len(cities),
    "housePoints": house_points,
    "rowsInFile": 15845,
    "skippedCities": len(skipped),
    "skippedClinics": sum(s["n"] for s in skipped),
    "codes": [[k, v] for k, v in code_list],
}

data = {"meta": meta, "cities": cities, "points": points}
os.makedirs("ek_clinics_map", exist_ok=True)
with open("ek_clinics_map/data.js", "w", encoding="utf-8") as f:
    f.write("/* Сгенерировано из «Клиники по программе.xlsx» */\n")
    f.write("window.CLINICS = ")
    json.dump(data, f, ensure_ascii=False, separators=(",", ":"))
    f.write(";\n")

print("cities:", len(cities), "points:", len(points), "(house:", house_points, ") clinics:", total_clinics)
print("unplaced clinics (city-level):", unplaced, "| skipped cities:", len(skipped), "clinics:", meta["skippedClinics"])
print("data.js MB:", round(os.path.getsize("ek_clinics_map/data.js") / 1048576, 2))
