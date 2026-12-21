import { AiRuntimeService } from "src/ai/services/ai-runtime.service";

import { parseSpeech } from "./transcript.utils";

import type { EnvService } from "src/env/services/env.service";

describe("OpenAI video captions", () => {
  const runtime = new AiRuntimeService({
    getEnv: jest.fn().mockResolvedValue({ value: "test-key" }),
  } as unknown as EnvService);
  const audio = Buffer.from("ID3fixture");
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("requests segment timings through the SDK and retains Whisper silence scores", async () => {
    const segment = {
      id: 0,
      seek: 0,
      text: "Dzień dobry",
      start: 0.25,
      end: 1.5,
      tokens: [10],
      temperature: 0,
      avg_logprob: -0.1,
      compression_ratio: 1,
      no_speech_prob: 0.05,
    };
    const request = jest.spyOn(globalThis, "fetch").mockResolvedValue(
      Response.json({
        text: segment.text,
        language: "polish",
        duration: 3,
        segments: [segment, { ...segment, id: 1, start: 1.6, end: 3, no_speech_prob: 0.99 }],
      }),
    );
    const track = parseSpeech(await runtime.transcribeVideoPart(audio), 0);
    expect(track.segments).toEqual([{ startMs: 250, endMs: 1500, text: segment.text }]);
    expect(request).toHaveBeenCalledTimes(1);
    const [url, options] = request.mock.calls[0];
    expect(String(url)).toBe("https://api.openai.com/v1/audio/transcriptions");
    expect(new Headers(options?.headers).get("authorization")).toBe("Bearer test-key");
    const body = options?.body as FormData;
    expect(body.get("model")).toBe("whisper-1");
    expect(body.get("response_format")).toBe("verbose_json");
    expect(body.getAll("timestamp_granularities[]")).toEqual(["segment"]);
    expect(body.has("language")).toBe(false);
  });

  it("leaves retries to the queue on provider failure", async () => {
    const request = jest
      .spyOn(globalThis, "fetch")
      .mockImplementation(async () =>
        Response.json({ error: { message: "busy", type: "server_error" } }, { status: 503 }),
      );
    await expect(runtime.transcribeVideoPart(audio)).rejects.toThrow();
    expect(request).toHaveBeenCalledTimes(1);
  });
});
