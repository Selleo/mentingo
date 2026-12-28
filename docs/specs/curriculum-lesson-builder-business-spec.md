# Curriculum And Lesson Builder Business Spec

## Business Overview

The curriculum and lesson builder turns a course outline into teachable learning content. Content creators structure courses into chapters and lessons, choose lesson formats, add resources, build quizzes, connect live training or SCORM content, and maintain translations for multilingual delivery.

For HR and L&D teams, the builder supports repeatable learning design. A compliance course can use chapters, reading material, and quizzes; a skills course can include AI mentor practice; and blended programs can combine self-paced lessons with live sessions.

The main workflow happens in the curriculum tab of the course edit page. A creator builds the course structure, configures each lesson, reorders content, and edits translated content while keeping the base-language structure consistent.

Creators can also choose which content-only chapters are available before normal course enrollment or purchase. This helps teams offer a preview of a paid course, or make selected chapters of a free course public when the platform allows visitor access to courses. Visitors who are not registered or logged in can open those free/public content lessons directly.

## Who Uses It

- Content creators build course chapters and lessons before publishing training.
- L&D administrators review and update curriculum structure for managed courses.
- Subject-matter experts contribute lesson content, quiz questions, embeds, or supporting resources.
- Learners consume the resulting chapter and lesson sequence in learning mode.

## Feature Functions

- Edit the title, text, formatting and block order of an existing content lesson directly on its lesson page.
- See pending, saving and saved states, retry a failed write and resolve overlapping edits before continuing.
- Create, edit, delete, and reorder chapters.
- Create, edit, delete, and reorder lessons inside chapters.
- Choose lesson types such as content, quiz, AI mentor, embed, SCORM, and live training where available.
- Add lesson resources including uploaded files, inline audio/podcasts, and embedded video or external content.
- Build quiz lessons with supported question types.
- Configure AI mentor lessons with mentor setup and preview behavior.
- Mark eligible content-only chapters as free previews for paid courses or public chapters for free courses.
- Let unregistered visitors read content lessons from eligible free/public chapters when visitor course access is enabled.
- Edit translated lesson and chapter content while keeping structure changes in the base language.
- Preserve learner progress dependencies when curriculum changes affect enrolled learners.

## End-User Value

The builder gives L&D teams flexibility to match training design to the learning objective. Teams can combine reading, practice, assessment, AI roleplay, external material, and scheduled sessions inside one course instead of forcing every topic into the same lesson format.

Multilingual structure rules protect consistency. Learners in different languages receive the same course shape, while editors can still maintain localized titles, descriptions, lesson text, and resources.

## How It Works

An author with permission to edit the course can open an existing content lesson outside learning mode. Enter or leaving the title saves it. Escape restores the saved title. Body edits save after a pause of 1.5 seconds, or after 10 seconds of continuous typing. Adding, moving, changing or deleting a block schedules a save after half a second. Leaving the editor or switching to learning mode waits for outstanding writes. A failed save keeps the text available for correction, retry or discard.

The editor follows the selected language and the course's editable version. When learning has started, the first edit starts or joins a draft. The published lesson stays available to current learners. The author still uses the normal publication workflow. A published or discarded draft cannot receive a late save from an old tab.

When someone else edits the same lesson, the editor can accept changes to untouched fields. If both people changed the title or both changed the body, the author can inspect the saved text and choose which changes to keep. The whole body counts as one field. An interrupted edit can be offered for recovery on reload in the same browser tab for up to 24 hours, subject to browser storage availability. Signing out clears recovery data.

Lesson creation, resource uploads, quizzes and AI-assisted authoring remain available in the curriculum builder.

Creators open the curriculum tab and work from a chapter-and-lesson tree. Selecting an item opens the relevant form on the side; adding a lesson first asks for the lesson type, then shows the type-specific fields.

For listening-based training, creators upload an audio file into a content lesson through the asset library or by dragging it into the editor. A successful upload becomes an inline player and can sit alongside text, images, video, or other audio blocks. Audio alone is valid lesson content. Saving and reopening the lesson preserves each player; learners with access to the lesson can play, pause, seek, and adjust volume using their browser's controls. Playback does not start automatically. Removing a player removes that occurrence from the lesson rather than deleting a shared file.

Audio uses the existing lesson resources rather than a separate podcast lesson type. Upload progress and failures remain visible in the existing upload queue, and playback errors appear beside the player. Supported containers/codecs and browser limitations are documented in `docs/content-lesson-audio.md`. Audio does not introduce a listening-percentage completion requirement; normal content-lesson completion rules remain in place.

When the selected language is the course base language, creators can change the curriculum structure. In non-base languages, structural controls are locked and the workflow focuses on translation-friendly edits. Mentingo uses this distinction to keep localized courses aligned without blocking content translation.

Some lesson types depend on broader platform configuration or course type. The UI shows the available options for the current course, and the API protects curriculum mutations with course update permissions.

Only chapters made entirely from content lessons can be opened as free or public chapters. In paid courses this keeps the existing free-preview behavior. In free courses the same switch and course chapter badge are labeled Public, and access only changes when the organization has enabled course access for visitors. When visitor course access is enabled, an unregistered or logged-out visitor can open content lessons in a free/public chapter with the public navigation visible at the top; unavailable lessons remain visible but greyed out. When admins turn visitor course access off, public chapter toggles on free courses are switched off so the course view and admin curriculum state stay aligned.

## Key Technical Context

- The lesson page uses `InlineLessonEditor` and the shared save queue in `apps/web/app/modules/Editing`. The current assistant stays in the existing authoring workflow. The prototype for AI, quiz editing and lesson creation on the lesson page is available only in development with `VITE_LESSON_PROTOTYPE=true`.
- Author-only reads and partial writes use `/api/lesson/:lessonId/inline-content`. A write checks course version, publication minor number, language and lesson revision inside the existing version lock. The editor loads stored rich text and preserves stable block identifiers.
- The authenticated socket reports presence and changes after commit. It carries no text. A reconnect or window focus rechecks the server snapshot.
- Frontend builder code lives under `apps/web/app/modules/Admin/EditCourse/CourseLessons`.
- Chapter APIs live in `apps/api/src/chapter/chapter.controller.ts`.
- Lesson APIs live in `apps/api/src/lesson/lesson.controller.ts`.
- Curriculum mutations require `PERMISSIONS.COURSE_UPDATE` or `PERMISSIONS.COURSE_UPDATE_OWN`.
- Language behavior depends on the course base language and available locales.
- Free/public chapter eligibility is enforced in the chapter update API and mirrored in the curriculum UI; public lesson reads are limited to content lessons in eligible chapters.

## Test Evidence

- The inline lesson browser scenarios cover reloads, block moves, concurrent edits in both editors, interrupted writes, navigation, publication and separation between the author's draft and a learner's published lesson.
- Lesson authoring API tests cover stale writes from both editors, access, translations, rich text sanitization, block identities and draft publication or discard. Save queue tests check timing, serialized requests, recovery and conflicting fields.
- Web E2E coverage verifies chapter creation, update, deletion, and reordering; non-base-language structure locking; content lessons; lesson resources; YouTube and external embeds; AI mentor lessons; SCORM lessons; quiz choice, text, fill-in-the-blanks, and photo questions; unavailable question types; and deleting a quiz lesson after submitted answers exist. Focused web unit coverage verifies the new free/public chapter switch eligibility rules.
- API E2E coverage verifies the free/public chapter update endpoint accepts eligible content-only chapters and rejects empty chapters, mixed lesson types, and free-course public chapters when visitor course access is disabled. Lesson API coverage verifies that guests can open eligible public content lessons and are rejected when visitor access, chapter public status, or content-only eligibility is missing.
