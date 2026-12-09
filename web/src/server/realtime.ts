import "server-only";
import { EventEmitter } from "node:events";
import { Client } from "pg";
import { db } from "./db";

/**
 * Realtime fan-out over Postgres LISTEN/NOTIFY — works across multiple app instances with no extra service.
 * Events are tiny "something changed" signals; clients re-fetch through the normal permission-checked pages.
 */
export type LiveEvent = {
  /** notification: new notification for userIds · room: activity in roomId · membership: userIds' room access changed */
  type: "notification" | "room" | "membership";
  userIds?: string[];
  roomId?: string;
  /** who caused it — they don't need to be told */
  actorId?: string;
};

const CHANNEL = "folio_events";

export async function publish(event: LiveEvent) {
  try {
    await db.$executeRaw`SELECT pg_notify(${CHANNEL}, ${JSON.stringify(event)})`;
  } catch (e) {
    // Realtime is best-effort: never fail the user's action because of it.
    console.error("[realtime] publish failed", e);
  }
}

type Hub = { emitter: EventEmitter; client?: Client; connecting?: Promise<void> };
const g = globalThis as unknown as { folioHub?: Hub };
const hub: Hub = (g.folioHub ??= { emitter: new EventEmitter().setMaxListeners(0) });

async function connect() {
  const client = new Client({ connectionString: process.env.DATABASE_URL?.replace(/\?schema=\w+$/, "") });
  client.on("notification", (msg) => {
    if (!msg.payload) return;
    try {
      hub.emitter.emit("event", JSON.parse(msg.payload) as LiveEvent);
    } catch {}
  });
  client.on("error", (e) => {
    console.error("[realtime] listener error, reconnecting", e.message);
    hub.client = undefined;
    setTimeout(() => void ensureListening(), 2000);
  });
  await client.connect();
  await client.query(`LISTEN ${CHANNEL}`);
  hub.client = client;
}

function ensureListening() {
  if (hub.client) return Promise.resolve();
  return (hub.connecting ??= connect().finally(() => (hub.connecting = undefined)));
}

export async function subscribe(listener: (e: LiveEvent) => void) {
  await ensureListening();
  hub.emitter.on("event", listener);
  return () => void hub.emitter.off("event", listener);
}

/** Should this event be delivered to a viewer with the given active room ids? (Pure — unit tested.) */
export function isForViewer(e: LiveEvent, viewerId: string, roomIds: Set<string>) {
  if (e.actorId === viewerId) return false;
  if (e.userIds?.includes(viewerId)) return true;
  return e.type === "room" && !!e.roomId && roomIds.has(e.roomId);
}
