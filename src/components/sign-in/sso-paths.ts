// The Google way back's addresses, in a module with no React in it, so the server page `app/sso-callback` can read them
// without pulling in the client pieces of `auth-parts.tsx`.

/** Where Google hands the reader back (`app/sso-callback`), and where they land once in. */
export const SSO_CALLBACK = "/sso-callback";
/** The `from` mark the invitation's Google press (`/sign-up`, R2) puts on its way back: it and the open sign-up's are read as sign-ups. */
export const SSO_FROM_INVITE = "invite";
/** The open sign-up's own mark (`/sign-up` with no invitation): its way back also signs in a Google account already on The 99. */
export const SSO_FROM_SIGN_UP = "sign-up";
export const SSO_CALLBACK_SIGN_UP = `${SSO_CALLBACK}?from=${SSO_FROM_SIGN_UP}`;
export const SSO_CALLBACK_INVITE = `${SSO_CALLBACK}?from=${SSO_FROM_INVITE}`;
