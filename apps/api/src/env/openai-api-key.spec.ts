import { resolveOpenAIKey } from "./openai-api-key";

describe("OpenAI key resolution", () => {
  const original = process.env;
  beforeEach(() => {
    process.env = { ...original, OPENAI_API_KEY: " server " };
  });
  afterEach(() => {
    process.env = original;
  });

  it("uses each tenant's own key before the server fallback", async () => {
    const getEnv = jest
      .fn()
      .mockResolvedValueOnce({ value: " first " })
      .mockResolvedValueOnce({ value: "second" });
    expect(await resolveOpenAIKey({ getEnv })).toBe("first");
    expect(await resolveOpenAIKey({ getEnv })).toBe("second");
    expect(getEnv).toHaveBeenCalledWith("OPENAI_API_KEY");
  });
  it("handles absent and blank tenant values", async () => {
    const getEnv = jest
      .fn()
      .mockRejectedValueOnce(new Error("Secret not found"))
      .mockResolvedValue({ value: " " });
    expect(await resolveOpenAIKey({ getEnv })).toBe("server");
    expect(await resolveOpenAIKey({ getEnv })).toBe("server");
    process.env.OPENAI_API_KEY = " ";
    expect(await resolveOpenAIKey({ getEnv })).toBeUndefined();
  });
});
