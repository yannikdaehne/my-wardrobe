/** Feed-Datenstrom lesen: gzip erkennen und entpacken, CSV oder JSON Lines zeilenweise in Datensätze. */
import { CsvParser, headerKeys, jsonLineRecord, toRecord } from "./feed";

/** Ersten Block lesen, um gzip (1f 8b) zu erkennen; danach unverändert weiterreichen. */
async function maybeGunzip(stream: ReadableStream<Uint8Array>): Promise<ReadableStream<Uint8Array>> {
  const reader = stream.getReader();
  const first = await reader.read();
  const head = first.value;
  const rest = new ReadableStream<Uint8Array>({
    start(controller) {
      if (head) controller.enqueue(head);
      if (first.done) controller.close();
    },
    async pull(controller) {
      const { done, value } = await reader.read();
      if (done) controller.close();
      else controller.enqueue(value);
    },
    cancel(reason) {
      return reader.cancel(reason);
    },
  });
  const gz = head && head.length >= 2 && head[0] === 0x1f && head[1] === 0x8b;
  return gz ? rest.pipeThrough(new DecompressionStream("gzip") as unknown as ReadableWritablePair<Uint8Array, Uint8Array>) : rest;
}

async function* textChunks(stream: ReadableStream<Uint8Array>): AsyncGenerator<string> {
  const reader = (await maybeGunzip(stream)).pipeThrough(new TextDecoderStream("utf-8") as unknown as ReadableWritablePair<string, Uint8Array>).getReader();
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return;
      if (value) yield value;
    }
  } finally {
    reader.releaseLock();
  }
}

/**
 * Datensätze eines Feeds. Format: angegeben, sonst erkannt (beginnt der Inhalt mit „{“, JSON Lines; sonst CSV).
 * Kaputte JSON-Zeilen liefern null (werden gezählt und übersprungen).
 */
export async function* readFeed(stream: ReadableStream<Uint8Array>, format?: "csv" | "jsonl"): AsyncGenerator<Record<string, string> | null> {
  let mode: "csv" | "jsonl" | null = format ?? null;
  let csv: CsvParser | null = null;
  let keys: string[] | null = null;
  let lineBuf = "";

  const fromCsv = function* (records: string[][]) {
    for (const values of records) {
      if (!keys) keys = headerKeys(values);
      else yield toRecord(keys, values);
    }
  };
  const fromLines = function* (text: string, final: boolean) {
    lineBuf += text;
    const lines = lineBuf.split("\n");
    lineBuf = final ? "" : (lines.pop() ?? "");
    for (const line of lines) if (line.trim()) yield jsonLineRecord(line.trim());
  };

  for await (const chunk of textChunks(stream)) {
    if (!mode) mode = chunk.trimStart().startsWith("{") ? "jsonl" : "csv";
    if (mode === "jsonl") yield* fromLines(chunk, false);
    else yield* fromCsv((csv ??= new CsvParser()).push(chunk));
  }
  if (mode === "jsonl") yield* fromLines("", true);
  else if (csv) yield* fromCsv(csv.end());
}
