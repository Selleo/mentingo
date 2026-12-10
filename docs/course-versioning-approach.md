# Course versioning — agreed approach

Decisions and approach for course versioning, refining the requirements document
"Mentingo — wersjonowanie kursów: wymagania" (8.12.2026). Where the two differ, this document wins.

## Decisions

| Topic                                  | Decision                                                                                                                                                                         |
| -------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Publication types                      | Two: **wording publish** (minor, `x.y` → `x.(y+1)`) for wording, translations and media; **structural publish** (major, `x.y` → `(x+1).0`) for structure and assessment changes. |
| Not started learners                   | Always start on the newest published version. Newly enrolled learners too.                                                                                                       |
| In-progress learners                   | Stay on the version they started. They can switch to the newest version themselves.                                                                                              |
| Admin-forced switch                    | Admins can force in-progress learners onto the newest version (needed for compliance training).                                                                                  |
| Progress on switch                     | A lesson keeps its completion only if it is identical in both versions. Any difference (content, translations, media, quiz, settings) means the lesson must be done again.       |
| Completed learners                     | Keep their completion. History of every version is retained: which version a learner completed, and their answers and results in each lesson of that version.                    |
| Drafts                                 | One draft per course, persisted in the database, visible only to editors.                                                                                                        |
| Wording publish scope                  | Applies only to the current version, not to older versions learners may still be on.                                                                                             |
| Shared courses                         | Receiving tenants get new versions only on publish. Version-aware sharing is phase 2.                                                                                            |
| Completed learner reopening the course | Sees the version they completed (read-only), with a "newer version available" banner and an option to start it.                                                                  |
| Reports                                | One row per learner per course with a "completed version" column and a version filter; full per-version history in the learner detail view.                                      |
| Existing data                          | On rollout every course gets version 1.0 built from its current content. Completions from before the rollout are shown as "before versioning", not 1.0.                          |

## Approach

### Each version is a frozen set of content rows

- The `courses` row stays the single, stable course: ID, short ID, slugs, enrollments, settings and discussions do not change between versions.
- New table `course_versions`: `course_id`, `major`, `minor`, `status` (`draft` / `published`), `notes`, `published_by`, `published_at`, `tenant_id`.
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
- An admin-forced switch runs as a background job (outbox + BullMQ) and notifies affected learners.

### Version resolution

- One central place decides which version a request sees: the learner's run version, the current published version for learners without a run, or the draft for editors in edit or preview mode.
- Every read of chapters/lessons by course goes through it.

## Delivery stages

Each stage is mergeable on its own and leaves the product working. Stages 1–2 change no behaviour. From stage 3 on, versioning is switched on per tenant through a platform setting, so it can be merged before it is complete; it is turned on for customers after stage 5.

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
- `courses.available_locales` is shared by all versions.

### Stage 3 — Draft and structural publish

- Draft created on first edit of a published course by copying the current version (files referenced, not copied); "preparing draft…" state while the copy runs.
- Editor, preview, AI course generation and the assistant work on the draft.
- Discard draft.
- Structural publish: draft becomes the new current version; learners who haven't started get it; in-progress learners stay on their version through their run.
- Shared courses: master-course sync reads only from the current published version, never from the draft.
- Activity log entries for publish and discard.

Done when: an editor can change a course without learners seeing it, publish 2.0, and learners in progress on 1.0 keep working on 1.0 with their results intact.

Decisions made while building it (backend only; the editor UI is separate work):

- Versioning is switched on per tenant with the `courseVersioningEnabled` platform setting (`PATCH /api/settings/admin/course-versioning`). While it is off, content is edited in place as before.
- A draft is needed only once a learner has started the current version (has a run on it). Until then the current version is edited in place, so new courses are authored as today.
- Drafts are started explicitly with `POST /api/course/:courseId/versions/draft`; there is no implicit draft on first edit and no ID redirection. A content edit sent to a version that needs a draft is rejected with `courseVersion.errors.draftRequired`, an edit sent to the published version while a draft exists with `courseVersion.errors.editDraftInstead`, and older versions are never edited (`courseVersion.errors.versionFrozen`).
- `GET /api/course/:courseId/versions` returns the current version, the draft, whether learners started and whether a draft is required. `POST .../versions/draft/publish` (optional notes) publishes the draft as the next major version; `DELETE .../versions/draft` discards it.
- The draft is copied in one transaction through the course copy pipeline in a `version-draft` mode: chapters and lessons keep their `lineage_id`; files and SCORM storage are referenced, not copied; the draft gets its own resource rows over the same files, so editing or archiving a draft resource never affects the published version; live training lessons are copied and keep pointing at the same live training; AI Mentor knowledge documents are copied.
- SCORM-type courses (one course-level package) cannot have drafts yet; a new SCORM version means uploading a new package. Courses received through sharing cannot have drafts.
- Course details (title, description, media, settings, availability) are not versioned and keep applying immediately.
- On publish the course's stored chapter count and duration are refreshed from the new version, its lessons are reindexed for search and a `CourseVersionPublishedEvent` is published. Shared courses sync on that event; edits to draft rows no longer queue syncs. While a draft exists, duration refreshes update the draft's chapters and lessons but keep the published version's course total.
- Activity log entries for start, publish and discard wait for the UI work, because the web app maps every activity log action exhaustively.
- Error keys under `courseVersion.errors.*` still need entries in the web locale files.

### Stage 4 — Change detection and wording publish

- Lesson comparison by `lineage_id` between two versions: added, removed, changed, identical; and whether a change is structural/assessment or wording-only.
- Publish dialog listing the changes and the lessons learners will have to redo if they switch.
- Wording publish: allowed only for wording-only drafts; applies changes in place to the current version and increments the minor number.

Done when: a typo fix goes out as 2.1 without creating a new version, and a structural change cannot be published as wording.

### Stage 5 — Version history and learner switch

- Relaxed uniqueness on `course_learning_states`: one current run per learner per course, plus closed runs.
- Learner switch to the newest version: close the old run, open a new one, carry over completions of identical lessons with their original dates.
- In-progress learner banner "newer version available" with the switch action.
- Completed learner reopening the course sees their completed version read-only, with the banner and an option to start the new version.

Done when: a learner can move from 1.0 to 2.0 keeping identical lessons, and both runs with their answers remain queryable. Versioning can be turned on for customers.

### Stage 6 — Admin-forced switch

- Admin action to force in-progress learners (all, or a selection) onto the newest version.
- Runs as a background job (outbox + BullMQ) using the stage 5 switch logic; notifies each affected learner.
- Activity log entry with the version number and the number of affected learners.

### Stage 7 — Reports and certificates

- Course reports: "completed version" column and version filter.
- Learner detail: history of all runs per version, with lesson results and quiz answers per version.
- Certificates record and display the version they were issued for.

### Phase 2 — Version-aware sharing

- Receiving tenants get versions on publish, with their own version history and learner pinning.
