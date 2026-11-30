import { describe, expect, it } from "vitest";
import { describeNoImage, extractGeneratedImage } from "./gemini-response";

const b64 = "A".repeat(400);

describe("Gemini-Antworten auswerten", () => {
  it("findet Bilder im Interactions-Format", () => {
    const res = { id: "x", steps: [{ type: "model_output", content: [{ type: "text", text: "Hier" }, { type: "image", mime_type: "image/jpeg", data: b64 }] }] };
    expect(extractGeneratedImage(res)).toEqual({ data: b64, mimeType: "image/jpeg" });
    expect(extractGeneratedImage({ output_image: { mime_type: "image/png", data: b64 } })?.mimeType).toBe("image/png");
  });

  it("findet Bilder im generateContent-Format", () => {
    const res = { candidates: [{ content: { parts: [{ text: "ok" }, { inlineData: { mimeType: "image/png", data: b64 } }] } }] };
    expect(extractGeneratedImage(res)?.mimeType).toBe("image/png");
  });

  it("wertet zurückgespiegelte Eingabebilder und Nicht-Bilder nicht als Ergebnis", () => {
    expect(extractGeneratedImage({ input: [{ type: "image", mime_type: "image/jpeg", data: b64 }], steps: [] })).toBeNull();
    expect(extractGeneratedImage({ type: "text", data: b64 })).toBeNull();
    expect(extractGeneratedImage({ type: "image", mime_type: "application/pdf", data: b64 })).toBeNull();
  });

  it("nennt Blockgründe und Fehlermeldungen", () => {
    expect(describeNoImage({ candidates: [{ finishReason: "IMAGE_SAFETY" }] })).toBe("IMAGE_SAFETY");
    expect(describeNoImage({ error: { code: 400, message: "API key not valid" } })).toBe("API key not valid");
    expect(describeNoImage({ candidates: [{ finishReason: "STOP" }] })).toBeNull();
  });
});
