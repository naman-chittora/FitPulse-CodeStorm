import { valid } from "@/lib/training";
import { coachContext, localCoach, sensitive, validHistory } from "@/lib/coach";
import { validRecent } from "@/lib/coach-tools";
import { ask } from "@/lib/gemini";

export async function POST(req: Request) {
  const input = await req.json().catch(() => null);
  const history = input?.history ?? [],
    logs = input?.logs ?? [];
  if (
    !input?.profile ||
    !valid(input.profile) ||
    typeof input.question !== "string" ||
    !input.question.trim() ||
    input.question.length > 400 ||
    !validHistory(history) ||
    !validRecent(logs)
  )
    return Response.json({ error: "Invalid message" }, { status: 400 });
  const { question, profile } = input;
  const recent = history.filter(
    (t) => !sensitive(t.question) && !sensitive(t.answer),
  );
  const fallback = localCoach(question, profile, recent);
  if (fallback.sensitive)
    return Response.json({ ...fallback, source: "Safety guidance" });
  const { pool, prefs } = coachContext(question, profile, recent);
  async function answer(partial?: (text: string) => void) {
    const result = await ask(req, prefs, question, recent, pool, logs, partial);
    return result.answer
      ? { ...result, source: "Gemini" }
      : { ...fallback, source: "Built-in coach", notice: result.notice };
  }
  if (req.headers.get("accept") !== "application/x-ndjson")
    return Response.json(await answer());
  const encoder = new TextEncoder();
  let cancelled = false;
  const body = new ReadableStream({
    async start(controller) {
      const write = (event: object) => {
        if (!cancelled && !req.signal.aborted)
          controller.enqueue(encoder.encode(JSON.stringify(event) + "\n"));
      };
      try {
        const reply = await answer((delta) => write({ delta }));
        write({ reply });
      } finally {
        if (!cancelled) controller.close();
      }
    },
    cancel() {
      cancelled = true;
    },
  });
  return new Response(body, {
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-store, no-transform",
      "X-Accel-Buffering": "no",
    },
  });
}
