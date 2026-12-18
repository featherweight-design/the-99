# Admin › Lore addendum R1 (2026-12-18): one board. exec'd by gen.py after year.py.
ADM = [
 ("M1", "<b>A Lore tab, last in the admin strip</b>, after Feedback. Same head, eyebrow and env chip as every admin page; the sub says what the tab is for."),
 ("M2", "<b>Coming up, by Monday.</b> The next five Mondays as rows, each a piece (title, state, arc · week · card · writer, a draft’s word count), an empty week an arc plans (<i>Nothing yet</i>, <i>Write it</i>), or a week off between arcs. A warning line above the page names the first Monday with nothing scheduled, so a gap shows before readers see it."),
 ("M3", "<b>Out, Arcs, Wizards story posts.</b> The last three pieces out (Edit opens them; Show all). Arcs as rows: name, kind, dates, how many are out. Story posts: new Magic Story posts the What’s new sitemap reader found (title, date, link, never the text), each with a set picker prefilled when the title names a set; matching is what puts the set’s story on its cards (C2). Phone stacks; desktop puts Arcs and posts in a right column."),
 ("M4", "<b>The piece editor</b>, laid out like a group’s page: the head turns into the piece (its title, <i>arc · week · Monday</i> as the sub, <i>‹ Lore</i> back). A <i>Write | Preview</i> switch; Preview draws the real reader page."),
 ("M5", "<b>Fields, top to bottom:</b> Arc and Week (selects; the Monday follows from them, 8 AM Central), Card (the printing whose art leads, Change opens card search), Title (70 characters), Hook, Writer (the byline), Story (a plain text box, a blank line starts a paragraph, word count and read time over it), The art, Wizards sources (Read or Listen rows, <i>Add from story posts</i> or <i>Add a link</i>)."),
 ("M6", "<b>Before it goes out</b>: title, hook, card, story, writer, at least one Wizards source. Schedule stays unavailable (0.5 dim, reason line under it) until all six are done and nothing is unsaved."),
 ("M7", "<b>Saving follows the group editor</b>: a <i>Not saved</i> bar with Undo and Save draft (Save once it is out). Both are Waits presses (busy edge, errors in the bar)."),
 ("M8", "<b>Schedule box by state.</b> Draft: <i>Schedule for Mon {date}</i>. Scheduled: says when it goes out, by itself, with Unschedule. Out: a save changes it for readers straight away. Only a draft can be deleted (danger text at the foot)."),
]
ADMQ = [
 ("Q6", "Who can schedule: admins only (drawn), or give the writer an account that can write drafts but not schedule? <b>Rec: admins only at launch</b>; the writer sends text and you paste it, which keeps writer access out of the admin build."),
 ("Q7", "Story length: no hard limit, a guide in the hint (the R4 sample is about 160 words). <b>Rec: no limit, count shown</b>; agree a range with the writer."),
 ("Q8", "Goes out Mondays at 8 AM Central for everyone (drawn), or each reader’s own Monday morning? <b>Rec: one time</b>, simpler and the feed already orders by time."),
]
b = head("Admin › Lore, addendum R1", "The page that wasn’t drawn in R4: where a piece is pasted, previewed and scheduled. Rendered from current main (048d2b7) with the proposal applied; it follows the shipped Groups list and group editor. The mock’s today is Wed Apr 7, 2027, mid Back to Strixhaven. Titles, Robin Hale, story text and the three story posts are stand-ins.")
b += row(panel("The list", calls(ADM[:3])), panel("The editor", calls(ADM[3:])), gap=28)
b += h2("Open questions (drawn with the recommendation)")
b += calls(ADMQ)
b += row(f("la-list-1300", "Lore tab, desktop", "Gap warning, Coming up, Out; Arcs and story posts on the right.", "M1 M2 M3", show=1300), f("la-list-390", "Lore tab, phone", "", "M2 M3", show=390), gap=60)
b += row(f("la-draft-1300", "A draft, desktop", "Story changed and not saved; no source yet, so Schedule waits.", "M4 M5 M6 M7", show=1300), f("la-draft-390", "A draft, phone", "Checklist and Schedule after the fields.", "M5 M6", show=390), gap=60)
b += row(f("la-sched-1300", "Scheduled, desktop", "Goes out by itself; Unschedule.", "M8", show=1300), f("la-sched-390", "Scheduled, phone", "", "M8", show=390), gap=60)
b += row(f("la-preview-1300", "Preview, a piece that is out", "The reader page inside the editor.", "M4 M8", show=1300), f("la-preview-390", "Preview, phone", "", "M4", show=390), gap=60)
ADMB = page("Admin › Lore", 2060, ADM_H, b)
