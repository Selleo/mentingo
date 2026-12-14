import { requireDefined } from "@repo/shared";

import { test as base } from "../../fixtures/test.fixture";

import type { EmailTemplateFactory } from "../../factories/email-template.factory";
import type { CreateEmailTemplateBody } from "~/api/generated-api";

type CreatedEmailTemplate = Awaited<ReturnType<EmailTemplateFactory["create"]>> & { id: string };

type EmailTemplateFixtures = {
  emailTemplateFactory: EmailTemplateFactory;
  createEmailTemplate: (input?: Partial<CreateEmailTemplateBody>) => Promise<CreatedEmailTemplate>;
};

export const test = base.extend<EmailTemplateFixtures>({
  emailTemplateFactory: async ({ factories }, use) => {
    await use(factories.createEmailTemplateFactory());
  },
  createEmailTemplate: async ({ emailTemplateFactory, cleanup }, use) => {
    // Called inside withWorkerPage, after browser cookies are synced to the API client.
    await use(async (input) => {
      const template = await emailTemplateFactory.create(input);
      const id = requireDefined(template.id, "Created email template has no id");
      cleanup.add(() => emailTemplateFactory.delete(id));
      return { ...template, id };
    });
  },
});

export { expect } from "../../fixtures/test.fixture";
