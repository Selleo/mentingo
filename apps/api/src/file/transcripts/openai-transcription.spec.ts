import { transcribePart } from "./openai-transcription";

describe("OpenAI video captions", () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("requests original-language segment timings from OpenAI only", async () => {
    const request = jest
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(Response.json({ segments: [] }));
    await transcribePart(Buffer.from("fixture"), "test-key");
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
    await expect(transcribePart(Buffer.alloc(1), "test-key")).rejects.toThrow("HTTP 401");
    await expect(transcribePart(Buffer.alloc(1), " ")).rejects.toThrow("not configured");
    expect(request).toHaveBeenCalledTimes(1);
  });
});
