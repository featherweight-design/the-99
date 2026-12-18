# R2 Year board: the 2027 arc plan. exec'd from gen.py (uses page, head, h2, rule, panel, calls, A).
import datetime as _dt
KIND = {"set": ("Set story", "#E8A25C"), "artist": ("Artist", "#8FB3E8"), "char": ("Character", "#B49AE0"), "theme": ("Theme", "#7FC8A9")}
ARCS = [  # (start Monday, weeks, kind, name, what, why then)
 ("2027-02-15", 5, "set", "Into Nauctis", "The new plane’s legends in the order Wizards’ story meets them. Week 1 opens with the plane itself.", "Launch arc, 10 days after Nauctis (Feb 5): Wizards’ story is out, so the writer retells it rather than chasing it."),
 ("2027-03-29", 5, "char", "Back to Strixhaven", "The five Secrets of Strixhaven Commander legends, students in 2021’s Strixhaven. One college a week.", "Evergreen; covers Marvel (Apr 9, Universes Beyond, no story arc)."),
 ("2027-05-10", 6, "set", "Kamigawa: Titanbreach", "Week 1 a Neon Dynasty recap (2022), then the new set’s legends.", "Kamigawa: Titanbreach, Jun 4."),
 ("2027-06-28", 4, "artist", "The artist you play most", "The artist with the most cards across The 99’s decks, picked from our own data.", "Summer gap; a pick only this app can make."),
 ("2027-08-02", 5, "char", "Teferi and Zhalfir", "Teferi through his printings, and the homeland he phased out of Dominaria and that came back in 2023.", "Sets up Zhalfir."),
 ("2027-09-06", 6, "set", "Zhalfir", "The set’s legends in story order.", "Zhalfir, Oct 1."),
 ("2027-10-25", 4, "theme", "The commanders you led", "The four legends most led on The 99 this year, one a week.", "End of year; readers see their own picks."),
 ("2027-11-22", 4, "char", "2027 in four legends", "One face from each 2027 story arc, where they ended up.", "A look back before the holidays."),
]
PHASE = [  # weeks before launch: what ships without the writer
 ("2027-01-04", 2, "Release 1 · no writer", "Card lines: flavor text, Art by, set story links"),
 ("2027-01-18", 2, "Release 2 · dark", "/lore, Admin › Lore, feed kind behind a flag"),
 ("2027-02-01", 2, "Writer drafts Nauctis", "Story out Feb 5; weeks 1–2 written and previewed"),
]
RELEASES = {"2027-02-05": "Nauctis: The Sunken Realm", "2027-04-09": "Marvel: Darkhold Destiny (UB)", "2027-06-04": "Kamigawa: Titanbreach", "2027-10-01": "Zhalfir"}
D = _dt.date.fromisoformat
wk = {}
for st, n, kind, name, *_ in ARCS:
    for i in range(n): wk[D(st) + _dt.timedelta(weeks=i)] = (kind, name, i + 1, n)
rel = {}
for d, nm in RELEASES.items():
    dd = D(d); rel[dd - _dt.timedelta(days=dd.weekday())] = (dd, nm)
mondays = [D("2027-01-04") + _dt.timedelta(weeks=i) for i in range(52)]
ph = {}
for st, n, lab, txt in PHASE:
    for i in range(n): ph[D(st) + _dt.timedelta(weeks=i)] = (lab, txt)
months = {}
for m in mondays: months.setdefault((m.year, m.month), []).append(m)
def cell(m):
    k = wk.get(m)
    pin = ""
    if m in rel:
        dd, nm = rel[m]
        pin = f'<p style="margin:6px 0 0;font:600 11px \'IBM Plex Mono\',monospace;color:#E6E8F0">◆ {nm} · {dd.strftime("%b")} {dd.day}</p>'
    if not k and m in ph:
        lab, txt = ph[m]
        return f'<div style="width:340px;flex:none;box-sizing:border-box;min-height:92px;padding:10px 12px;border:1px solid #3A3F4D;border-radius:10px;background:#161922"><p style="margin:0;font:500 12px \'IBM Plex Mono\',monospace;color:#959AAD">Mon {m.day} · {lab}</p><p style="margin:4px 0 0;font-size:13px;line-height:1.45;color:#C9CDDA">{txt}</p>{pin}</div>'
    if not k:
        return f'<div style="width:340px;flex:none;box-sizing:border-box;min-height:92px;padding:10px 12px;border:1px solid #1C1F28;border-radius:10px"><p style="margin:0;font:500 12px \'IBM Plex Mono\',monospace;color:#6B7083">Mon {m.day} · Off</p>{pin}</div>'
    kind, name, i, n = k; lab, col = KIND[kind]
    return f'''<div style="width:340px;flex:none;box-sizing:border-box;min-height:92px;padding:10px 12px;border:1px solid {col}55;border-left:4px solid {col};border-radius:10px;background:#11131A">
<p style="margin:0;font:500 12px 'IBM Plex Mono',monospace;color:#959AAD">Mon {m.day} · Week {i} of {n}</p>
<p style="margin:4px 0 0;font:600 14px 'IBM Plex Sans',sans-serif;color:#E6E8F0">{name}</p>
<p style="margin:2px 0 0;font:500 11px 'IBM Plex Mono',monospace;letter-spacing:.06em;color:{col}">{lab.upper()}</p>{pin}</div>'''
grid = ""
for (y, mo), ms in months.items():
    grid += f'<div style="display:flex;gap:12px;align-items:stretch"><p style="margin:0;width:110px;flex:none;padding-top:10px;font:600 15px \'IBM Plex Sans\',sans-serif;color:#E6E8F0">{_dt.date(y, mo, 1).strftime("%b %Y")}</p>' + "".join(cell(m) for m in ms) + "</div>"
legend = " ".join(f'<span style="display:inline-flex;align-items:center;gap:7px;margin-right:22px;font-size:14px;color:#C9CDDA"><span style="width:14px;height:14px;border-radius:3px;background:{c}"></span>{l}</span>' for l, c in KIND.values()) + '<span style="font-size:14px;color:#C9CDDA">◆ release day</span>'
def arcrow(a):
    st, n, kind, name, what, why = a; lab, col = KIND[kind]; s = D(st); e = s + _dt.timedelta(weeks=n - 1)
    return f'''<tr><td style="padding:10px 14px 10px 0;border-top:1px solid #262A35;white-space:nowrap;font:500 13px 'IBM Plex Mono',monospace;color:#959AAD">{s.strftime("%b")} {s.day} – {e.strftime("%b")} {e.day}</td>
<td style="padding:10px 14px;border-top:1px solid #262A35;font:600 12px 'IBM Plex Mono',monospace;color:{col};white-space:nowrap">{lab.upper()}</td>
<td style="padding:10px 14px;border-top:1px solid #262A35;font-size:14px;font-weight:600;color:#E6E8F0;white-space:nowrap">{name} · {n} wks</td>
<td style="padding:10px 14px;border-top:1px solid #262A35;font-size:14px;line-height:1.5;color:#C9CDDA">{what}</td>
<td style="padding:10px 0 10px 14px;border-top:1px solid #262A35;font-size:14px;line-height:1.5;color:#959AAD">{why}</td></tr>'''
YR = [
 ("Y0", "<b>R4: launch with Nauctis, Mon Feb 15.</b> The writer starts about a month into 2027 and reads Wizards’ Nauctis story as it comes out (set Feb 5); he needs weeks 1–2 written before launch, then stays two weeks ahead. To make that, Release 2 (/lore, Admin › Lore, feed kind behind a flag) moves up to late January and Release 1 (card lines, C1 C2) to early January. If he starts late, the arc slides a week or two: a story arc after release still works. Dragons across the planes and Swanland’s Founders drop for now."),
 ("Y1", "<b>Set story arcs follow the in-universe sets</b>: Nauctis (Feb 5, launch arc), Kamigawa: Titanbreach (Jun 4), Zhalfir (Oct 1). Each starts when Wizards’ story and previews start, runs past release day, and moves if Wizards’ story moves. Universes Beyond (Marvel, Apr 9, and any others) gets no story arc (P4)."),
 ("Y2", "<b>Artist, character and theme arcs fill the gaps</b>, written ahead, so the writer always has a buffer. Two of them are picked from The 99’s own data (the artist and the commanders you play most)."),
 ("Y3", "<b>A week off between arcs</b>, and over the holidays: about 39 pieces from February to December, roughly one a week for one writer. Off weeks show nothing new on Home; /lore keeps the archive."),
]
b = head("Year: 2027 arc plan", "Eight arcs from Feb 15, one piece every Monday, built around the in-universe releases; January and February ship what needs no writer. 2027 dates are from a fan release calendar (Draftsim), not Wizards; arcs after summer are a plan, not a promise. Arc names here are working titles for the writer.")
b += row(panel("How the year is built", calls(YR)), gap=28)
b += f'<div>{legend}</div>'
b += f'<div style="display:flex;flex-direction:column;gap:12px">{grid}</div>'
b += h2("The arcs")
b += f'<table style="border-collapse:collapse;width:100%">{"".join(arcrow(a) for a in ARCS)}</table>'
YEAR_H = 2400
YEARB = page("Year", 2060, YEAR_H, b)
