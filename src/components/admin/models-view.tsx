import type { JobValues } from "../../lib/admin/github-variables";
import { JOB_VARIABLES, type ModelRowDef } from "../../lib/admin/models";
import { adminCopy } from "../../lib/copy/admin";
import { Chip, prettyModel, SectionHead } from "./costs-detail";

// Background jobs under Money › Breakdown (admin redesign C3, C4, D5; it was the Models tab, STATES M1, M2). Player
// features already show their model in By feature, so this lists only the jobs the app runs on a schedule: one line
// each, its name, then chips for the model, Batch and the effort, and where its constant lives as one faint truncated
// line on a desktop (the whole path on hover). The job switches fold to one line with a link to GitHub. A server
// component: nothing here is pressed.

const copy = adminCopy.models;
const CARD = "overflow-hidden rounded-[12px] border border-solid border-[color:var(--border-strong)] bg-[color:var(--surface)]";
const ROW_LINE = "border-0 border-solid border-[color:var(--border)] [border-top-width:1px]";
const FOOT = "m-0 text-pretty text-[13px] leading-[1.6] text-[color:var(--fg-faint)]";
export const REPOSITORY_VARIABLES_URL = "https://github.com/featherweight-design/the-99/settings/variables/actions";

export type ModelsRow = ModelRowDef & { micro: number; partial: boolean };

/** A value with its column's name before it, for a screen reader. */
function Labeled({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <>
      <span className="sr-only">{`${label} `}</span>
      {children}
    </>
  );
}

function JobRow({ row, first }: { row: ModelsRow; first: boolean }) {
  const h = copy.cols;
  return (
    <li
      data-model-row={row.key}
      className={`${first ? "" : ROW_LINE} flex flex-wrap items-center justify-between gap-x-[10px] gap-y-[6px] px-[14px] py-[11px] md:grid md:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)_auto] md:items-center md:gap-[14px]`}
    >
      <span className="min-w-0 text-[14px] font-medium text-[color:var(--fg)] md:text-[13.5px]">
        <Labeled label={h.feature}>{copy.rows[row.key]}</Labeled>
      </span>
      <span className="flex flex-wrap items-center gap-[5px]">
        <Chip>
          <Labeled label={h.model}>{prettyModel(row.model)}</Labeled>
        </Chip>
        {row.batch && <Chip>{copy.batchChip}</Chip>}
        {row.effort ? (
          <Chip>
            <Labeled label={h.effort}>{row.effort}</Labeled>
          </Chip>
        ) : null}
      </span>
      <span className="hidden min-w-0 max-w-[340px] truncate text-right font-mono text-[10.5px] text-[color:var(--fg-faint)] md:block" title={row.at}>
        <Labeled label={h.at}>{row.at.split(" · ")[0]}</Labeled>
      </span>
    </li>
  );
}

export function ModelsView({ rows, jobs }: { rows: readonly ModelsRow[]; jobs: JobValues }) {
  const system = rows.filter((r) => r.origin === "system");
  const set = jobs.values === null ? null : JOB_VARIABLES.filter((v) => jobs.values?.[v.name] != null).length;
  return (
    <>
      <SectionHead title={copy.jobsHead} meta={copy.featuresMetaEmbedded} />
      <ul data-testid="model-rows-system" className={`${CARD} m-0 list-none p-0`}>
        {system.map((r, i) => (
          <JobRow key={r.key} row={r} first={i === 0} />
        ))}
      </ul>
      <p className={FOOT}>{copy.featuresFootShort}</p>
      <SectionHead title={copy.jobs} meta={copy.jobsMeta} />
      <p className={FOOT} data-testid="job-switches">
        {set === null ? copy.noToken : copy.jobsSet(set, JOB_VARIABLES.length)}{" "}
        <a href={REPOSITORY_VARIABLES_URL} target="_blank" rel="noreferrer" className="text-[color:var(--accent-text)]">
          {copy.jobsLink}
        </a>
      </p>
    </>
  );
}
