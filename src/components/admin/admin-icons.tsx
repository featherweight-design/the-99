// Admin R2: the admin's glyphs, drawn like the nav's (nav-icons.tsx): a 20-unit box, currentColor, 1.5px, round caps.
// `IconTile` frames one in the 30px tinted square the Feedback rows already draw for a problem or a check-in.

export type AdminGlyph =
  | "problem" | "checkin" | "dispute" | "lore" | "flag" | "spark" | "coin" | "scale" | "receipt"
  | "bug" | "gauge" | "issues" | "bell" | "cursor" | "funnel" | "newcomer" | "loop" | "cap" | "features";

export function AdminIcon({ name, size = 16 }: { name: AdminGlyph; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      {PATHS[name]}
    </svg>
  );
}

const PATHS: Record<AdminGlyph, React.ReactNode> = {
  problem: (<><path d="M10 2.8 17.4 16H2.6z" /><path d="M10 8v3.6" /><path d="M10 13.6v.2" /></>),
  checkin: <path d="M3.5 4.5h13v9h-7l-3.6 2.8v-2.8H3.5z" />,
  dispute: (<><rect x="2.8" y="4.6" width="14.4" height="10.8" rx="1.6" /><path d="M2.8 8.2h14.4" /><path d="M6 12.2h3" /></>),
  lore: (<><path d="M10 5.6c-1.9-1.3-4.2-1.7-6.5-1.3v10.6c2.3-.4 4.6 0 6.5 1.3 1.9-1.3 4.2-1.7 6.5-1.3V4.3c-2.3-.4-4.6 0-6.5 1.3z" /><path d="M10 5.6v10.6" /></>),
  flag: (<><path d="M5 17.2V3.2" /><path d="M5 3.8h10l-2.2 3.3L15 10.4H5" /></>),
  spark: <path d="M10 2.8 11.7 8.3 17.2 10l-5.5 1.7L10 17.2l-1.7-5.5L2.8 10l5.5-1.7z" />,
  coin: (<><circle cx="10" cy="10" r="7" /><path d="M12.2 7.8c-.4-.8-1.2-1.2-2.2-1.2-1.2 0-2.1.6-2.1 1.6 0 2.2 4.4 1.1 4.4 3.4 0 1-.9 1.7-2.3 1.7-1 0-1.9-.4-2.3-1.3" /><path d="M10 5.2v1.4M10 13.3v1.5" /></>),
  scale: (<><path d="M10 3.4v13.2" /><path d="M6.4 16.6h7.2" /><path d="M4 6.2h12" /><path d="M4 6.2 2.2 11h3.6z" /><path d="M16 6.2 14.2 11h3.6z" /></>),
  receipt: (<><path d="M5 2.8h10v14.4l-1.7-1.2-1.6 1.2-1.7-1.2-1.7 1.2-1.6-1.2L5 17.2z" /><path d="M7.6 7h4.8M7.6 10h4.8M7.6 13h2.6" /></>),
  bug: (<><rect x="6.4" y="6.4" width="7.2" height="10" rx="3.6" /><path d="M10 9.4v7" /><path d="M3.4 9.6h3M13.6 9.6h3M3.4 13.6h3M13.6 13.6h3" /><path d="M7.6 3.6l1 2.4M12.4 3.6l-1 2.4" /></>),
  gauge: (<><path d="M3.2 14.4a6.8 6.8 0 1 1 13.6 0" /><path d="M10 14.4l3.2-4.2" /><path d="M2.8 16.6h14.4" /></>),
  issues: (<><path d="M7.6 5.6h9M7.6 10h9M7.6 14.4h9" /><circle cx="4.2" cy="5.6" r=".9" /><circle cx="4.2" cy="10" r=".9" /><circle cx="4.2" cy="14.4" r=".9" /></>),
  bell: (<><path d="M5.6 8.4a4.4 4.4 0 0 1 8.8 0c0 4.2 1.8 5.8 1.8 5.8H3.8s1.8-1.6 1.8-5.8z" /><path d="M8.4 16.6a1.7 1.7 0 0 0 3.2 0" /></>),
  cursor: <path d="M5 3.2l10.4 5.6-4.4 1.3-2.1 4.4z" />,
  funnel: <path d="M3.2 4h13.6l-5.2 6.2v5.2l-3.2 1.6v-6.8z" />,
  newcomer: (<><circle cx="8" cy="7" r="2.8" /><path d="M3 16.6c.5-3 2.4-4.6 5-4.6s4.5 1.6 5 4.6" /><path d="M15.4 5.6v5M12.9 8.1h5" /></>),
  loop: (<><path d="M15.8 8A6.2 6.2 0 0 0 4.6 7" /><path d="M4.2 12a6.2 6.2 0 0 0 11.2 1" /><path d="M16 3.8V8h-4.2" /><path d="M4 16.2V12h4.2" /></>),
  features: (<><rect x="3.4" y="3.4" width="5.4" height="5.4" rx="1.2" /><rect x="11.2" y="3.4" width="5.4" height="5.4" rx="1.2" /><rect x="3.4" y="11.2" width="5.4" height="5.4" rx="1.2" /><path d="M13.9 11.2v5.4M11.2 13.9h5.4" /></>),
  cap: (<><path d="M3 14.6h14" /><path d="M3 10.2h14" strokeDasharray="1.6 2.2" /><path d="M5 14.6V9M9 14.6V6.4M13 14.6v-3.2" /></>),
};

export type Tone = "danger" | "warning" | "accent" | "fact" | "success" | "muted";
const INK: Record<Tone, string> = {
  danger: "var(--danger)",
  warning: "var(--warning)",
  accent: "var(--accent)",
  fact: "var(--fact)",
  success: "var(--success)",
  muted: "var(--fg-muted)",
};

/** The Feedback rows' 30px kind square, any glyph, any tone. */
export function IconTile({ name, tone, size = 30 }: { name: AdminGlyph; tone: Tone; size?: number }) {
  const ink = INK[tone];
  return (
    <span
      aria-hidden
      className="inline-flex flex-none items-center justify-center rounded-[8px] border border-solid"
      style={{ width: size, height: size, color: ink, borderColor: `color-mix(in srgb, ${ink} 45%, var(--border-strong))`, background: `color-mix(in srgb, ${ink} 8%, transparent)` }}
    >
      <AdminIcon name={name} size={size >= 30 ? 16 : 14} />
    </span>
  );
}

export const toneInk = (t: Tone) => INK[t];
