// Open sign-up: the words a visitor sees when making an account with no invitation (handoff `design_handoff_the99_open_sign_up`,
// approved 2026-12-22). The password lines, the or rule and Google's press are `signInCopy`'s; the code boxes, Confirm and the
// resend are `joinCopy`'s; the name step's fields and press are `signUpCopy`'s.
import type { Parts } from "./join";

export const openSignUpCopy = {
  cardType: "Commander companion",
  title: "Make your account",
  body: "It’s free. Use Google, or type your email.",
  haveOne: "Already on The 99?",
  signIn: "Sign in",
  /** Terms and Privacy are links between these three. */
  legal: ["You need to be 18 or older. By making an account, you agree to the ", ". ", " covers what we keep."],
  codeTitle: "Check your email",
  /** True for a new email and for one that already has an account, so the page never says which it was. */
  codeBody: (email: string): Parts => ["We sent an email to ", { em: email }, ". If you’re new, it has a 6-digit code that’s valid for 10 minutes. If you already have an account, it tells you so."],
  nameTitle: "Finish your account",
  nameBody: (email: string): Parts => [{ em: email }, " is confirmed. Add your first name and a password."],
  /** A dead invitation link, once anyone can join. */
  deadTitle: "This invitation link doesn’t work",
  deadBody: "It may have been used already or it may have expired. You don’t need it: anyone can make a free account.",
  make: "Make your account",
  /** An invite QR that ran out or was used: its own title over this. */
  qrBody: "You don’t need it to join: anyone can make a free account. Afterward, ask your friend for their friend link.",
  /** A store code with no places left, or one that ended: its own title over this. */
  codeFullBody: "You can still join: anyone can make a free account.",
  /** The home page's panel, in place of the launch list's, and the public pages' box. */
  panel: {
    title: "Make your free account",
    body: "Bring your collection and start building.",
    /** After `body`, while welcome credits are on. */
    welcome: (units: number) => `${units} welcome credits are waiting for you to explore the app!`,
    press: "Sign up",
    fine: "Free to join. No card details.",
    have: "Already a member?",
  },
  /** The admin preview's banner and its links (`/preview/sign-up`). */
  preview: {
    title: "Sign-up preview",
    note: "Preview of open sign-up. Nothing you enter is saved. Only admins can see this.",
    steps: { email: "Email", code: "Code", name: "Name and password" },
    home: "Home page",
    /** On the home page's preview, back to the steps. */
    back: "Sign-up steps",
  },
  /** The short sign-in page (the landing switched off), in place of the invite-only line. */
  fallback: "Free to join",
  /** What AI assistants read (/llms.txt). */
  anyone: "Anyone can make a free account.",
  /** A store code's page and its card. */
  storeTitle: "Welcome to The\u00A099",
  storeCardRules: "Join with 3 invites of your own for your pod.",
  /** The sign-in's foot line and its link, in place of the invite-only pair. */
  newHere: "New to The 99?",
  makeOne: "Make an account",
  /** The sign-in, back from Google with an account that is not on The 99. */
  googleRefused: "There’s no account for that Google email yet. Make one below, or type the email you signed up with.",
} as const;
