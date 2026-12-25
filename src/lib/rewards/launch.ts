/**
 * Launch day, in ONE place because it can move: move it here before `LAUNCH_NOTE_FROM`, since the launch note names the day
 * in its copy (`src/lib/copy/launch-note.ts`) and opens by date alone. Midnight in Denver (UTC-7 in January). Pure.
 */
export const LAUNCH_AT = new Date("2027-01-28T07:00:00Z");
/** The launch note opens from a week before. */
export const LAUNCH_NOTE_FROM = new Date(LAUNCH_AT.getTime() - 7 * 24 * 60 * 60 * 1000);

/** The launch note's window: from a week before launch until launch, when what it announces has happened. */
export const launchNoteOpen = (now: Date): boolean => now >= LAUNCH_NOTE_FROM && now < LAUNCH_AT;
export const launched = (now: Date): boolean => now >= LAUNCH_AT;
