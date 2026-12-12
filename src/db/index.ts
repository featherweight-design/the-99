import { Pool, neonConfig } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-serverless";
import ws from "ws";
import { attachPoolErrorHandler, retryLostConnectionReads } from "./pool-error";
import * as schema from "./schema";

neonConfig.webSocketConstructor = ws;

// Per instance cap: the default is 10, and each function instance holds its own pool. Relies on the -pooler host
// in DATABASE_URL, which multiplexes these onto Neon's own connection limit.
const APP_POOL_MAX = 5;

// How long an idle connection stays open. The driver's default is 10s, so a reader who comes back to a page after
// more than 10s finds every socket closed, and the page's parallel loaders open up to five new ones at once: five
// websocket handshakes of 60–80ms each, which Sentry reports as an N+1 API call (THE-99-D, GET /collection). A minute
// covers the gap between one page and the next. It is shorter than every cutoff on the other side: the pooler
// closes no idle client, and Neon's compute suspend, which ends every socket with 57P01, comes after minutes of
// quiet. A socket that dies while idle is dropped by the pool's error handler, and a read that meets one is retried
// once (`pool-error.ts`); a write is not, and fails its request.
const APP_POOL_IDLE_MS = 60_000;

const connectionString = process.env.DATABASE_URL;
if (!connectionString) throw new Error("DATABASE_URL is not set");

// ONE pool per process, kept on `globalThis`. A route handler and a page are separate server
// bundles, each with its own copy of this module, so a module-level pool gave each its own
// connections: `GET /api/card-detail` opened fresh websockets on its first request (measured at
// ~900ms against ~220ms through the page's already-warm pool) while the page's sat idle beside it.
// Where the platform runs the two as separate functions this shares nothing, and costs nothing.
const shared = globalThis as typeof globalThis & { __the99Pool?: Pool };
// The error handler and the retry go on at creation, so each is attached once however many bundles import this.
shared.__the99Pool ??= retryLostConnectionReads(attachPoolErrorHandler(new Pool({ connectionString, max: APP_POOL_MAX, idleTimeoutMillis: APP_POOL_IDLE_MS })));

export const db = drizzle(shared.__the99Pool, { schema });
