const assert = require("node:assert/strict");
const { test } = require("node:test");
const { getBuiltInTemplatePublication, renderEmailTemplate } = require("../dist/index.cjs");

test("usage announcements render progress and a specific action without changing normal announcements", () => {
  const publication = getBuiltInTemplatePublication("announcement");
  const input = {
    branding: { primaryColor: "#214fc7", companyName: "Example" },
    subject: publication.subject.en,
    document: publication.content.en,
    variables: {
      title: "Voice Mentor",
      content: "2 hours remaining",
      button_link: "https://example.test/settings?tab=organization",
    },
  };
  const usage = renderEmailTemplate({
    ...input,
    announcement: { buttonLabel: "View usage", progress: 80 },
  });
  assert.match(usage.html, /width:80%/);
  assert.match(usage.html, /View usage/);
  assert.match(usage.text, /2 hours remaining/);
  assert.match(usage.text, /settings\?tab=organization/);
  assert.match(renderEmailTemplate(input).html, /Open notifications/);
});
