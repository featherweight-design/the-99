// Background jobs under Money › Breakdown (admin redesign C3, C4, D5): one line per scheduled job with chips for its
// model, Batch and effort; the job switches fold to one "N of M set" line with a link to GitHub, or the no-token line.
import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { JOB_VARIABLES, MODEL_ROWS } from "../../lib/admin/models";
import { adminCopy } from "../../lib/copy/admin";
import { prettyModel } from "./costs-detail";
import { ModelsView, REPOSITORY_VARIABLES_URL, type ModelsRow } from "./models-view";

const copy = adminCopy.models;
const ROWS: ModelsRow[] = MODEL_ROWS.map((d) => ({ ...d, micro: 0, partial: false }));
const VALUES = {
  CATALOG_REFRESH_ENABLED: "true", COMBO_REFRESH_ENABLED: "true", COMMANDER_INDEX_ENABLED: "true",
  CARD_LABELS_ENABLED: "true", TUNING_CHECK_ENABLED: null, PROSE_MAX_USD: "0",
  PRECON_OVERVIEWS_ENABLED: null, PRECON_OVERVIEW_MAX_USD: null,
};

describe("ModelsView", () => {
  it("lists only the system jobs, each with its model as a chip", () => {
    render(<ModelsView rows={ROWS} jobs={{ values: VALUES }} />);
    expect(screen.getByText(copy.jobsHead)).toBeTruthy();
    const list = screen.getByTestId("model-rows-system");
    const system = MODEL_ROWS.filter((r) => r.origin === "system");
    expect(list.querySelectorAll("[data-model-row]")).toHaveLength(system.length);
    for (const r of system) {
      const row = within(list.querySelector<HTMLElement>(`[data-model-row='${r.key}']`)!);
      expect(row.getByText(copy.rows[r.key])).toBeTruthy();
      expect(row.getByText(prettyModel(r.model))).toBeTruthy();
      if (r.batch) expect(row.getByText(copy.batchChip)).toBeTruthy();
    }
    for (const r of MODEL_ROWS.filter((r) => r.origin !== "system")) {
      expect(list.querySelector(`[data-model-row='${r.key}']`)).toBeNull();
    }
    expect(screen.getByText(copy.featuresFootShort)).toBeTruthy();
  });

  it("folds the job switches to a count with a link to the repository's variables", () => {
    render(<ModelsView rows={ROWS} jobs={{ values: VALUES }} />);
    const line = screen.getByTestId("job-switches");
    const set = JOB_VARIABLES.filter((v) => VALUES[v.name as keyof typeof VALUES] != null).length;
    expect(line.textContent).toContain(copy.jobsSet(set, JOB_VARIABLES.length));
    expect(within(line).getByRole("link", { name: copy.jobsLink }).getAttribute("href")).toBe(REPOSITORY_VARIABLES_URL);
    expect(line.textContent).not.toContain(copy.noToken);
  });

  it("says the values could not be read when the token is missing", () => {
    render(<ModelsView rows={ROWS} jobs={{ values: null }} />);
    expect(screen.getByTestId("job-switches").textContent).toContain(copy.noToken);
  });
});
