/**
 * The weekly AI model check's rules (`.github/workflows/model-watch.yml`, `docs/agents/model-updates.md`). Pure: the
 * script fetches Anthropic's model list and hands it in. It notices and reports. It never calls a model to write
 * anything, and never changes which model a tool uses.
 */
import { MODEL_ROWS } from "../../src/lib/admin/models";
import { NOTE_MODEL } from "../../src/lib/guided/note-prompt";
import { READ_MODEL, V2_DEFAULT_MODELS } from "../../src/lib/guided/v2/run";
import { LOOK_MODEL } from "../../src/lib/tuning/second-look";
import { WHY_MODEL } from "../../src/lib/tuning/v2/why";
import { WORDS_MODEL } from "../../src/lib/words/prompt";
import { UPGRADE_MODEL } from "../../src/lib/precons/upgrade/constants";
import { READ_MODEL as STAND_INS_MODEL } from "../../src/lib/swaps/read-prompt";
import { DEFAULT_JUDGED_MODEL } from "./judged-labels-build";

export type Use = { tool: string; model: string };

const ROW_NAMES: Record<(typeof MODEL_ROWS)[number]["key"], string> = {
  overview8: "Overview",
  tuning: "Suggested changes",
  cuts: "Proposed cuts",
  shortlist: "Help me choose, shortlist",
  judgement: "Help me choose, judgment",
  fitsRead: "Fits check",
  fitsCut: "Find a deck, included cut",
  labels: "Card labels",
  prose: "Commander write-ups",
  preconOverview: "Precon Overviews",
};

/** Every model the app calls today, read from the constant the call itself uses. A new tool is
 *  added here by hand; `model-watch.test.mts` fails when a model id the app or a job names is not covered. */
export const MODELS_IN_USE: readonly Use[] = [
  ...MODEL_ROWS.map((r) => ({ tool: ROW_NAMES[r.key], model: r.model })),
  { tool: "Second look (Suggested changes and Proposed cuts)", model: LOOK_MODEL },
  { tool: "Suggested changes, reasons", model: WHY_MODEL },
  { tool: "Upgrade precon", model: UPGRADE_MODEL },
  { tool: "Guided build, commander read", model: READ_MODEL },
  { tool: "Guided build, draft", model: V2_DEFAULT_MODELS.draft },
  ...(V2_DEFAULT_MODELS.critic ? [{ tool: "Guided build, second look", model: V2_DEFAULT_MODELS.critic }] : []),
  { tool: "Guided build, player's note", model: NOTE_MODEL },
  { tool: "Find a deck", model: WORDS_MODEL },
  { tool: "Judged labels", model: DEFAULT_JUDGED_MODEL },
  { tool: "Cheaper stand-ins, the saved lists", model: STAND_INS_MODEL },
];

/** One entry of `GET /v1/models`, the fields the rules read. */
export type Listed = {
  id: string;
  display_name: string;
  created_at: string;
  line?: string | null;
  lifecycle?: string;
  retires_at?: string | null;
};

export type Finding = { title: string; body: string };

/** Lines we know the price tier of (Fable and Mythos cost more than anything we use). Any other line is worth one look at its price. */
const KNOWN_LINES = new Set(["haiku", "sonnet", "opus", "fable", "mythos"]);
const DAY = 86_400_000;
/** How far ahead a retirement is reported: time for a paid test, a decision and a release. */
export const RETIRE_NOTICE_DAYS = 120;
/** A new line is reported only while it is new, so an old model with no line never reads as news. */
export const NEW_LINE_DAYS = 60;

/** Our constants use the undated id, the list may carry the dated one (`claude-haiku-4-5-20251001`). */
export const listedFor = (id: string, list: readonly Listed[]) =>
  list.find((m) => m.id === id) ?? list.find((m) => m.id.replace(/-\d{8}$/, "") === id);

const active = (m: Listed) => (m.lifecycle ?? "active") === "active";
const day = (iso: string) => iso.slice(0, 10);
const bullets = (tools: readonly Use[]) => tools.map((u) => `- ${u.tool} (\`${u.model}\`)`).join("\n");
const STEPS = "What to do next: `docs/agents/model-updates.md`. Close this issue once it is decided; the check never reopens it.";

/**
 * What is worth telling Hugh. Titles are stable, because the workflow opens an issue only for a title it has never used:
 * one per new model and one per retiring model, however many weeks it stays true.
 */
export function findings(list: readonly Listed[], uses: readonly Use[], now: Date): Finding[] {
  if (!list.length) throw new Error("the model list came back empty");
  const out: Finding[] = [];
  const placed = uses.map((use) => ({ use, at: listedFor(use.model, list) }));

  const lines = [...new Set(placed.flatMap(({ at }) => (at?.line ? [at.line] : [])))].sort();
  for (const line of lines) {
    const newest = list.filter((m) => m.line === line && active(m)).sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at))[0];
    if (!newest) continue;
    const behind = placed.filter(({ at }) => at?.line === line && Date.parse(at.created_at) < Date.parse(newest.created_at)).map((p) => p.use);
    if (!behind.length) continue;
    out.push({
      title: `New AI model: ${newest.id}`,
      body: `${newest.display_name} (released ${day(newest.created_at)}) is newer than the model these tools use:\n\n${bullets(behind)}\n\nNothing has changed in the app. ${STEPS}`,
    });
  }

  for (const m of list) {
    if (!active(m) || (m.line && (KNOWN_LINES.has(m.line) || lines.includes(m.line)))) continue;
    if (uses.some((u) => listedFor(u.model, list) === m)) continue;
    if (now.getTime() - Date.parse(m.created_at) > NEW_LINE_DAYS * DAY) continue;
    out.push({
      title: `New AI model: ${m.id}`,
      body: `${m.display_name} (released ${day(m.created_at)}) is not in a line we use. Look at its price: it is worth a test only if it costs less than a model we use now.\n\n${STEPS}`,
    });
  }

  for (const model of [...new Set(uses.map((u) => u.model))].sort()) {
    const at = listedFor(model, list);
    const tools = bullets(uses.filter((u) => u.model === model));
    const soon = at?.retires_at && Date.parse(at.retires_at) - now.getTime() <= RETIRE_NOTICE_DAYS * DAY;
    if (at && active(at) && !soon) continue;
    const why = !at ? "is no longer in Anthropic's model list" : `is marked ${at.lifecycle ?? "active"}${at.retires_at ? ` and retires on ${day(at.retires_at)}` : ", with no retirement date yet"}`;
    out.push({ title: `AI model retiring: ${model}`, body: `\`${model}\` ${why}. These tools use it and need a replacement:\n\n${tools}\n\n${STEPS}` });
  }
  return out;
}

export function report(found: readonly Finding[], uses: readonly Use[], now: Date): string {
  const head = `## Weekly AI model check, ${now.toISOString().slice(0, 10)}\n\n`;
  const body = found.length ? found.map((f) => `### ${f.title}\n\n${f.body}`).join("\n\n") : "Nothing new, and nothing we use is retiring.";
  return `${head}${body}\n\n### Models in use\n\n${bullets(uses)}\n`;
}
