#!/usr/bin/env python3
"""Fetch equipment stats (weight, weapon requirements) into pages/<game>/stats.json.

Sources (this script never scrapes wikis; it takes bare numbers only):
  Elden Ring      eldenring.fanapis.com, armour/weapon/shield weights and weapon
                  requirements. Base game only, and some base-game armour is
                  missing. NOT licensed: the repo (deliton/eldenring-api) has no
                  licence and says its data is scraped. Used for facts only;
                  swap for a licensed source if one appears.
  Dark Souls III  oureuphoriant/DS3_Armor_Calc (MIT), armour weights. Cross-checked
                  against xor50/ds3-armor: 257 of 258 shared pieces agree exactly.
Pieces without data stay unknown until filled in by hand.

    python3 tools/fetch_stats.py

stats.json maps item name -> {"w": weight, "req": {"Str": 9, ...}}. Hand-entered
values can go in pages/<game>/stats-manual.json in the same shape; they win
over fetched ones.
"""
import json
import os
import re
import time
import urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
API = "https://eldenring.fanapis.com/api"


def norm(name):
    # Case and punctuation only; variants such as "(Altered)" stay distinct.
    return re.sub(r"[^a-z0-9()]", "", name.lower())


def fetch_all(kind):
    out, page = [], 0
    while True:
        req = urllib.request.Request(f"{API}/{kind}?limit=100&page={page}", headers={"User-Agent": "fashionsouls-stats/1.0"})
        with urllib.request.urlopen(req, timeout=30) as response:
            data = json.load(response)["data"]
        out += data
        if len(data) < 100:
            return out
        page += 1
        time.sleep(0.3)


def elden_ring():
    game = "eldenring"
    items = json.load(open(os.path.join(ROOT, "pages", game, "typed_items_for_web.json"), encoding="utf-8"))
    source = {}
    for kind in ("armors", "weapons", "shields"):
        for entry in fetch_all(kind):
            source[norm(entry["name"])] = entry

    # Typos in the source data, mapped to our names.
    aliases = {"godksin noble robe": "Godskin Noble Robe"}
    for wrong, right in aliases.items():
        if norm(wrong) in source:
            source.setdefault(norm(right), source[norm(wrong)])

    stats, matched = {}, {"armour": [0, 0], "weapons": [0, 0], "shields": [0, 0]}
    for item in items:
        group = "weapons" if item["type"] == "weapons" else "shields" if item["type"] == "shields" else "armour"
        matched[group][1] += 1
        entry = source.get(norm(item["name"]))
        if not entry or entry.get("weight") is None:
            continue
        matched[group][0] += 1
        record = {"w": round(float(entry["weight"]), 1)}
        req = {r["name"]: r["amount"] for r in entry.get("requiredAttributes") or [] if r.get("amount")}
        if req:
            record["req"] = req
        stats[item["name"]] = record

    write(game, "eldenring.fanapis.com", stats)
    for group, (hit, total) in matched.items():
        print(f"{game} {group}: {hit}/{total}")


def write(game, source, stats):
    manual_path = os.path.join(ROOT, "pages", game, "stats-manual.json")
    if os.path.exists(manual_path):
        stats.update(json.load(open(manual_path, encoding="utf-8")))
    path = os.path.join(ROOT, "pages", game, "stats.json")
    with open(path, "w", encoding="utf-8") as f:
        json.dump({"source": source, "stats": stats}, f, ensure_ascii=False, separators=(",", ":"), sort_keys=True)


def dark_souls_3():
    import csv
    import io

    game = "ds3"
    url = "https://raw.githubusercontent.com/oureuphoriant/DS3_Armor_Calc/master/DS3_Armor_Calc.csv"
    req = urllib.request.Request(url, headers={"User-Agent": "fashionsouls-stats/1.0"})
    with urllib.request.urlopen(req, timeout=30) as response:
        rows = list(csv.DictReader(io.StringIO(response.read().decode("utf-8"))))
    source = {norm(r["name"]): float(r["weight"]) for r in rows if (r.get("weight") or "").strip()}
    items = json.load(open(os.path.join(ROOT, "pages", game, "typed_items_for_web.json"), encoding="utf-8"))
    armour = [i for i in items if i["type"] in ("head", "chest", "hands", "legs")]
    stats = {i["name"]: {"w": round(source[norm(i["name"])], 1)} for i in armour if norm(i["name"]) in source}
    write(game, "DS3_Armor_Calc (MIT)", stats)
    print(f"{game} armour: {len(stats)}/{len(armour)}")


if __name__ == "__main__":
    elden_ring()
    dark_souls_3()
