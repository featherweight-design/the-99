# Readiness: signature addendum

**Verdict: Green.** One code PR (S). No migration, no switch, no copy change, no press added, no About label.

1. Lift the letter's foot into one part in `src/components/about/reference/note-parts.tsx`; `tester-note.tsx` (which the
   launch note rides) and `creator-note.tsx` both draw it.
2. Swap the font in `note-signature-font.ts` and remove the Cormorant italic subset. Keep it out of `src/app/fonts/` and
   not preloaded. Ship its OFL text beside it.
3. `probe:creator-note` reads the signature by its 46px size: give it a hook.
