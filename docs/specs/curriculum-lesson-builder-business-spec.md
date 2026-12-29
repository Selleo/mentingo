# Curriculum And Lesson Builder Business Spec

## Business Overview

The curriculum and lesson builder turns a course outline into teachable learning content. Content creators structure courses into chapters and lessons, choose lesson formats, add resources, build quizzes, connect live training or SCORM content, and maintain translations for multilingual delivery.

For HR and L&D teams, the builder supports repeatable learning design. A compliance course can use chapters, reading material, and quizzes; a skills course can include AI mentor practice; and blended programs can combine self-paced lessons with live sessions.

Authors can work from the course outline and the lesson page. The curriculum tab remains available for chapter structure, reordering, translations and the existing AI assistant.

Creators can also choose which content-only chapters are available before normal course enrollment or purchase. This helps teams offer a preview of a paid course, or make selected chapters of a free course public when the platform allows visitor access to courses. Visitors who are not registered or logged in can open those free/public content lessons directly.

## Who Uses It

- Content creators build course chapters and lessons before publishing training.
- L&D administrators review and update curriculum structure for managed courses.
- Subject-matter experts contribute lesson content, quiz questions, embeds, or supporting resources.
- Learners consume the resulting chapter and lesson sequence in learning mode.

## Feature Functions

- Start a content, quiz, AI Mentor, embed, SCORM or live training lesson from a chapter on the course page or in the lesson sidebar.
- Edit the lesson title and its content on the lesson page. Move, format, insert or remove blocks and add media from the asset library.
- Edit a quiz in place, including the answer key, question order, feedback and quiz settings.
- See pending, saving and saved states, retry a failed write and resolve overlapping edits before continuing.
- Create, edit, delete, and reorder chapters.
- Create, edit, delete, and reorder lessons inside chapters.
- Publish or discard the course draft, choose a version to view and open the AI course chat from the lesson page.
- Generate, import and correct captions for uploaded videos on the lesson page.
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

An author with permission to edit the course opens **Edit content** or chooses a lesson in the course outline. The chapter controls create lessons even when the chapter has no lessons yet. If the course has no chapters, the curriculum builder lets the author create one. Opening a new lesson starts a form in the base language. Saving valid input adds the lesson. Cancelling leaves the outline unchanged. The editor asks before discarding unsaved changes.

In an existing content lesson, the author can edit the title and text directly. Enter or leaving the title saves it. Escape restores the saved title. Body edits save after a pause of 1.5 seconds, or after 10 seconds of continuous typing. Adding, moving, changing or deleting a block schedules a save after half a second. Leaving the editor or switching to learning mode waits for outstanding writes. A failed save keeps the text available for correction, retry or discard.

The editor follows the selected language and the course's editable version. When learning has started, the first edit starts or joins a draft. The published lesson stays available to current learners. The author publishes or discards the draft from the version bar on the lesson page or in the curriculum builder. Publishing from the lesson page saves pending edits first and does not continue if they cannot be saved. The author then stays on the published copy of the lesson, or returns to the course if a discarded lesson was never published. The version list opens an earlier version in the curriculum builder. A published or discarded draft cannot receive a late save from an old tab.

The status line shows the names and photos of other authors who have the same lesson and language open. A second tab of the same author is shown as such, not as another person. When someone else edits the same lesson, the editor can accept changes to untouched fields. If both people changed the title or both changed the body, the editor highlights the differences between the saved text and the author's own, and the author chooses which to keep. If the course version changed while edits were unsaved, the editor pauses and shows those edits so the author can copy them. The whole body counts as one field. An interrupted content lesson or quiz edit can be offered for recovery on reload in the same browser tab for up to 24 hours, subject to browser storage availability. An expired session keeps it, while signing out clears recovery data. A duplicated tab keeps its own copy.

An existing quiz saves after a pause, when the author leaves the settings or the questions, or when the editor closes. Fill-in-the-blanks sentences keep simple formatting such as bold and italic. The title and the quiz questions with their settings count as separate fields for conflict resolution. A broken or incomplete answer key stays in the editor for correction. The author can insert, reorder and remove questions, change feedback and upload question photos. The editor supports single choice, multiple choice, true/false, both photo choice variants, matching, typed and drag-and-drop blanks, brief and detailed responses, and a five-point scale. Only the base language allows structural changes.

AI Mentor, embed, SCORM and live training forms use an explicit Save action. Authors can configure the mentor and assessment, edit embedded resources, upload a SCORM package, or create or link a live session. A linked session keeps its scheduling controls in live training management. The existing AI authoring chat and preview remain in the curriculum builder. **Edit with AI** on the lesson page saves pending edits and opens that chat in the base language, for authors allowed to generate courses when AI generation is configured.

Creators open the curriculum tab and work from a chapter-and-lesson tree. Selecting an item opens the relevant form on the side; adding a lesson first asks for the lesson type, then shows the type-specific fields.

For listening-based training, creators upload an audio file into a content lesson through the asset library or by dragging it into the editor. A successful upload becomes an inline player and can sit alongside text, images, video, or other audio blocks. Audio alone is valid lesson content. Saving and reopening the lesson preserves each player; learners with access to the lesson can play, pause, seek, and adjust volume using their browser's controls. Playback does not start automatically. Removing a player removes that occurrence from the lesson rather than deleting a shared file.

Audio uses the existing lesson resources rather than a separate podcast lesson type. Upload progress and failures remain visible in the existing upload queue, and playback errors appear beside the player. Supported containers/codecs and browser limitations are documented in `docs/content-lesson-audio.md`. Audio does not introduce a listening-percentage completion requirement; normal content-lesson completion rules remain in place.

When the selected language is the course base language, creators can change the curriculum structure. In non-base languages, structural controls are locked and the workflow focuses on translation-friendly edits. Mentingo uses this distinction to keep localized courses aligned without blocking content translation.

Some lesson types depend on broader platform configuration or course type. The UI shows the available options for the current course, and the API protects curriculum mutations with course update permissions.

Only chapters made entirely from content lessons can be opened as free or public chapters. In paid courses this keeps the existing free-preview behavior. In free courses the same switch and course chapter badge are labeled Public, and access only changes when the organization has enabled course access for visitors. When visitor course access is enabled, an unregistered or logged-out visitor can open content lessons in a free/public chapter with the public navigation visible at the top; unavailable lessons remain visible but greyed out. When admins turn visitor course access off, public chapter toggles on free courses are switched off so the course view and admin curriculum state stay aligned.

## Key Technical Context

- `InlineLessonEditor` and `InlineQuizEditor` use the shared save queue in `apps/web/app/modules/Editing`. On the lesson page, only simulated AI suggestions require development mode and `VITE_LESSON_PROTOTYPE=true`.
- `useLessonAuthoring` reads the protected course model. `prepareLessonWrite` maps published IDs into the draft on a validated save. The existing lesson and SCORM endpoints check the version and revision before writing. Quiz saves use the existing quiz endpoint, which returns the new revision. Quiz answer keys stay out of learner reads.
- The curriculum forms for content, quiz, embed and AI Mentor lessons send the revision they loaded, so a form left open cannot overwrite a newer inline edit. Saving AI Mentor or assessment settings on their own advances the lesson revision; reordering lessons does not.
- Author-only reads and partial writes use `/api/lesson/:lessonId/inline-content`. A write checks course version, publication minor number, language and lesson revision inside the existing version lock. The editor loads stored rich text and preserves stable block identifiers.
- The authenticated socket reports changes after commit and presence. Presence carries the names and photos of authorized editors of that lesson. Neither carries lesson text. A reconnect or window focus rechecks the server snapshot.
- Frontend builder code lives under `apps/web/app/modules/Admin/EditCourse/CourseLessons`.
- Chapter APIs live in `apps/api/src/chapter/chapter.controller.ts`.
- Lesson APIs live in `apps/api/src/lesson/lesson.controller.ts`.
- Curriculum mutations require `PERMISSIONS.COURSE_UPDATE` or `PERMISSIONS.COURSE_UPDATE_OWN`.
- Language behavior depends on the course base language and available locales.
- Free/public chapter eligibility is enforced in the chapter update API and mirrored in the curriculum UI; public lesson reads are limited to content lessons in eligible chapters.

## Test Evidence

- The inline lesson browser scenarios cover all six lesson types, the eleven quiz question types, settings, feedback, reloads, block moves, concurrent edits in both editors, interrupted writes, navigation, publication and separation between the author's draft and a learner's published lesson.
- Lesson authoring API tests cover stale writes from both editors, access, translations, rich text sanitization, block identities and draft publication or discard. Save queue tests check timing, serialized requests, recovery and conflicting fields.
- Web E2E coverage verifies chapter creation, update, deletion, and reordering; non-base-language structure locking; content lessons; lesson resources; YouTube and external embeds; AI mentor lessons; SCORM lessons; quiz choice, text, fill-in-the-blanks, and photo questions; unavailable question types; and deleting a quiz lesson after submitted answers exist. Focused web unit coverage verifies the new free/public chapter switch eligibility rules.
- API E2E coverage verifies the free/public chapter update endpoint accepts eligible content-only chapters and rejects empty chapters, mixed lesson types, and free-course public chapters when visitor course access is disabled. Lesson API coverage verifies that guests can open eligible public content lessons and are rejected when visitor access, chapter public status, or content-only eligibility is missing.
