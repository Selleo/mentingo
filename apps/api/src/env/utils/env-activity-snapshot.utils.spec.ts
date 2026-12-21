import {
  ENV_ACTIVITY_SECRET_STATES,
  UNREADABLE_ENV_VALUE,
  buildEnvActivityDetails,
} from "./env-activity-snapshot.utils";

describe("buildEnvActivityDetails", () => {
  it("keeps login method switch values readable", () => {
    const details = buildEnvActivityDetails(
      ["MAGIC_LINK_LOGIN_ENABLED"],
      new Map([["MAGIC_LINK_LOGIN_ENABLED", "false"]]),
      new Map([["MAGIC_LINK_LOGIN_ENABLED", "true"]]),
    );

    expect(details).toEqual({
      previousValues: { MAGIC_LINK_LOGIN_ENABLED: "false" },
      updatedValues: { MAGIC_LINK_LOGIN_ENABLED: "true" },
    });
  });

  it("never exposes secret values, only whether they were set or changed", () => {
    const details = buildEnvActivityDetails(
      ["STRIPE_SECRET_KEY", "STRIPE_WEBHOOK_SECRET", "VITE_STRIPE_PUBLISHABLE_KEY"],
      new Map([
        ["STRIPE_SECRET_KEY", "sk_old"],
        ["STRIPE_WEBHOOK_SECRET", null],
        ["VITE_STRIPE_PUBLISHABLE_KEY", "pk_same"],
      ]),
      new Map([
        ["STRIPE_SECRET_KEY", "sk_new"],
        ["STRIPE_WEBHOOK_SECRET", "whsec_new"],
        ["VITE_STRIPE_PUBLISHABLE_KEY", "pk_same"],
      ]),
    );

    expect(details).toEqual({
      previousValues: {
        STRIPE_SECRET_KEY: ENV_ACTIVITY_SECRET_STATES.SET,
        STRIPE_WEBHOOK_SECRET: ENV_ACTIVITY_SECRET_STATES.NOT_SET,
        VITE_STRIPE_PUBLISHABLE_KEY: ENV_ACTIVITY_SECRET_STATES.SET,
      },
      updatedValues: {
        STRIPE_SECRET_KEY: ENV_ACTIVITY_SECRET_STATES.CHANGED,
        STRIPE_WEBHOOK_SECRET: ENV_ACTIVITY_SECRET_STATES.SET,
        VITE_STRIPE_PUBLISHABLE_KEY: ENV_ACTIVITY_SECRET_STATES.SET,
      },
      context: { integration: "stripe" },
    });
    expect(JSON.stringify(details)).not.toMatch(/sk_old|sk_new|whsec_new|pk_same/);
  });

  it("reports a removed secret as not set", () => {
    const details = buildEnvActivityDetails(
      ["OPENAI_API_KEY"],
      new Map([["OPENAI_API_KEY", "sk-openai"]]),
      new Map([["OPENAI_API_KEY", null]]),
    );

    expect(details).toEqual({
      previousValues: { OPENAI_API_KEY: ENV_ACTIVITY_SECRET_STATES.SET },
      updatedValues: { OPENAI_API_KEY: ENV_ACTIVITY_SECRET_STATES.NOT_SET },
      context: { integration: "openAI" },
    });
  });

  it("reports a value that cannot be decrypted as set, and overwriting it as a change", () => {
    const details = buildEnvActivityDetails(
      ["OPENAI_API_KEY", "MAGIC_LINK_LOGIN_ENABLED"],
      new Map([
        ["OPENAI_API_KEY", UNREADABLE_ENV_VALUE],
        ["MAGIC_LINK_LOGIN_ENABLED", UNREADABLE_ENV_VALUE],
      ]),
      new Map([
        ["OPENAI_API_KEY", "sk-openai"],
        ["MAGIC_LINK_LOGIN_ENABLED", "true"],
      ]),
    );

    expect(details).toEqual({
      previousValues: {
        OPENAI_API_KEY: ENV_ACTIVITY_SECRET_STATES.SET,
        MAGIC_LINK_LOGIN_ENABLED: ENV_ACTIVITY_SECRET_STATES.SET,
      },
      updatedValues: {
        OPENAI_API_KEY: ENV_ACTIVITY_SECRET_STATES.CHANGED,
        MAGIC_LINK_LOGIN_ENABLED: "true",
      },
      context: { integration: "openAI" },
    });
  });
});
