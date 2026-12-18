import { writeFileSync } from "node:fs";
import { shell } from "./shell";
import { AdminHead } from "../src/components/admin/admin-head";
import { LoreList, LoreEditor } from "../src/components/admin/lore-admin";
import { ROOTHA } from "../src/lib/lore/sample";
import type { LoreDraft, LoreSlot } from "../src/lib/admin/lore";
const G = globalThis as any;
const out = (n: string, h: string) => writeFileSync(`dz/frames/${n}.html`, h);

// Today in the mock: Wed Apr 7, 2027. Into Nauctis is out (Feb 15–Mar 15); Back to Strixhaven started Mar 29.
const STX = "Back to Strixhaven";
const slots: LoreSlot[] = [
  { kind: "piece", id: "p-dina", monday: "Apr 12", state: "scheduled", title: "Dina’s bog is blooming again", arc: STX, week: 3, weeks: 5, card: "Dina, Essence Brewer", writer: "Robin Hale", words: 512 },
  { kind: "piece", id: "p-zimone", monday: "Apr 19", state: "draft", title: "Zimone is still asking", arc: STX, week: 4, weeks: 5, card: "Zimone, Infinite Analyst", writer: "Robin Hale", words: 115 },
  { kind: "empty", monday: "Apr 26", arc: STX, week: 5, weeks: 5 },
  { kind: "off", monday: "May 3" },
  { kind: "empty", monday: "May 10", arc: "Kamigawa: Titanbreach", week: 1, weeks: 6 },
];
const outRows = [
  { id: "p-killian", date: "Apr 5", title: "Killian has a lesson plan", arc: STX, week: 2, weeks: 5, writer: "Robin Hale" },
  { id: "p-rootha", date: "Mar 29", title: ROOTHA.title, arc: STX, week: 1, weeks: 5, writer: "Robin Hale" },
  { id: "p-n5", date: "Mar 15", title: "Into Nauctis, week 5 (stand-in)", arc: "Into Nauctis", week: 5, weeks: 5, writer: "Robin Hale" },
];
const arcs = [
  { id: "a1", name: "Into Nauctis", kind: "set" as const, span: "Feb 15–Mar 15", out: 5, weeks: 5 },
  { id: "a2", name: STX, kind: "character" as const, span: "Mar 29–Apr 26", out: 2, weeks: 5 },
  { id: "a3", name: "Kamigawa: Titanbreach", kind: "set" as const, span: "May 10–Jun 14", out: 0, weeks: 6 },
  { id: "a4", name: "The artist you play most", kind: "artist" as const, span: "Jun 28–Jul 19", out: 0, weeks: 4 },
];
const posts = [
  { id: "s1", title: "Kamigawa: Titanbreach | Episode 1 (stand-in)", date: "Apr 6, 2027", url: "https://magic.wizards.com/en/news/magic-story", guess: "Kamigawa: Titanbreach" },
  { id: "s2", title: "Planeswalker’s Guide to Kamigawa: Titanbreach (stand-in)", date: "Apr 1, 2027", url: "https://magic.wizards.com/en/news/magic-story", guess: "Kamigawa: Titanbreach" },
  { id: "s3", title: "Tales of the Multiverse (stand-in)", date: "Mar 30, 2027", url: "https://magic.wizards.com/en/news/magic-story", guess: null },
];
const sets = ["Kamigawa: Titanbreach", "Marvel: Darkhold Destiny", "Nauctis: The Sunken Realm", "Secrets of Strixhaven"];
const pieces = [
  { id: "p-zimone", title: "Zimone is still asking", meta: `${STX} · Week 4 of 5 · Mon Apr 19` },
  { id: "p-rootha", title: ROOTHA.title, meta: `${STX} · Week 1 of 5 · out Mar 29` },
];
const S = ROOTHA.sources.map((s) => ({ title: s.title, by: `${s.by} · ${s.date}`, url: s.url, kind: s.kind }));

const zimone: LoreDraft = {
  id: "p-zimone", state: "draft", arc: STX, week: 4, weeks: 5, monday: "Apr 19", outOn: null,
  card: { name: "Zimone, Infinite Analyst", set: "Secrets of Strixhaven Commander", number: "10", image: "art/c-zimone.jpg", artist: "Carly Milligan" },
  title: "Zimone is still asking", hook: "The Quandrix student who questioned everything in 2021 is back with more questions.", writer: "Robin Hale",
  story: [
    "Stand-in draft text for the mock. Our writer replaces every line of it.",
    "Zimone first appeared in 2021’s Strixhaven as Zimone, Quandrix Prodigy, a student of Quandrix, the college that studies the patterns of nature through mathematics. Her card asked players to count their lands and grow from there.",
    "Secrets of Strixhaven brings her back as Zimone, Infinite Analyst, painted by Carly Milligan. Where she has got to, and what she is still trying to work out, is the thread this week follows through Wizards’ story.",
    "Notes to self: check the Planeswalker’s Guide for what Quandrix is studying this year; one line quoted from episode three at most, credited; end on the card’s play pattern.",
  ].join("\n\n"),
  art: "Carly Milligan paints Zimone among floating fractal shapes, the green and blue of Quandrix.",
  sources: [],
};
const rootha: LoreDraft = {
  id: "p-rootha", state: "published", arc: STX, week: 1, weeks: 5, monday: "Mar 29", outOn: "Mar 29",
  card: { name: ROOTHA.card.name, set: ROOTHA.card.set, number: ROOTHA.card.number, image: ROOTHA.card.image, artist: ROOTHA.card.artist },
  title: ROOTHA.title, hook: ROOTHA.hook, writer: ROOTHA.writer, story: ROOTHA.body.join("\n\n"), art: ROOTHA.art.text, sources: S,
};
const dates = ["Mar 29", "Apr 5", "Apr 12", "Apr 19", "Apr 26"];
const preview = { ...ROOTHA, date: "Monday, March 29", readMinutes: 1, owned: null, arc: { ...ROOTHA.arc, parts: ROOTHA.arc.parts.map((p, i) => ({ ...p, date: dates[i] })) } };
const arcNames = arcs.map((a) => a.name);

const page = (path: string, body: any) =>
  shell(<div className="flex min-w-0 flex-1 flex-col"><AdminHead env="production" pieces={pieces} />{body}</div>, path);

G.__ADMIN = true;
for (const vw of [390, 1300]) {
  G.__VW = vw;
  out(`al-list-${vw}`, page("/admin/lore", <LoreList slots={slots} out={outRows} outTotal={7} arcs={arcs} arcTotal={8} posts={posts} sets={sets} />));
  out(`al-draft-${vw}`, page("/admin/lore/p-zimone", <LoreEditor draft={zimone} dirty={["Story"]} preview={preview} arcs={arcNames} />));
  out(`al-preview-${vw}`, page("/admin/lore/p-rootha", <LoreEditor draft={rootha} dirty={[]} initialTab="preview" preview={preview} arcs={arcNames} />));
  out(`al-sched-${vw}`, page("/admin/lore/p-zimone", <LoreEditor draft={{ ...zimone, state: "scheduled", story: rootha.story, sources: [S[0], S[1]] }} dirty={[]} preview={preview} arcs={arcNames} />));
}
console.log("ok");
