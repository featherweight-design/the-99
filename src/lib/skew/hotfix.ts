/**
 * The hotfix level: the one thing that makes an app already open reload for a release. Every other release leaves open
 * apps on the version they loaded until they are opened fresh (Hugh, 2026-12-29).
 *
 * Add 1 in the pull request that must reach open apps now: a serious bug, or a security fix. A feature, a copy change
 * or anything behind a switch never does. `/api/live` answers the live build's level; an open app whose own level is
 * lower reloads at the first moment that loses nothing (`skew-guard.tsx`). A level, not a flag on one release, so an app
 * that sleeps through the hotfix still sees it from whatever release is live when it wakes.
 *
 * Never lower it. This file imports nothing: `/api/live` may read it because of that.
 */
export const HOTFIX_LEVEL = 0;
