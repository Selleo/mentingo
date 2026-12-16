# Course versioning — agreed approach

Decisions and approach for course versioning, refining the requirements document
"Mentingo — wersjonowanie kursów: wymagania" (8.12.2026). Where the two differ, this document wins.

## Decisions

| Topic                                  | Decision                                                                                                                                                                                                                                                                                                    |
| -------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Publication types                      | Two: **wording publish** (minor, `x.y` → `x.(y+1)`) for wording, translations and media; **structural publish** (major, `x.y` → `(x+1).0`) for structure and assessment changes.                                                                                                                            |
| Not started learners                   | Always start on the newest published version. Newly enrolled learners too.                                                                                                                                                                                                                                  |
| In-progress learners                   | Stay on the version they started. They can switch to the newest version themselves.                                                                                                                                                                                                                         |
| Admin-forced switch                    | Admins can force in-progress learners onto the newest version (needed for compliance training).                                                                                                                                                                                                             |
| Progress on switch                     | A lesson keeps its completion only if its content is identical in both versions. Any difference (content, translations, media, quiz, settings) means the lesson must be done again. A lesson that only moved (new position or chapter) keeps its completion, unless the course unlocks lessons in sequence. |
| Completed learners                     | Keep their completion. History of every version is retained: which version a learner completed, and their answers and results in each lesson of that version.                                                                                                                                               |
| Drafts                                 | One draft per course, persisted in the database, visible only to editors.                                                                                                                                                                                                                                   |
| Wording publish scope                  | Applies only to the current version, not to older versions learners may still be on.                                                                                                                                                                                                                        |
| Shared courses                         | Receiving tenants get new versions only on publish. Version-aware sharing is phase 2.                                                                                                                                                                                                                       |
| Completed learner reopening the course | Sees the version they completed (read-only), with a "newer version available" banner and an option to start it.                                                                                                                                                                                             |
| Reports                                | One row per learner per course with a "completed version" column and a version filter; full per-version history in the learner detail view.                                                                                                                                                                 |
| Existing data                          | On rollout every course gets version 1.0 built from its current content. Completions from before the rollout are shown as "before versioning", not 1.0.                                                                                                                                                     |

## Approach

### Each version is a frozen set of content rows

- The `courses` row stays the single, stable course: ID, short ID, slugs, enrollments, settings and discussions do not change between versions.
- New table `course_versions`: `course_id`, `major`, `minor`, `status` (`draft` / `published`), `published_by`, `published_at`, `tenant_id`.
- Chapters belong to a version (`chapters.course_version_id`); lessons, assessments, AI Mentor, AI Judge and SCORM stay attached through chapters and lessons as they are today.
- A published version's rows are never edited structurally and never deleted while anyone is on it or has results on it. This keeps learner progress, quiz attempts and answers, and AI Mentor results intact for every version.
- Serving old versions does not need a separate rendering or grading path: quiz, AI Mentor, AI Judge and SCORM code keep working on normal rows.

Rejected alternatives:

- **JSON snapshot of each version, live rows for the current one.** Serving in-progress learners from older versions would need a second rendering and grading path over JSON for every lesson type.
- **Draft as a JSON overlay over published rows.** Every editor write path would have to be rewritten.
- **Draft/published flag on every content row.** Every query in the product would have to be changed.

### Lesson identity across versions

- Each copied lesson (and chapter) gets a new row ID plus a stable `lineage_id` shared with its predecessor.
- `lineage_id` is used to carry progress over on switch, to show which lessons changed, and to report on a lesson across versions.

### Draft

- At most one draft per course: unique `course_versions (course_id) where status = 'draft'`.
- Created on first edit of a published course as a copy of the current version, reusing the course copy pipeline (`CourseTransferService.copyCourseIntoExistingCourse`), with files referenced rather than copied.
- The editor edits the draft rows as it edits a course today. Learners never see the draft.
- Discarding the draft deletes its rows.
- AI course generation and the assistant write to the draft and never publish.

### Publishing

- **Structural publish**: the draft becomes the new current published version and is frozen. Learners who haven't started move to it.
- **Wording publish**: allowed only when the draft has no structural or assessment changes (system-checked). The draft's text and media changes are applied in place to the current version's rows, the minor number is incremented, and the draft is closed. Learners on the current version see the fix immediately.
- The publish dialog lists added, removed and changed lessons and states which lessons learners will have to redo if they switch.
- Publish, discard and forced switch are recorded in activity logs with the version number.

### Learner runs and version history

- `student_courses` stays the enrollment record.
- `course_learning_states` becomes the record of a learner's run through a specific version and gets `course_version_id`. Its uniqueness is relaxed so history accumulates: one current run per learner per course, plus closed runs (completed, switched away, repetition).
- Lesson progress, quiz attempts and AI Mentor progress stay tied to the run and to the version's lesson rows, so results of every version remain queryable.
- Certificates record the version they were issued for.

### Switching versions

- The same logic serves a learner's own switch and an admin-forced switch.
- The old run is closed; a new run on the newest version is created. Lessons whose content is identical in both versions (matched by `lineage_id`) keep their completion with the original date; everything else starts as not completed.
- A lesson's position is compared separately from its content. Lessons that changed chapter, or changed order relative to the other lessons in both versions (the fewest lessons that explain the new order), are "moved"; lessons that only shifted because others were added or removed around them are not. Moved lessons keep their completion unless `lessonSequenceEnabled` is on. Any moved lesson makes the draft a structural (major) change.
- An admin-forced switch runs as a background job (outbox + BullMQ) and notifies affected learners.

### Version resolution

- One central place decides which version a request sees: the learner's run version, the current published version for learners without a run, or the draft for editors in edit or preview mode.
- Every read of chapters/lessons by course goes through it.

## Delivery stages

Each stage is mergeable on its own and leaves the product working. Stages 1–2 change no behaviour. Versioning is always on for every tenant; there is no setting to turn it off.

### Stage 1 — Data foundation (no behaviour change)

- `course_versions` table with the draft uniqueness constraint.
- `chapters.course_version_id`, `lineage_id` on chapters and lessons.
- `course_learning_states.course_version_id`.
- Migration: every course gets a published 1.0 built from its current rows; every chapter is attached to it; every lesson and chapter gets its own `lineage_id`; existing runs point to 1.0. "Before versioning" is not stored: a run completed before its course's 1.0 `published_at` (the migration time for existing courses) counts as completed before versioning. This also covers runs created later from older enrollment completions.
- Course creation, duplication, import and sharing create 1.0 for new courses.

Done when: every course has exactly one published version and all existing tests pass unchanged.

### Stage 2 — Version resolution (refactor, no behaviour change)

- The central resolver: learner run version → current published version → draft for editors.
- Every read of chapters and lessons by course goes through it. Split into separate PRs by area: learner course view and lesson player; progress and completion; statistics, reports and dashboards; search, AI Mentor and retrieval; exports, sharing and SCORM export; MCP tools.
- A guard test that fails when a new query reads chapters by `course_id` without the resolver.

Done when: with one version per course the product behaves exactly as before; the audit list is closed.

Which version each area reads (`src/course-versions/course-version.sql.ts`):

| Viewer                                                                            | Areas                                                                                                                                                                                                                                        |
| --------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Learner (their run's version, or the current published version before they start) | Course view and lesson list, progress percentages, dashboard, next lesson, enrollment chapter progress, MCP student tools, global search lesson hits, integration training results, per-learner lesson totals in reports                     |
| Published                                                                         | Catalog, admin and creator course lists, course chapter count, sharing and archive export snapshot (so duplication copies the published version), SCORM export, integration course API, course lesson totals in report facts, list durations |
| Authoring                                                                         | Chapter and lesson management in the editor, translations, AI course authoring, duration estimate refresh, sharing sync into the receiving course                                                                                            |
| All versions (explicit)                                                           | Learner results in course statistics and reports, course deletion, certificate reset, SCORM import rollback, legacy progress binding, the free-course freemium setting                                                                       |

Queries that find a lesson's or chapter's siblings ("next lesson", "previous chapters") compare the version, not the course. Queries that go from a lesson up to its course need no resolution, because a lesson belongs to exactly one version.

Left for stage 3:

- Course-level stored values (`courses.chapter_count`, `courses.duration_estimates`) should be refreshed from the published version on publish, not from the draft while it is edited.
- The search index holds lessons of every version; old-version lessons are filtered out of results by the resolver, but stay indexed.
- `courses.available_locales` is shared by all published versions; a draft's language changes wait for its publish (see stage 3).

### Stage 3 — Draft and structural publish

- Draft created in the background on the first edit of a published course by copying the current version (files referenced, not copied); editing continues while the copy runs and the edit lands in the draft.
- Editor, preview, AI course generation and the assistant work on the draft.
- Discard draft.
- Structural publish: draft becomes the new current version; learners who haven't started get it; in-progress learners stay on their version through their run.
- "Started" means real progress: a run is started once it is completed or anything is recorded in it (an opened lesson, video or audio progress, quiz or SCORM attempts, AI mentor threads). Runs created by enrollment, the pre-versioning backfill or opening the course page are not started; a structural publish moves such open runs to the new version, and they do not make a draft required. A current run also counts progress of its course not yet attached to any run (recorded before the run existed). Learner progress writes hold a shared per-course lock that a publish takes exclusively before moving runs, so a run is never moved while its learner records first progress.
- Languages: adding or deleting a language while a draft exists changes only the draft (`course_versions.pending_available_locales`; editors see the draft's languages). Publishing the draft (structural or wording) makes them the course's languages and drops course texts in removed languages; discarding the draft leaves the course's languages untouched. Without a draft the course's languages change directly, as before.
- Learners can only open and record progress on lessons of the version they are on; completion counts only that version's chapters.
- Shared courses: master-course sync reads only from the current published version, never from the draft.
- Activity log entries for publish and discard.

Done when: an editor can change a course without learners seeing it, publish 2.0, and learners in progress on 1.0 keep working on 1.0 with their results intact.

Decisions made while building it (backend only; the editor UI is separate work):

- Versioning is always on; there is no per-tenant setting.
- A draft is needed only once a learner has started the current version (has a run on it). Until then the current version is edited in place, so new courses are authored as today.
- Drafts are started with `POST /api/course/:courseId/versions/draft`, either from the editor on the first change or by authoring paths that start one when it is required; there is no ID redirection. A content edit sent to a version that needs a draft is rejected with `courseVersion.errors.draftRequired`, an edit sent to the published version while a draft exists with `courseVersion.errors.editDraftInstead`, and older versions are never edited (`courseVersion.errors.versionFrozen`).
- `GET /api/course/:courseId/versions` returns the current version, the draft, whether learners started and whether a draft is required. `POST .../versions/draft/publish` publishes the draft as the next major version; `DELETE .../versions/draft` discards it.
- The draft is copied in one transaction through the course copy pipeline in a `version-draft` mode: chapters and lessons keep their `lineage_id`; files and SCORM storage are referenced, not copied; the draft gets its own resource rows over the same files, so editing or archiving a draft resource never affects the published version; live training lessons are copied and keep pointing at the same live training; AI Mentor knowledge documents are copied. Copied rows get their IDs up front and are inserted in batches, so starting a draft takes a fraction of a second even for large courses. Starting a draft returns every copied row's published ID paired with its draft ID (`copiedIds`; empty when the draft already existed).
- SCORM-type courses (one course-level package) cannot have drafts yet; a new SCORM version means uploading a new package. Courses received through sharing cannot have drafts.
- Course details (title, description, media, settings, availability) are not versioned and keep applying immediately.
- On publish the course's stored chapter count and duration are refreshed from the new version, its lessons are reindexed for search and a `CourseVersionPublishedEvent` is published. Shared courses sync on that event; edits to draft rows no longer queue syncs. While a draft exists, duration refreshes update the draft's chapters and lessons but keep the published version's course total.
- Starting, publishing (structural or wording) and discarding a draft are recorded in activity logs against the course (`start_course_draft`, `publish_course_version`, `discard_course_draft`), with the version number and publication kind.
- Error keys under `courseVersion.errors.*` still need entries in the web locale files.

### Stage 4 — Change detection and wording publish

- Lesson comparison by `lineage_id` between two versions: added, removed, changed, identical; and whether a change is structural/assessment or wording-only.
- Publish dialog listing the changes and the lessons learners will have to redo if they switch.
- Wording publish: allowed only for wording-only drafts; applies changes in place to the current version and increments the minor number.

Done when: a typo fix goes out as 2.1 without creating a new version, and a structural change cannot be published as wording.

Decisions made while building it:

- The draft is compared with the current version through the content snapshot used for copying (`src/course-versions/comparison`). Chapters and lessons are matched by `lineage_id`; questions, options and other lesson content are matched by what they are (their position and non-wording fields), because a wording-only draft has the same structure. IDs inside text (resource links, fill-in-the-blank markers) and the tenant host in resource links are normalised before comparing.
- Wording is an explicit list of fields: chapter and lesson titles, lesson content text, question prompt, title, description and feedback, choice option labels and feedback, true/false statements, scale labels, drag-and-drop labels, matching pairs and feedback range messages. Everything else is structural, including media: lesson files, attachments, images embedded in text and question images. Adding answer options in a new language adds rows, so it is structural too.
- `GET /api/course/:courseId/versions/draft/changes?language=` returns the change kind (`none`, `wording`, `structural`) and each lesson's status (`added`, `removed`, `identical`, `wording`, `structural`) with whether a learner who switches must redo it (added, reworded and structurally changed lessons).
- `POST /api/course/:courseId/versions/draft/publish-wording` is refused with `courseVersion.errors.structuralChanges` or `courseVersion.errors.noChanges`. Otherwise it writes the draft's wording onto the current version's rows (draft resource and blank IDs mapped back to the current version's), records every replaced value in `course_version_revisions` with the new minor number, bumps the minor number, removes the draft, refreshes durations and search for the reworded lessons (every lesson of the version when the draft changed the languages), and publishes `CourseVersionPublishedEvent`.
- A structural publish stays available for wording-only drafts, for editors who want learners on the old wording to keep it.

### Stage 5 — Version history and learner switch

- Relaxed uniqueness on `course_learning_states`: one current run per learner per course, plus closed runs.
- Learner switch to the newest version: close the old run, open a new one, carry over completions of identical lessons with their original dates.
- In-progress learner banner "newer version available" with the switch action.
- Completed learner reopening the course sees their completed version read-only, with the banner and an option to start the new version.

Done when: a learner can move from 1.0 to 2.0 keeping identical lessons, and both runs with their answers remain queryable.

Decisions made while building it:

- Runs that end become `closed` (`course_learning_states.kind`), with `closed_at` and a `close_reason` (`switched_version`, `replaced_by_repetition`). One open run per kind per learner and course; closed runs accumulate as history with their progress, quiz attempts and AI Mentor results. Completing a repetition now closes the replaced run instead of deleting it (and its progress).
- A switch only ever goes to the newest version; there is no switching back.
  - In progress: the run is closed as `switched_version` and a new current run starts on the newest version.
  - In a repetition: the repetition is closed and a new repetition starts on the newest version.
  - Completed: a repetition starts on the newest version even when course repetition is off; the completion and the completed run stay.
- Carry-over: only lessons that are identical in both versions (the stage 4 comparison) keep their completion, with the original date, quiz pass and score. Quiz attempts and AI Mentor conversations stay with the old run. Chapter and course progress are then recounted with the existing completion logic, so a switch can complete the course when nothing left differs.
- Progress recorded before runs existed is attached to the learner's current run before it is closed.
- `GET /api/course/:courseId/versions/mine` returns the learner's version, the newest version, whether they completed theirs, whether a newer one exists and how many lessons they would redo. `POST .../versions/mine/switch` performs the switch (`courseVersion.errors.alreadyOnNewestVersion`, `courseVersion.errors.notStarted`, `courseVersion.errors.notEnrolled`).
- A completed learner reopening the course sees the version they completed, because the resolver follows their run.

### Stage 6 — Admin-forced switch

- Admin action to force in-progress learners (all, or a selection) onto the newest version.
- Runs as a background job (outbox + BullMQ) using the stage 5 switch logic; notifies each affected learner.
- Activity log entry with the version number and the number of affected learners.

Decisions made while building it:

- `POST /api/course/:courseId/versions/force-switch` (optional `studentIds`) selects the enrolled learners still in progress on an older version: an open repetition, or a current run that is not completed. Learners who completed keep their completion and are never moved by a forced switch. It returns the number of learners queued.
- The request publishes `CourseVersionSwitchRequestedEvent`; its handler queues a `course-version-switch` BullMQ job keyed by the event, and the worker switches each learner in its own transaction with the stage 5 switch logic. Learners who completed, left the course or reached the newest version meanwhile are skipped; failed learners are retried on their own. The switch runs as the administrator who requested it (as the learner if that account no longer exists).
- Each forced switch publishes `CourseVersionSwitchedEvent` in the switch transaction. It is a new automation trigger (`course_version_switched`) with a built-in automation and email template in every language ("New course version - {{courseName}}", with course name, link and version number), created for existing tenants at startup like the other built-in automations. The trigger label and its version variable were added to the web locale files, and its icon to the automation builder.
- A learner's own switch sends no email.
- A forced switch is recorded in activity logs as `force_course_version_switch`, with the target version and the number of learners queued.

### Stage 7 — Reports and certificates

- Course reports: "completed version" column and version filter.
- Learner detail: history of all runs per version, with lesson results and quiz answers per version.
- Certificates record and display the version they were issued for.

Decisions made while building it:

- A certificate stores the number of the version the learner completed at that moment (`course_version_number`, e.g. "2.0"), so a later wording publish does not change it. A completion from before versioning started stores none; existing certificates have none. The number is printed under the course name on the PDF and on the shared certificate image ("Version 2.0" in every language), and returned by the certificate endpoints. The web certificate preview shows it too.
- The course learner progress report has two new columns: the version the learner works on (`learnerVersionNumber`; the newest one before they start) and the version they completed (`completedVersionNumber`; empty before versioning or while not completed). It can be filtered by the learner's version with `courseVersionId`; `GET /api/course/:courseId/statistics/versions` lists the published versions for the filter.
- `GET /api/course/:courseId/statistics/students/:studentId/version-history` lists every run of a learner through the course, closed ones included: kind, close reason, version number, start, completion (with whether it predates versioning), close date, and their result in every lesson of that run's version. Quiz answers per version stay available through the existing quiz result views, which work per lesson and therefore per version. It uses the same access rules as the other course statistics, including group manager scope.
- Report totals in the cross-course report facts still count the published version's lessons (see stage 2); per-learner totals by version are not changed.

### Phase 2 — Version-aware sharing

- Receiving tenants get versions on publish, with their own version history and learner pinning.

Decisions made while building it:

- The source snapshot carries the source course's current version, and each version of a receiving course records the source version it mirrors (`course_versions.source_course_version_id`).
- A sync whose source version is the one the receiving course already mirrors (wording publishes, course detail changes) updates the receiving course's current version in place, as before.
- A sync bringing a new source version (a structural publish) becomes a new major version of the receiving course when the receiving course is not a SCORM course and learners there have started its current version: the receiving course gets an empty draft, the sync's content mappings are cleared so it builds every chapter, lesson, question and resource anew in the draft, and the draft is published as the next major version. Learners in progress there stay on their version and can switch, as anywhere else. Otherwise the new source version is synced in place.
- Mirrored chapters and lessons take their source's `lineage_id`, so the receiving course's versions line up and a switch there keeps identical lessons.
- A receiving course synced before rollout records no mirrored source version; it counts as mirroring the source's first version. Its first sync after rollout records the mirrored version in place while the source is still on 1.x, and is treated as a new source version (the rule above) once the source is past its first major version.
- The receiving tenant's new version is published by the sync, not by a person, so it creates no activity log entry there.

### Web UI

- The course editor header shows a version bar, except for shared copies and SCORM courses: a version dropdown (the editable course, then every published version), the current version number, "Publish" and "Discard draft" while a draft exists, and "Move learners to newest version" from version 2.0 on.
- While a draft is required (learners started the current version and there is no draft), the curriculum can be browsed freely. The first change (typing, a toggle or choice, a file) goes through and starts the draft (`POST …/versions/draft`) in the background, with a "Preparing draft…" loading toast that is replaced by a confirmation once the editor is on the draft. Saves made meanwhile wait for the draft and are sent to it with the published IDs in their path and body replaced by the draft IDs from `copiedIds`; reads are left alone, so earlier versions stay viewable. A reorder starts the draft only when it is saved, since a draft started mid-drag would reload the list and drop the dragged item; it, and a change the page cannot see in advance, such as a confirmed delete, is refused by the API with `draftRequired`; that refusal starts the draft and the change is sent again to it, once. The editor then moves onto the draft with the same chapter and lesson open, and open forms keep their unsaved edits, with the IDs in them pointed at the draft. Adding or deleting languages and generating missing translations are hidden until the draft exists.
- Writes outside the editor follow the same content guard: attaching or detaching a library asset on a lesson, and adding or removing AI Mentor documents, are refused with the guard's errors on a version that can no longer change. Deleting a library asset is refused (`resourceLibrary.error.assetUsedByPublishedCourseVersion`) while any lesson of such a version uses it, because deletion rewrites those lessons and archives the file.
- Luma (AI course authoring) starts the draft itself when a request is sent for a course whose current version learners have started, so its proposals are made and applied against the draft. A request that targeted specific lessons or chapters is refused once with `draftStartedSelectAgain`, because its targets point at the published version. Preparing block anchors never writes to a version learners have started.
- The publish dialog compares the draft with the published version (`GET …/versions/draft/changes`): it lists changed lessons and how many lessons learners who switch must redo. A structural change can only be published as the next major version; a wording-only change can be published as a fix (next minor) or as the next major version; a draft without changes cannot be published.
- Enrolled learners with a newer version see a banner on the course page with the switch action and a confirmation that they cannot switch back; it says how many lessons they must redo, or that a completed learner starts the new version as a repetition.
- The course progress report shows the version column, the version filter and, when a learner row is clicked, the learner's version history once the course has more than one published version.
- API error codes `courseVersion.errors.*` are translated in every web language.

### Version history and read-only versions

- `GET /api/course/:courseId/versions/history` lists the published versions, newest first: number, publish date, publisher, how many learners have an open run on it, and its wording fixes (revisions). `GET /api/course/:courseId/versions/:versionId/content?language=` returns one published version's chapters and lessons as they are in that version: lesson text, quiz questions and choice options with the correct ones marked. Both need the same course-management access as the other versioning endpoints; drafts and versions of other courses are not found.
- The version bar's dropdown lists the published versions; choosing one opens it read-only in the editor (`/admin/beta-courses/:id?version=:versionId`), and choosing the editable course returns to editing. Comparing two versions and restoring one as a draft are still phase 2.

### Seed data

- `pnpm --filter=api db:seed-course-versions` (after `pnpm db:seed`) adds "Workplace Safety Essentials" to every seeded tenant: 1.0, a wording fix to 1.1 and a structural 2.0 that adds a lesson and changes a quiz. Six learners who can sign in (`user+versions+<journey>@example.com`, password `password`) cover each case: completed 1.1 with a 1.1 certificate, in progress on 1.1, switched from 1.1 to 2.0 (closed run kept), in progress on 2.0, completed 2.0 with a 2.0 certificate, and not started. It turns course versioning on for the tenant and skips tenants that already have the course.
