#!/usr/bin/env python3
"""Pobiera ofertę studiów podyplomowych WI AGH i zapisuje ją jako data/offer-data.js.

Źródła:
  - https://sylabusy.agh.edu.pl  (plan studiów: przedmioty, godziny, ECTS, ścieżki)
  - https://podyplomowe.informatyka.agh.edu.pl  (opis, cena, tryb, terminy)
  - serwisy szkoleń WI / CTB / CDSI  (powiązane kursy)

Użycie:  python3 scripts/scrape.py [--year 22]
(tylko biblioteka standardowa; rok 22 = 2026/2027 w adresacji sylabusów)
"""
import html
import json
import re
import sys
import urllib.request
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
YEAR = sys.argv[sys.argv.index("--year") + 1] if "--year" in sys.argv else "22"
SYL = "https://sylabusy.agh.edu.pl"
POD = "https://podyplomowe.informatyka.agh.edu.pl"
COURSE_SITES = {
    "WI AGH – szkolenia": "https://szkolenia.informatyka.agh.edu.pl",
    "Centrum Technologii Bezpieczeństwa": "https://szkolenia.ctb.agh.edu.pl",
    "Centrum Doskonałości SI": "https://szkolenia.cdsi.agh.edu.pl",
}

# Powiązanie: id kierunku w sylabusach -> (krótki klucz, slugi ofert na podyplomowe.*)
PROGRAMS = {
    "173": ("ads", ["sp-adds-online2", "sp-adds-hybryda1"]),
    "308": ("ak", ["sp-ak"]),
    "343": ("coisk", ["COISK"]),
    "174": ("cwp", ["CWP1"]),
    "288": ("iissi", ["sp-iissi"]),
    "177": ("mwo", ["MWO-2"]),
    "269": ("padb", ["sp-padw"]),
    "348": ("plai", ["sp-plai"]),
    "179": ("sbd", ["sp-sbd"]),
    "175": ("erp", ["ERP-HANNA1", "ERP-SIP2", "ERP-BUSINES1"]),
    "349": ("sism", ["sism"]),
    "270": ("umad", ["UCZENIEMASZYNOWE1"]),
    "345": ("zzbp", ["sp-zzbp"]),
}


def get(url):
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 (offer-explorer)"})
    with urllib.request.urlopen(req, timeout=40) as r:
        return r.read().decode("utf-8", "replace")


def clean(s):
    s = re.sub(r"<[^>]+>", " ", s)
    s = html.unescape(s)
    return re.sub(r"\s+", " ", s).strip()


def hours_of(cell):
    cell = re.sub(r"<ul.*?</ul>", "", cell, flags=re.S)
    out = {}
    for k, v in re.findall(r"([A-ZŁŚŻŹĆa-ząęółśżźćń ]+):\s*(\d+)", clean(cell)):
        out[k.strip()] = out.get(k.strip(), 0) + int(v)
    return out


def parse_syllabus(pid):
    t = get(f"{SYL}/pl/1/2/{YEAR}/1/6/63/{pid}")
    name = ""
    m = re.search(r"<h1[^>]*>(.*?)</h1>", t, re.S)
    if m:
        name = clean(m.group(1)).replace("Kierunek ", "")
    desc = {}
    pdf = None
    dm = re.search(r'id="nav-tab-[^"]*-panel"[^>]*>(.*?)(?=<div class="tab-pane)', t, re.S)
    if dm:
        body = dm.group(1)
        parts = re.split(r"<p[^>]*>\s*<strong>(.*?)</strong>\s*</p>", body, flags=re.S)
        for i in range(1, len(parts), 2):
            k, v = clean(parts[i]), clean(parts[i + 1])
            if k and len(k) < 80:
                desc[k] = v
        pm = re.search(r'href="(/public/api/education-program-document/show/[^"]+)"', body)
        pdf = SYL + pm.group(1) if pm else None
    sems = []
    for tm in re.finditer(r"<table.*?</table>", t, re.S):
        tb = tm.group(0)
        capm = re.search(r"<caption>(.*?)</caption>", tb, re.S)
        cap = clean(capm.group(1)) if capm else ""
        rows, groups, cur = [], [], None
        for rm in re.finditer(r"<tr([^>]*)>(.*?)</tr>", tb, re.S):
            attrs, r = rm.group(1), rm.group(2)
            ingroup = "syl-grid-group" in attrs
            if "<th" in r or "Suma" in r:
                continue
            tds = re.findall(r"<td[^>]*>(.*?)</td>", r, re.S)
            btn = re.search(r'data-syllabus-id="([^"]+)"[^>]*>(.*?)</button>', r, re.S)
            if not btn:
                if len(tds) >= 5:
                    nm = clean(re.sub(r"<dl.*?</dl>", "", tds[0], flags=re.S))
                    g = {"name": nm, "obl": clean(tds[4]), "note": ""}
                    groups.append(g)
                    if "wybór" not in nm.lower():
                        cur = g
                elif tds and groups:
                    groups[-1]["note"] = clean(tds[0])
                continue
            if len(tds) < 5:
                continue
            ects = clean(tds[2])
            rows.append({
                "name": clean(btn.group(2)),
                "group": cur["name"] if (ingroup and cur) else None,
                "hours": hours_of(tds[1]),
                "remote": sum(int(x) for x in re.findall(r"Zajęcia zdalne:\s*(\d+)", clean(tds[1]))),
                "ects": float(ects.replace(",", ".")) if re.match(r"^[\d.,]+$", ects) else 0,
                "ver": clean(tds[3]),
                "obl": clean(tds[4]),
            })
        if rows:
            sems.append({"caption": cap, "subjects": rows,
                         "groups": [g for g in groups if "wybór" not in g["name"].lower()]})
    return name, desc, pdf, sems


SECTION_RX = r"(O STUDIACH|PARTNER(?:ZY| KIERUNKU)?|DO KOGO SKIEROWANE SĄ STUDIA\??|WYMAGANIA (?:OGÓLNE|WSTĘPNE)|ATUTY KIERUNKU|PROGRAM STUDIÓW|ORGANIZACJA STUDIÓW|WARUNKI UKOŃCZENIA STUDIÓW|KADRA|REKRUTACJA|OPŁATY)"


def parse_offer(slug):
    t = get(f"{POD}/oferta/{slug}/")
    t = re.sub(r"<script.*?</script>|<style.*?</style>", "", t, flags=re.S)
    x = clean(t)
    i = x.find("Zarejestruj się")
    x = x[i + 16:] if i >= 0 else x
    j = x.find("Kontakt O nas Deklaracja")
    x = x[:j] if j > 0 else x
    term = re.search(r"Trwają zapisy na termin:\s*([\d.]+\s*-\s*[\d.]+)", x)
    parts = re.split(SECTION_RX, x)
    sec = {}
    for k in range(1, len(parts) - 1, 2):
        key = parts[k].split()[0].lower()
        sec.setdefault(key, parts[k + 1].strip()[:2500])
    hours_total = re.search(r"Łączna liczba godzin\s*-?\s*(\d+)", x)
    return {"term": term.group(1) if term else None, "sections": sec,
            "hoursDeclared": int(hours_total.group(1)) if hours_total else None}


def main():
    pod = json.loads(get(f"{POD}/api/courses/search/?q="))["courses"]
    pod_by_slug = {c["url"].rstrip("/").split("/")[-1]: c for c in pod}
    programs = []
    for pid, (key, slugs) in PROGRAMS.items():
        print("·", key, pid, file=sys.stderr)
        name, desc, pdf, sems = parse_syllabus(pid)
        # Data Science: dwie identyczne tabele (online / hybryda) -> zostaw jedną
        if any("Ścieżka online" in s["caption"] for s in sems):
            sems = [s for s in sems if "hybrydowa" not in s["caption"]]
        offers = []
        for slug in slugs:
            c = pod_by_slug.get(slug, {})
            det = clean(c.get("details", ""))
            mode = re.search(r"Tryb zajęć:\s*([\w-]+)", det)
            form = re.search(r"Formuła zajęć:\s*(\w+)", det)
            o = parse_offer(slug)
            offers.append({
                "slug": slug, "name": re.sub(r"\s+", " ", c.get("name", slug)).strip(),
                "url": "https:" + c["url"] if c.get("url", "").startswith("//") else c.get("url"),
                "price": c.get("price"), "mode": mode.group(1) if mode else None,
                "formula": form.group(1) if form else None,
                "image": POD + c["image"] if c.get("image") else None, **o,
            })
        programs.append({"id": key, "sylId": pid, "name": name,
                         "sylUrl": f"{SYL}/pl/1/2/{YEAR}/1/6/63/{pid}", "pdf": pdf,
                         "sylDesc": desc, "semesters": sems, "offers": offers})
    courses = []
    for org, base in COURSE_SITES.items():
        try:
            for c in json.loads(get(f"{base}/api/courses/search/?q="))["courses"]:
                if c.get("published") is False:
                    continue
                url = c["url"]
                courses.append({"name": re.sub(r"\s+", " ", c["name"]).strip(), "org": org,
                                "url": "https:" + url if url.startswith("//") else url,
                                "price": c.get("price")})
        except Exception as e:  # serwis szkoleń bywa niedostępny – nie blokuj reszty
            print("! kursy", base, e, file=sys.stderr)
    data = {"generated": date.today().isoformat(), "programs": programs, "courses": courses}
    out = ROOT / "data" / "offer-data.js"
    out.parent.mkdir(exist_ok=True)
    out.write_text("// Wygenerowano: scripts/scrape.py — nie edytuj ręcznie\nwindow.OFFER = "
                   + json.dumps(data, ensure_ascii=False, indent=1) + ";\n", encoding="utf-8")
    print(f"Zapisano {out} ({len(programs)} kierunków, {len(courses)} kursów)", file=sys.stderr)


if __name__ == "__main__":
    main()
