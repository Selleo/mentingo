import { transcribePart } from "./openai-transcription";
import { transcriptionEnabled } from "./transcript.utils";

describe("OpenAI video captions", () => {
  const original = process.env;
  beforeEach(() => {
    process.env = { ...original, OPENAI_API_KEY: "test-key", VIDEO_TRANSCRIPT_TENANTS: "demo" };
  });
  afterEach(() => {
    process.env = original;
    jest.restoreAllMocks();
  });

  it("requests original-language segment timings from OpenAI only", async () => {
    const request = jest
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(Response.json({ segments: [] }));
    expect(transcriptionEnabled("demo")).toBe(true);
    expect(transcriptionEnabled("other")).toBe(false);
    await transcribePart(Buffer.from("fixture"));
    expect(request).toHaveBeenCalledTimes(1);
    const [url, options] = request.mock.calls[0];
    expect(url).toBe("https://api.openai.com/v1/audio/transcriptions");
    expect(options?.headers).toEqual({ Authorization: "Bearer test-key" });
    const body = options?.body as FormData;
    expect(body.get("model")).toBe("whisper-1");
    expect(body.get("response_format")).toBe("verbose_json");
    expect(body.get("timestamp_granularities[]")).toBe("segment");
    expect(body.has("language")).toBe(false);
  });

  it("does not send audio with a blank key or fall back on provider failure", async () => {
    const request = jest
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(new Response(null, { status: 401 }));
    await expect(transcribePart(Buffer.alloc(1))).rejects.toThrow("HTTP 401");
    process.env.OPENAI_API_KEY = " ";
    expect(transcriptionEnabled("demo")).toBe(false);
    await expect(transcribePart(Buffer.alloc(1))).rejects.toThrow("not configured");
    expect(request).toHaveBeenCalledTimes(1);
  });
});
