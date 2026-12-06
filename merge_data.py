# -*- coding: utf-8 -*-
"""Merge geocoded coordinates with clinic records -> ek_clinics_map/data.js"""
import json, re, os
from collections import defaultdict, Counter

recs = json.load(open("ek_records.json", encoding="utf-8"))
geo = json.load(open("geo_cache.json", encoding="utf-8"))

def pretty_addr(fact):
    a = re.sub(r"\s+", " ", fact or "").strip().strip(",")
    a = re.sub(r"^\d{6}\s*,?\s*", "", a)
    a = re.sub(r"^обл\.?\s*Свердловская\s*,\s*", "", a, flags=re.I)
    a = re.sub(r"^г\.?\s*Екатеринбург\s*,\s*", "", a, flags=re.I)
    a = a.strip(" ,")
    return a

def codes(risks):
    out = []
    for part in re.split(r"[,;/]", risks or ""):
        p = part.strip()
        if p and p != "-" and p.lower() not in out:
            out.append(p.lower())
    return out

def key(r):
    return f'{r["street"]}|{r["house"]}'

groups = defaultdict(list)
for r in recs:
    groups[key(r)].append(r)

points = []
missing = []
for k, rs in groups.items():
    g = geo.get(k) or {}
    if not g.get("lat"):
        missing.append(k)
        continue
    # shortest, most human address for the popup
    addrs = Counter(pretty_addr(r["address"]) for r in rs)
    disp = min(addrs, key=lambda a: (len(a), -addrs[a]))
    p = {
        "id": "p" + str(len(points) + 1),
        "lat": round(g["lat"], 6),
        "lon": round(g["lon"], 6),
        "address": disp,
        "short": rs[0]["short_address"],
        "precision": "house" if g.get("precision") == "house" else "approx",
        "clinics": [],
    }
    seen = set()
    for r in sorted(rs, key=lambda x: x["id"]):
        sig = (r["legal"].lower(), r["brand"].lower())
        if sig in seen:
            continue
        seen.add(sig)
        p["clinics"].append({
            "id": r["id"],
            "brand": r["brand"],
            "legal": r["legal"],
            "access": r["access"],
            "risks": r["risks"],
            "codes": codes(r["risks"]),
            "legalAddr": pretty_addr(r["legal_addr"]),
        })
    points.append(p)

points.sort(key=lambda p: p["short"])
for i, p in enumerate(points):
    p["id"] = "p" + str(i + 1)

total_clinics = sum(len(p["clinics"]) for p in points)
data = {
    "meta": {
        "generated": "2026-12-05",
        "source": "Клиники по программе.xlsx",
        "city": "Екатеринбург",
        "totalClinics": total_clinics,
        "totalPoints": len(points),
        "missing": len(missing),
    },
    "points": points,
}

os.makedirs("ek_clinics_map", exist_ok=True)
with open("ek_clinics_map/data.js", "w", encoding="utf-8") as f:
    f.write("/* Автоматически сгенерировано из «Клиники по программе.xlsx» */\n")
    f.write("window.CLINICS = ")
    json.dump(data, f, ensure_ascii=False, separators=(",", ":"))
    f.write(";\n")

print("points:", len(points), "clinics:", total_clinics, "missing:", len(missing))
if missing:
    print("MISSING:", missing[:30])
prec = Counter(p["precision"] for p in points)
print("precision:", prec)
print("\nsample:")
for p in points[:3]:
    print(" ", p["address"], "|", p["short"], "|", p["lat"], p["lon"], "|", len(p["clinics"]))
