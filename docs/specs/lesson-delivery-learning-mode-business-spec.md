# Lesson Delivery And Learning Mode Business Spec

## Business Overview

Lesson delivery and learning mode are the learner-facing course experience. They let learners start a course, move through lessons, complete activities, respect sequencing rules, and build measurable progress toward course completion.

For HR and L&D teams, this is where assigned training becomes evidence of learning activity. The feature guides learners through the intended flow, prevents premature access when sequencing is enabled, and records progress for later reporting.

The main workflow starts when a learner opens a course and chooses to start or continue learning. Mentingo opens the right lesson, renders the correct lesson type, tracks active learning time, completes lessons when the rules are satisfied, and moves the learner through the course.

For courses with optional repetition enabled, a learner can explicitly start again after completing the course. Fresh learning progress is kept separately from the accepted completion until the repetition finishes and replaces it. Returning to the course resumes that same repetition. Existing content and resume rules continue to apply. See [Course Repetition](course-repetition-business-spec.md).

## Who Uses It

- Learners take course lessons, answer quizzes, complete embedded or SCORM content, and continue training.
- L&D administrators configure sequencing and course settings that shape the learner flow.
- Content creators preview the learning experience before or after publishing.
- Reporting users rely on the resulting progress, completion, and learning-time data.

## Feature Functions

- Start or continue a course from the course overview.
- Render content, quiz, AI mentor, embed, SCORM, and live training lessons.
- Control lesson videos with focused keyboard shortcuts for play, seeking, volume, mute, restart, and fullscreen.
- Show watched and missed chunks across lesson videos when video completion tracking is enabled.
- Warn learners before leaving an incomplete lesson with required video content and offer a direct way to continue watching.
- Resume the most recently active incomplete video, or the next eligible incomplete video, from the saved watched position.
- Require learners to listen to lesson audio recordings when audio completion tracking is enabled, with listened chunks, a leave warning, and resume from the saved listened position.
- Navigate to previous and next lessons from the learner lesson page.
- Browse eligible public courses before enrollment when an administrator enables course previews, with an enrollment prompt on quiz lessons.
- Enforce lesson sequencing when ordered completion is enabled.
- Keep later lessons locked after unmet requirements, such as a failed required quiz.
- Mark lessons complete automatically or after lesson-specific completion criteria.
- Update chapter and course progress as lessons are completed, with one completion status and progress percentage shown alike on course cards, the course page, the lesson sidebar, the certificate card, and the dashboard.
- Keep a completed course completed when authors later add or remove chapters, so earned completion and certificates stay valid while new chapters show as not yet finished.
- Present chapter progress in the learner's interface language with correct singular and plural forms.
- Track active lesson time while the learner studies.

## End-User Value

Learners get a clear, guided training experience instead of disconnected content pages. HR and L&D teams get more reliable progress and completion data because lesson access, completion, and navigation follow explicit rules.

Learning-time tracking adds another reporting signal, helping teams understand both completion and time investment.

## How It Works

Outside learning mode, authorized course editors can add lessons from each chapter and edit the current lesson in place. Content and quiz edits must finish saving before the author enters learning mode. New lessons and other lesson forms require the author to save or discard changes first. Opening an AI Mentor lesson to edit its configuration does not start a learner conversation. A course with a draft can use different lesson IDs for the author and the learner. When an editor switches views, Mentingo checks the version pairing against the visible table of contents before opening the corresponding lesson. The [curriculum and lesson builder](curriculum-lesson-builder-business-spec.md) describes saving and conflict resolution.

The lesson page loads the selected course and lesson in the active content language. It shows the lesson content, chapter context, navigation controls, and the course lesson sidebar. In the sidebar table of contents, each lesson exposes its status (completed, in progress, not started, blocked, awaiting review, or failed) as text through the same shared progress badge the course overview uses, so the status is not conveyed by icon color alone; the text is visually compact (screen-reader only) to fit the dense sidebar, and the lesson currently open is marked as the current page for assistive technology. A quiz lesson whose latest graded attempt did not pass is shown as failed (a distinct crossed-circle icon, not only a different color), even if retakes remain, and it stays failed while a retake is in progress; it is still not completed for chapter and course progress, "continue learning" still leads back to it, and it becomes completed once a later attempt passes. A quiz still waiting for reviewer grading stays awaiting review rather than failed. Skipped lessons are not represented because the product has no skip concept yet. When an administrator or content creator enters learning mode from the course overview, Mentingo returns the course panel to the table of contents so an admin-only Statistics tab cannot leave the learner view empty.

Moving between lessons reloads the selected lesson's learner-specific state before its content is mounted. This keeps the progress strip and video resume position aligned with the latest saved watched ranges instead of briefly reusing another lesson's player state or an older cached response.

When public course previews are enabled for the organization, signed-in learners can open published, unarchived free course lessons without enrolling. Preview navigation bypasses lesson sequencing. Students with AI access can chat with their own AI Mentor and restart a preview conversation; quizzes and learning-progress updates still require enrollment. On quiz lessons, a notice explains that enrollment unlocks quizzes and saved learning progress, with a direct enrollment action. Administrators previewing quiz lessons see an explanation and a Learn-mode action. Other lesson types show neither preview notice nor its action, keeping browsing focused on the lesson. Starting Learn mode uses the existing course enrollment flow. Paid course access and anonymous access retain their separate rules.

Public, unenrolled AI Mentor previews can create an owned conversation and its welcome message without starting lesson progress or enrollment. Preview retakes archive only that conversation and do not reset progress or emit lesson-completion reactions. Access to preview chat is checked again before streaming, so disabling organization previews revokes access for otherwise ineligible students. Course editors can type in their own active AI Mentor conversation while previewing. Completed conversations show the existing Retake action instead of a disabled composer; restarting requires confirmation that the previous lesson progress will be reset. Preview mode keeps grading and voice-mentor actions disabled, and statistics replays remain read-only. The task-description dialog opens in previews and statistics, showing an explicit empty state when the lesson has no saved task description. Learning-time reporting requires active enrollment, and preview does not save video coverage, quiz attempts, or completion. SCORM lessons play in preview for signed-in users with preview access, using an unsaved runtime; live training and guest SCORM previews show only the lesson description.

Each lesson type has its own completion behavior. Content and embed lessons can complete when opened or when required video or audio content finishes. Quiz lessons depend on quiz submission and passing rules. AI mentor, SCORM, and live training lessons use their own lesson-specific state. When sequence mode is enabled, Mentingo blocks access to later lessons until earlier lessons are complete.

For content videos, opening the video focuses the player so learners can use familiar playback shortcuts while the player is active, without those shortcuts taking over the rest of the lesson page. When video completion tracking is enabled, the lesson also shows a segmented progress strip with one part per video, helping learners spot which parts they have watched and which parts they still missed. A video segment turns green after the learner has watched enough of that video to satisfy the completion threshold.

When a required-video lesson has started but is not complete, Mentingo explains below the progress strip that the learner must watch the entire video or all videos. Leaving through in-app navigation opens a confirmation dialog with an option to exit or continue watching. Continue watching keeps the learner on the lesson, returns to the most recently active incomplete video, and resumes from the current or saved unwatched position. Pausing after continuing stops coverage collection immediately, while any progress already watched is saved in order without a delayed background update. Learners can remember their decision for the course; the preference is kept locally for that learner and course.

Audio completion tracking is a separate course setting, off by default, that works like video completion tracking for uploaded audio recordings in content lessons. When it is enabled, a content lesson with audio no longer completes on open: each audio player shows its listened chunks, the lesson shows an audio progress strip with one part per recording, and the lesson completes once the learner has listened to 90% of every recording. When both video and audio tracking are enabled, every required video and every required recording must be finished. The leave warning and continue action cover both kinds of media and resume the selected recording from its saved listened position. SCORM courses cannot enable it.

While the learner studies, the page also runs the learning-time tracker. Completion events update lesson, chapter, and course progress and can trigger downstream completion behavior such as certificates, reporting updates, and the course-finished notification. Those course-level side effects happen when the course changes from incomplete to completed; repeated saves or runtime commits do not create another completion notification. The course progress card shows completed and total chapter counts in the interface language.

A course counts as completed from the moment the learner finishes every chapter, and that status is what every course view shows. If an author later adds a chapter, the learner keeps the completed course and certificate, sees 100% progress, and sees the new chapter as not yet finished; working through it does not take the completion away. If an author removes chapters, learners who have now finished everything that remains are recognized as having completed the course. A chapter without lessons has nothing to finish, so it does not count as a chapter: it is left out of the chapter count and progress learners see, emptying a chapter can complete the course for learners who finished every other chapter, and a course with no chapters that have lessons is never completed. Progress changes caused by removed content are recorded under the author who removed it (or the learner, if that author's account no longer exists), with the learner named in the activity log, and a completion recorded this way keeps the course language the learner last answered in. Only reopening a lesson, for example through a SCORM reset, takes a completion back. While a learner repeats a course, the course page and lesson sidebar show the progress of the repetition, and the earlier completion and certificate stay in place.

## Key Technical Context

- Learner lesson UI lives in `apps/web/app/modules/Courses/Lesson`.
- The route is `/course/:courseId/lesson/:lessonId`.
- Lesson rendering is centralized in `LessonContentRenderer`.
- Rich-text lesson videos use the shared `VideoPlayer` component for playback controls, focused keyboard shortcuts, and watched-range tracking.
- Video completion tracking stores watched ranges per lesson video, serializes overlapping pause saves, ignores paused or detached player instances, and treats 90% watched coverage as completed.
- Courses without an explicitly stored video-completion setting use the enabled default consistently when lessons are read and progress is saved.
- Audio completion tracking (`audioCompletionTrackingEnabled`, disabled by default) stores listened ranges per lesson audio recording in `lesson_audio_progress` through `POST /api/lesson-audio-progress`, with the same playback-rate plausibility checks, 90% threshold, and course-repetition scoping as video. Lesson completion for tracked media is decided in `apps/api/src/lesson-media-completion`, which requires every referenced tracked video and audio recording to be finished.
- Creating or updating rich-text lessons synchronizes referenced file and video attachments; lesson delivery also repairs a missing attachment relation before returning learner progress metadata.
- The learner leave guard uses the existing watched-range snapshots and blocks only client-side navigation for incomplete required-video lessons.
- Lesson access and progress updates use `PERMISSIONS.LEARNING_PROGRESS_UPDATE` and `PERMISSIONS.LEARNING_MODE_USE`.
- Progress updates are handled through `apps/api/src/studentLessonProgress`.
- Course completion is the stored completion date of the enrollment. `CourseCompletionService` is the only writer and withdraws it only for a reopened lesson; lesson progress and content changes update the finished-chapter count without withdrawing completion.
- Course APIs return `isCompleted` and `progressPercentage` from the shared helpers in `apps/api/src/courses/utils/course-progress-sql.ts` (100% when completed, otherwise finished over current chapters that have lessons, capped at 100%). The web app reads these fields instead of comparing chapter counts; `isCourseAttemptCompleted` covers repetitions in progress.
- Removing a lesson or chapter, or a course-copy sync that removes chapters or lessons or moves a lesson to another chapter, recounts affected learners' stored progress in the background: the outbox (`DeleteChapterEvent`, `CourseProgressRecountRequestedEvent`) queues a `course-progress-recount` BullMQ job that recounts learners in pages, one short transaction per learner, and retries only learners whose recount failed. A sync that moves a lesson also moves learners' progress of that lesson to its new chapter and recounts both chapters. Recount events carry the removing user (`actorId`; the target course author for a sync), and chapter- and course-finished events the recount causes name that user. Progress shown right after a removal can lag by a few seconds; no completion is withdrawn meanwhile.
- Learning-time tracking uses `apps/web/app/hooks/useLearningTimeTracker.ts` and `apps/api/src/learning-time`.

## Test Evidence

- Web E2E coverage verifies starting learning, continuing to the next content lesson, opening lessons out of order when sequence is disabled, blocking skipped lessons when sequence is enabled, keeping the next lesson locked after a failed required quiz, submitting and retaking quizzes, completing embed lessons, accessing AI mentor entry points, and SCORM launch/resume/completion behavior.
- API e2e coverage verifies that the course detail reports a quiz lesson as failed after a failed graded attempt, still failed after a retake is started, failed after a reviewer grades an attempt as not passed (awaiting review before that), and completed once a later attempt passes.
- Web unit coverage verifies the learning-mode reset from Statistics to the table of contents, the sidebar table of contents exposing each lesson's status as text (including failed quizzes) and marking the open lesson as the current page, the segmented lesson video progress strip, watched chunk rendering, 90% green completion state, and live updates from the video tracker.
- Focused frontend coverage verifies the required-video warning, leave dialog actions and remembered preference, and resuming the selected video from its saved position.
- Focused preview component tests verify enrollment and Learn-mode actions on quizzes, absence of the notice on every other lesson type for learners and administrators, public/free eligibility, preview entry points, restricted live-training and guest SCORM mounting, unsaved SCORM preview mounting for signed-in users, full AI Mentor preview rendering, active-thread preview messaging, read-only statistics replays, and task-description empty states. API preview tests exercise read-only lesson delivery, quiz redaction, progress-write denial, and learning-time/video safeguards. HTTP preview coverage checks setting permissions and the public/private/draft/archived/paid/anonymous access matrix. A focused API HTTP test passed for student-owned mentor preview creation and retake with no enrollment, Learn-mode entry, or progress rows; welcome generation was mocked. Browser preview E2E has not been run.
- API E2E coverage in `apps/api/src/studentLessonProgress/__tests__` verifies chapter and course completion events, reopening and resetting lessons, lesson-start rules per lesson type, queued recounting after lesson and chapter removal (including a learner whose only finished chapter was removed, a chapter whose last lesson was removed, a course whose every chapter was removed, and the removing admin named on the resulting events), and that a completed course stays completed at 100% after a chapter is added. Web unit coverage verifies the progress card keeps a completed course finished after a chapter is added.
- API E2E coverage verifies quiz feedback visibility rules, lesson completion restrictions for authors/admins outside learning mode, admin/content-creator learning-mode behavior, quiz submission rules, quiz lesson deletion with submitted answers, and learning-time queue processing.
