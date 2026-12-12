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
// covers the gap between one page and the next. Nothing on Neon's side closes an idle socket sooner: measured
// 2026-12-12, five sockets left idle 55s through the -pooler host were all reused and answered, and the PgBouncer settings
// Neon publishes list no client idle timeout (neon.com/docs/connect/connection-pooling). An idle client holds no Postgres connection
// there (transaction mode), so the cost is five pooler clients per warm instance against its 10,000. A socket that
// dies while the instance is awake (a compute suspend's 57P01) is removed by the pool itself; one that dies while
// the instance is frozen, when no timer runs at any timeout, is found on its next use. Either way a read is retried
// once (`pool-error.ts`) and a write is not, and fails its request. `allowExitOnIdle` lets a script that imports
// this and never ends the pool exit once its work is done, rather than waiting out the minute.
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
shared.__the99Pool ??= retryLostConnectionReads(attachPoolErrorHandler(new Pool({ connectionString, max: APP_POOL_MAX, idleTimeoutMillis: APP_POOL_IDLE_MS, allowExitOnIdle: true })));

export const db = drizzle(shared.__the99Pool, { schema });
