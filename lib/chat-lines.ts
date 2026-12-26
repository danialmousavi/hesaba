/** Decode newline-delimited JSON even when UTF-8 characters span network chunks. */
export async function* chatLines(stream: ReadableStream<Uint8Array>) {
  const reader = stream.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) { buffer += decoder.decode(); break; }
      buffer += decoder.decode(value, {stream:true});
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";
      if (buffer.length > 65536) throw new Error("Oversized chat event");
      for (const line of lines) if (line.trim()) yield JSON.parse(line) as unknown;
    }
    if (buffer.trim()) yield JSON.parse(buffer) as unknown;
  } finally {
    await reader.cancel().catch(() => undefined);
    reader.releaseLock();
  }
}
