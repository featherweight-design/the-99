// Home's Rules card (rules R4): the way into /rules from the page every visit starts on. It shares the idle life tracker's row,
// a third to its two thirds, so it costs Home no height. While a game or a table is open the tracker's card is gone and a rules
// question is likeliest, so it stands alone then as one slim line. The whole card is the press.
import Link from "next/link";
import { rulesCopy } from "../../lib/copy/rules";
import { TargetBox } from "../discovery/targets-provider";
import { BookGlyph } from "../rules/book-glyph";
import { PendingReporter } from "../shell/pending-reporter";

const copy = rulesCopy.home;

export function HomeRulesCard() {
  return (
    <Link
      href="/rules"
      data-testid="home-rules"
      // The idle tracker beside it (the `tools` group on Home) turns the line into a tile.
      className="relative flex min-h-[52px] flex-row items-center gap-[12px] rounded-[14px] px-[14px] text-[color:var(--fg)] no-underline [border:1px_solid_var(--border)] hover:bg-[color:var(--hover)] group-has-[[data-testid=home-tracker-idle]]/tools:h-full group-has-[[data-testid=home-tracker-idle]]/tools:flex-col group-has-[[data-testid=home-tracker-idle]]/tools:justify-center group-has-[[data-testid=home-tracker-idle]]/tools:gap-[6px] group-has-[[data-testid=home-tracker-idle]]/tools:px-[8px] xl:group-has-[[data-testid=home-tracker-idle]]/tools:flex-row xl:group-has-[[data-testid=home-tracker-idle]]/tools:justify-start xl:group-has-[[data-testid=home-tracker-idle]]/tools:gap-[14px] xl:group-has-[[data-testid=home-tracker-idle]]/tools:px-[18px]"
    >
      <TargetBox id="tour:rules" />
      <BookGlyph className="h-[28px] w-[28px] flex-none text-[color:var(--fg-muted)]" />
      <h3 className="m-0 font-display text-[18px] font-bold leading-[25px]">{copy.kicker}</h3>
      <span aria-hidden className="ml-auto text-[18px] text-[color:var(--fg-muted)] group-has-[[data-testid=home-tracker-idle]]/tools:hidden xl:group-has-[[data-testid=home-tracker-idle]]/tools:block">›</span>
      <PendingReporter href="/rules" />
    </Link>
  );
}
