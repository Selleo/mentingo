# AI Course Translation

## Business Overview

AI course translation helps course authors prepare multilingual training without manually copying every course, chapter, lesson, quiz, AI Mentor, and AI Judge field into each language version.

HR and L&D teams can add a supported language to a course and ask Mentingo to generate the content that is still missing. Existing translations remain intact, while generated content is assigned to the corresponding authoring field so the translated course remains structurally consistent with its base-language version.

## Who Uses It

- HR and L&D course administrators translate onboarding, compliance, and skills training for multilingual learner groups while retaining control of the authored course.
- Content creators with permission to update their own courses fill translation gaps before publishing or assigning localized learning content.

## Feature Functions

- Generate missing translations for an added course language.
- Cover course structure, lesson content, quiz content, AI Mentor instructions, and structured AI Judge configuration where translations are missing.
- Preserve translations that an author supplied before or during generation.
- Show progress while a course is translating and resume from completed work after a temporary interruption.
- Keep generated translations attached to their exact source fields even when an AI provider returns results in a different order.
- Reject incomplete, duplicated, unknown, or malformed AI results before any generated values are saved.
- Support either Mentingo's core AI provider or a configured Luma-connected AI runtime.

## End-User Value

HR and L&D teams can deliver the same training across language groups faster, with less repetitive authoring work. Field-level result validation reduces the risk of publishing a course where a lesson body, title, quiz option, or assessment instruction appears in the wrong place.

## How It Works

An authorized course author adds or selects a non-base course language and chooses **Generate missing translations**. After confirmation, Core starts a background job. The course editor and overview show progress for the selected language. Authors can leave and return while it runs, and the course refreshes once the translations are saved.

Mentingo sends groups of missing fields to the configured AI runtime. Each field has an opaque item identifier. The AI response must return every identifier exactly once and preserve required rich-text structure. A group is saved as a checkpoint only after it passes those checks. Authors see generated content when the entire current set of missing translations can be saved together.

For temporary provider errors, Core retries within a fixed budget and reuses validated results. If the run stops, the same generation action can resume it. Core checks that each checkpoint still matches the source and context used to generate it. When an author edits content during generation, Core reuses unaffected checkpoints and preserves target fields the author has filled.

Generation is unavailable for the course's base language, for languages not added to the course, and while the master course content cannot be edited.

## Key Technical Context

- The editor and course overview start and observe a translation job through the generated Core API client. The previous synchronous endpoint remains available for existing callers.
- Core checks the caller’s course-update permission and the requested language. The worker rechecks the initiating author’s access before generating and before applying.
- A tenant-scoped run and outbox event are written together. The outbox enqueues a BullMQ job using the dispatch ID. Concurrent starts for the same course and language share an active run.
- Core checkpoints only validated results. Keys include the field, its source value and the context that affects the translation. A claim counter fences writes from an older worker.
- The worker’s final transaction checks the live course against those keys and saves the ready translations and completion state together. Luma’s structured-output validation and fallback route are unchanged.

## Test Evidence

The focused API tests exercise field matching, structure checks, Luma fallback and preservation of authored fields. The job E2E case starts Core with PostgreSQL and Redis and injects a provider rate limit after valid batches have been checkpointed. It checks that restarting the worker reuses those batches, keeps the author’s concurrent target edit and saves the complete course locale. The scripted response verifies recovery and persistence. Translation wording and context require a separate real-provider run.
