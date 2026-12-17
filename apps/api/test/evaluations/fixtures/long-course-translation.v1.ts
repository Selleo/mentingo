const topics = [
  "equipment handover",
  "visitor access",
  "maintenance scheduling",
  "incident reporting",
  "inventory reconciliation",
  "delivery inspection",
  "document retention",
  "training verification",
];

const procedure = [
  "Describe what you observed and distinguish the observation from a likely cause. Write down what you still need to verify before handing the case to someone else.",
  "Check the approved reference with the team lead. Never bypass the approval step, even if the request appears urgent or arrives from a familiar contact.",
  "Explain the next step to the person taking over. Record who owns the decision and when you will ask for an update. Leave unresolved items visible to the next shift.",
  "Compare the returned information with the original record. If two details conflict, stop and ask for confirmation. Keep the original entry and write the correction separately.",
];

function lesson(phase: string, first: number, lessonTopics: readonly string[] = topics) {
  const sectionIds = lessonTopics.map((_, index) => `AX-${first + index}`);
  const body = lessonTopics
    .map(
      (topic, index) =>
        `<h2 data-section="${sectionIds[index]}">${sectionIds[index]} — ${topic}</h2>` +
        `<p>During ${phase}, use this section to practice ${topic}. The exercise begins with a request from a colleague who does not have the full history. The goal is to deliver a clear decision and explain which details require follow-up.</p>` +
        procedure.map((paragraph) => `<p>${paragraph}</p>`).join("") +
        `<ul><li>Describe one detail you can confirm.</li><li>Name one open question for the next shift.</li></ul>`,
    )
    .join("");
  return {
    sectionIds,
    html:
      `<p>Welcome, {{firstName}}. Read the <a href="https://example.test/handbook#handover">handover reference</a> before starting.</p>` +
      body +
      "<table><thead><tr><th>Situation</th><th>Required response</th></tr></thead><tbody><tr><td>Missing approval</td><td>Stop and confirm the owner.</td></tr></tbody></table>",
  };
}

export const longCourseTranslationV1 = {
  id: "course-translation-long-en-pl-v1",
  lessons: [
    { ...lesson("the morning shift", 201), title: "Morning shift handover" },
    { ...lesson("the evening shift", 301), title: "Evening shift handover" },
  ],
  quiz: {
    title: "Which action is mandatory when the approval is missing?",
    options: [
      { label: "Stop and confirm the responsible owner.", isCorrect: true },
      { label: "Skip the approval if the shipment is late.", isCorrect: false },
    ],
  },
};

export const courseTranslationScaleV1 = {
  id: "course-translation-six-chapters-en-pl-v1",
  lessons: [
    "Preparation for the shift",
    "Evidence and records",
    "Team communication",
    "Escalation and exceptions",
    "Quality checks",
    "Closing the shift",
  ].flatMap((chapter, chapterIndex) =>
    Array.from({ length: 4 }, (_, lessonIndex) => {
      const firstTopic = (chapterIndex + lessonIndex) % topics.length;
      const secondTopic = (firstTopic + 3) % topics.length;
      return {
        ...lesson(chapter.toLowerCase(), 1000 + chapterIndex * 100 + lessonIndex * 10, [
          topics[firstTopic],
          topics[secondTopic],
        ]),
        title: chapter + " — " + topics[firstTopic],
        chapter,
      };
    }),
  ),
  quiz: longCourseTranslationV1.quiz,
};
