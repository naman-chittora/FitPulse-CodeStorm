// Buffer incomplete UTF-8 characters and SSE/NDJSON frames across network reads.
export async function* lines(body: ReadableStream<Uint8Array>) {
  const reader = body.getReader(),
    decoder = new TextDecoder();
  let buffer = "";
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) {
        buffer += decoder.decode();
        break;
      }
      buffer += decoder.decode(value, { stream: true });
      const rows = buffer.split("\n");
      buffer = rows.pop()!;
      for (const line of rows) yield line.trim();
      if (buffer.length > 131072) throw Error("Oversized event");
    }
    if (buffer.trim()) yield buffer.trim();
  } finally {
    await reader.cancel().catch(() => {});
  }
}
// Stream only the answer field. Exercise IDs become interactive after full validation.
export async function readGemini(
  body: ReadableStream<Uint8Array>,
  partial: (s: string) => void,
) {
  let raw = "",
    shown = "";
  for await (const line of lines(body)) {
    if (!line.startsWith("data:")) continue;
    const data = line.slice(5).trim();
    if (!data || data === "[DONE]") continue;
    const c = JSON.parse(data).candidates?.[0];
    if (c?.finishReason && c.finishReason !== "STOP")
      throw Error("Incomplete response");
    for (const part of c?.content?.parts ?? [])
      if (!part.thought && typeof part.text === "string") raw += part.text;
    if (raw.length > 32000) throw Error("Long response");
    const match = raw.match(
      /"answer"\s*:\s*"((?:[^"\\]|\\(?:["\\/bfnrt]|u[0-9a-fA-F]{4}))*)/,
    );
    if (match) {
      const text = JSON.parse('"' + match[1] + '"').slice(0, 2400);
      if (text.length > shown.length) {
        partial(text.slice(shown.length));
        shown = text;
      }
    }
  }
  return JSON.parse(raw);
}
