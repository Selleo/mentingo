# Course Overview Management

## Business Overview

The course overview gives course managers one place to review the learner-facing course and manage its operational settings. The compact page keeps the hero, progress cards, certificate access, curriculum, discussions, and management controls close together.

Learners use the same overview to understand the course, continue learning, review outcomes, and open an awarded certificate. Administrators can edit rich course details, manage the curriculum, and change the course status and behavior inline in the course settings card, and open a settings sheet with archiving, pricing, and sharing sections. Enrolled students have their own "Students" tab on the overview.

## Who Uses It

- Course creators update course details and maintain the curriculum while previewing the learner experience.
- HR and L&D administrators manage publication, pricing, enrollment, sharing, deadlines, and certification from the overview.
- Learners review course expectations, continue progress, participate in discussions, and preview an awarded certificate.

## Feature Functions

- Present course details, learning outcomes, progress, curriculum, and discussions in one compact overview.
- Give every visitor an "About" tab next to the table of contents with the course description and learning outcomes as separate cards; course editors change both directly in those cards.
- Keep course list and overview content stable while the selected language and course details finish loading.
- Adapt the course overview hero and About tab to smaller screens without hiding course actions or readable content.
- Present the course hero as a dark brand-coloured card: category badge, editable title, course length and lesson/quiz counts, the main learning action and (for editors) a course settings button, next to the course cover with a "Change cover" action for editors and, for learners, their course progress.
- Keep the course content language switcher for editors in the course settings card, labelled "Language", above the category. Editors of shared (exported) courses, which have no settings card, get the switcher on its own at the top of the side column.
- Show editors an edit-mode bar above the hero that says course elements can be clicked to change them and holds the "Edit content" action, with the missing-translation warning. In learning mode the same place shows the learning-mode bar with the exit action instead.
- Show the learner's course progress percentage from the API (finished chapters out of non-empty chapters, 100% once the attempt is completed) in both the hero and the side progress card, labelled with completed and total chapters, so both always show the same value.
- Show course learning outcomes in the selected course language while keeping the section label in the learner's UI language.
- Edit course descriptions with rich-text formatting.
- Update inline course-overview edits immediately without making the user wait for a broad page refresh.
- Manage curriculum through a dedicated action while keeping the legacy editor focused on curriculum.
- Keep settings that the course settings card already offers (status, course behavior switches) out of the settings sheet, so each setting has one place; the sheet lists archiving, pricing (when enabled), and sharing as stacked sections without tabs.
- Give administrators who can manage enrollment a "Students" tab after the discussion tab, listing enrolled students and groups with the existing enrollment actions; it is hidden in learning mode. The statistics tab, when shown, is always the last tab.
- Let editors of a non-shared course change the category, completion deadline, certificate, and course behavior switches inline from a "Course settings" card at the top of the side column, without opening the settings sheet.
- Keep draft courses in authoring mode by explaining that learning mode and progress tracking become available after publication.
- Let eligible learners open a centered preview, download, and share an awarded certificate from the course page.
- Keep mention suggestions usable with long participant names and near viewport edges.

## End-User Value

Course teams spend less time navigating between management pages and see changes in the context learners experience. Learners receive clearer course information, a steadier loading experience, and immediate access to completion evidence on desktop and mobile.

## How It Works

An administrator opens the course overview, selects a course language, and edits learner-facing details in place, or opens the settings sheet for archiving, pricing, and sharing. The overview loads the selected course and language before showing the page, so users do not see a blank intermediate state. The selected language's learning outcomes can be edited independently, including clearing a translation without replacing the base-language content. Learners continue to see the base-language outcome fallback when a translated outcome is unavailable. Curriculum editing remains available through its dedicated action, and the course overview uses the established accordion curriculum with chapter counters, progress, access indicators, and lesson actions. Draft courses keep users out of learning mode and explain that publication is required before learning progress can be recorded. The course description and learning outcomes live in the About tab rather than in the hero or a details dialog: learners read them there, cards without content are left out, and editors of non-shared courses edit the description and each outcome in place. A "who it is for" section is not part of the course model yet. The hero and About tab remain usable on narrow screens. Editors of a non-shared course also see a "Course settings" card at the top of the side column: they change the course status first (draft, private, or published, with an info icon explaining each status), pick the category, see the completion deadline and open the per-group deadline settings (when they can manage enrollment and groups), turn the certificate on or off (and open its configuration), and toggle the course behavior switches under "More settings"; each change saves immediately. These controls are not repeated in the settings sheet. Shared-course editors, who have no settings card, still change the status in the sheet's status section. The details card still lists the deadline and certificate for these editors, read-only. The settings card is hidden in learning mode, for learners, and on shared courses, whose editors open the deadline and certificate settings from the details card instead. A learner who completes a certificate-enabled course sees a certificate card and can open the existing localized preview in a centered modal.

## Key Technical Context

- Existing API mutations, generated client contracts, permission checks, and query invalidation remain authoritative.
- Course editors receive exact selected-language values for localized learning outcomes; learner and preview experiences retain base-language fallback behavior.
- Inline overview edits update the active course view from the saved value and preserve the selected course language.
- Course route loaders resolve the account language and prime the course response before rendering; the course list follows the same language initialization path.
- The About tab reuses the existing course update mutation for description and learning-outcome edits and opens directly from the `tab=about` link parameter; the hero grows with its content so controls remain accessible on narrow screens.
- The settings sheet reuses established course-management panels, stacked as sections.
- Certificate visibility still depends on an issued certificate, completed course progress, and the effective learner experience.
- The API rejects progress writes for draft courses, including progress initiated through lesson, video, SCORM, or AI mentor flows.
- Course language remains explicit throughout localized management and certificate rendering.

## Verification Notes

- Source coverage exists for the modern overview, TOC tabs (including the Students tab), About tab (description and outcomes, read-only and editing), settings drawer, certificates, and discussions.
- API coverage verifies localized course outcomes for editor and learner experiences, including empty translated outcomes.
- Existing responsive course-overview E2E coverage verifies accessible controls and visible learner actions at a 320px viewport; additional loading-transition assertions remain a follow-up opportunity.
- Focused web and API tests verify that draft-course learning-mode entry is disabled and draft progress writes are rejected without creating progress.
