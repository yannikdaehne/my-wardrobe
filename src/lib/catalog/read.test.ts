import { readFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { parseFeedConfig } from "./config";
import { readFeed } from "./read";

const fixture = (name: string) => readFileSync(new URL(`./fixtures/${name}`, import.meta.url));

/** Bytes in kleinen Blöcken als Datenstrom (wie beim Download). */
function stream(bytes: Uint8Array, chunk = 64): ReadableStream<Uint8Array> {
  let i = 0;
  return new ReadableStream({
    pull(c) {
      if (i >= bytes.length) return c.close();
      c.enqueue(bytes.subarray(i, i + chunk));
      i += chunk;
    },
  });
}

async function all(s: ReadableStream<Uint8Array>, format?: "csv" | "jsonl") {
  const out: (Record<string, string> | null)[] = [];
  for await (const r of readFeed(s, format)) out.push(r);
  return out;
}

describe("readFeed", () => {
  it("liest CSV unverpackt und gzip-gepackt gleich", async () => {
    const plain = await all(stream(fixture("awin-sample.csv")));
    const gz = await all(stream(gzipSync(fixture("awin-sample.csv"))));
    expect(plain).toHaveLength(8);
    expect(gz).toEqual(plain);
    expect(plain[0]).toMatchObject({ aw_product_id: "1001", size: "32/32", suitable_for: "Male" });
  });

  it("erkennt JSON Lines; kaputte Zeilen liefern null", async () => {
    const out = await all(stream(fixture("google-sample.jsonl"), 50));
    expect(out).toHaveLength(5);
    expect(out[0]).toMatchObject({ id: "G-100-M", price: "99.00 EUR" });
    expect(out[4]).toBeNull();
  });
});

describe("parseFeedConfig", () => {
  it("prüft jeden Eintrag und meldet Fehler", () => {
    const { feeds, errors } = parseFeedConfig(
      JSON.stringify([
        { id: "awin:11590", merchant: "Breuninger", url: "https://productdata.awin.com/x" },
        { id: "awin:11590", merchant: "Doppelt", url: "https://productdata.awin.com/y" },
        { id: "Awin 1", merchant: "X", url: "https://a.example" },
        { id: "awin:2", merchant: "X", url: "http://unsicher.example" },
      ]),
    );
    expect(feeds.map((f) => f.id)).toEqual(["awin:11590"]);
    expect(errors).toHaveLength(3);
    expect(parseFeedConfig("kein json").errors).toHaveLength(1);
    expect(parseFeedConfig(undefined)).toEqual({ feeds: [], errors: [] });
  });
});
