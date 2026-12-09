import { auth } from "@/server/auth";
import { db } from "@/server/db";
import { isForViewer, subscribe, type LiveEvent } from "@/server/realtime";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Server-Sent Events stream of "something changed" signals for the signed-in user. */
export async function GET(req: Request) {
  const userId = (await auth())?.user?.id;
  if (!userId) return new Response(null, { status: 401 });

  const loadRooms = async () =>
    new Set((await db.roomMember.findMany({ where: { userId, status: "ACTIVE" }, select: { roomId: true } })).map((m) => m.roomId));
  let rooms = await loadRooms();

  const encoder = new TextEncoder();
  let cleanup = () => {};
  const stream = new ReadableStream({
    async start(controller) {
      const send = (data: string, event?: string) => {
        try {
          controller.enqueue(encoder.encode(`${event ? `event: ${event}\n` : ""}data: ${data}\n\n`));
        } catch {
          cleanup();
        }
      };
      const unsubscribe = await subscribe(async (e: LiveEvent) => {
        // Access changed (joined/approved/removed): reload which rooms this stream may hear about.
        if (e.type === "membership" && e.userIds?.includes(userId)) rooms = await loadRooms();
        if (isForViewer(e, userId, rooms)) send(JSON.stringify({ type: e.type, roomId: e.roomId }));
      });
      const heartbeat = setInterval(() => send("", "ping"), 25_000);
      cleanup = () => {
        clearInterval(heartbeat);
        unsubscribe();
        try {
          controller.close();
        } catch {}
      };
      req.signal.addEventListener("abort", () => cleanup());
      send(JSON.stringify({ type: "hello" }), "ready");
    },
    cancel() {
      cleanup();
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
