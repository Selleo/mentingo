# Learning Paths Business Spec

## Business Overview

Learning paths let L&D teams combine multiple courses into a structured development journey. A path can be drafted, published, localized, sequenced, assigned to learners or groups, and optionally connected to a learning-path certificate.

For HR and L&D teams, this supports program-level training such as onboarding, leadership tracks, compliance bundles, and role-based development plans. Instead of assigning standalone courses one by one, administrators can manage the journey as a single learning product.

Learners open the development paths page, browse available paths, enroll when eligible, and progress through the courses inside the path. Administrators create and maintain paths, add courses, manage enrollment, configure sequence and certificate settings, and export paths to other tenants where allowed.

## Who Uses It

- Learners enroll in and complete structured development journeys.
- L&D administrators create paths, add courses, publish programs, and manage learner or group enrollment.
- Content creators maintain their own learning paths when own-path permissions allow it.
- Managing-tenant administrators export reusable paths to target tenants.
- HR and reporting users rely on path progress and certificates as evidence of program completion.

## Feature Functions

- Create, update, delete, search, and localize learning paths.
- Add, remove, and reorder courses inside a path.
- Publish paths as draft, private, or published journeys.
- Enable sequence mode so learners unlock courses in order.
- Enroll individual learners or groups into a path.
- Let eligible learners self-enroll in available paths.
- Track path progress and issue certificates when path certification is enabled.
- Export learning paths and linked courses to active recipient organizations where permitted.
- Download a learning path and all its linked courses as one Mentingo package for later import into a compatible instance.
- Import a Mentingo learning-path package from the development paths management view.

## End-User Value

Learning paths give learners a clear program instead of a loose set of course assignments. Administrators gain a higher-level unit for assignment, sequencing, localization, progress tracking, and completion proof.

Group enrollment, sequence rules, certificates, and export support larger organizations that need repeatable learning programs across cohorts, departments, or tenants.

## How It Works

An editor who can manage a learning path can download a Mentingo package ZIP containing its ordered course set and the managed files those courses need. An administrator with both learning-path and course creation access can import a package in a dialog on `/development-paths`; the dialog closes after the import completes. The package picker remains available in the new-course experience. Mentingo creates draft copies of paths and courses with identifiers belonging to the destination tenant, while retaining their source identifiers so another import can recognize and reuse those copies. The path retains its localized metadata, course order, and authored settings. Learner assignments and progress are excluded.

When learning paths are enabled, learners with access can open `/development-paths` and see path cards in their selected language. If they are eligible, they can enroll and start working through the path's courses.

Each card lists the path's courses as numbered steps, with the first five shown and the rest available on demand. An enrolled learner sees which courses are finished, in progress or locked, how many are completed, and one button that opens the next course. Hovering over a course image shows a short course preview.

People who manage paths work on the same cards: they edit the title and description in place, add, remove and reorder courses, choose the content language, and assign the path from the card footer. The cover image, publication status, sequence, certificate and export options are in the card's settings panel.

Administrators and content creators with learning-path authoring access use the learning-path management experience to define localized title and description, status, thumbnail, certificate settings, course order, and sequencing. They can enroll selected learners or groups. Managing-tenant administrators can share a path only with active recipient organizations; inactive organizations are omitted from the selector and rejected by the export API. When the path's courses, enrollment, order, or sequence setting changes, Mentingo synchronizes the course access each enrolled learner should have.

The sharing selector distinguishes queued, processing, failed, and successfully copied destinations. Accepted sharing requests remain stored during temporary queue outages and interrupted workers can be recovered. Administrators can retry failed or older incomplete shares. Retries reuse the same recipient path; when replacing an existing path, its metadata and course membership change together, preserving the previous version if that database update fails. Source synchronization preserves an existing recipient path's publication choice and local author. Learner enrollment reconciliation is requested after the path update commits and retried independently on failure.

In sequence mode, learners receive access to the next course only after prior course requirements are met. When all required courses are completed and certificates are enabled, Mentingo can create a learning-path certificate that learners can view, download, or share.

## Key Technical Context

- Mentingo package path export requires management access to the path itself; separate management access to every linked course is not required. Import needs both learning-path and course creation access.
- Mentingo package import is tenant-scoped and performs the new course and path database writes in one transaction. ZIP entries and asset hashes are checked before restore.
- Imported courses and paths store their original identifiers separately from destination identifiers. Course links and import results use destination identifiers; a repeated import finds the existing destination copy.

- Learner UI lives in `apps/web/app/modules/LearningPaths`; admin UI lives in `apps/web/app/modules/Admin/LearningPaths`.
- The development paths management view is served at `/development-paths`. People who can open courses reach it as a view of Courses; others see it as its own navigation entry. Package import opens in a dialog on that view.
- Backend controllers live in `apps/api/src/learning-path/controllers`.
- Learning-path endpoints are protected by `LearningPathsEnabledGuard`.
- Key permissions include `PERMISSIONS.LEARNING_PATH_READ`, create/update/delete, course update, enrollment, export, and certificate permissions.
- Content creators receive read-only group access for learning-path group selectors; group management remains restricted to administrators, so the Groups management tab stays hidden.
- Course access and sequence synchronization use learning-path sync services and background queue processing.
- Sharing and source edits to path metadata, membership, ordering, and added locales persist transfer requests transactionally. Course and path workers use the shared durable coordinator; duplicate deliveries and expired worker claims cannot independently commit the same transfer generation. Sharing workers validate their source tenant before accessing tenant-scoped records. Child course transfers finish before the target path transaction, and a durable, awaited outbox handler reconciles learner access after commit. This does not yet make all child course updates atomic as one path-wide content revision or guarantee media playback readiness.

## Test Evidence

- Archive package tests cover ZIP parsing, format version rejection, and destination identifier mapping. Web component tests cover the shared ZIP-only import control and the management view's permission-gated import dialog. A full learning-path import/export E2E test is not yet covered; local import jobs for the reported package completed successfully.

- API E2E coverage verifies the feature gate, create/read/update/delete, localization, own-path permissions, course add/remove/reorder, sequence synchronization, direct and group enrollment/unenrollment, active-recipient export behavior, rejection of inactive recipients, course access retention/removal rules, duplicate sync handling, future group members, and learning-path certificate rendering/share flows.
- Sharing regressions use the production tenant database proxy and cover retries of failed/incomplete exports, concurrent export requests, recovery of an unlinked legacy target, rollback of target membership plus its reconciliation event, and rollback of source edits when the durable transfer request cannot be saved. Component tests cover queued, failed, retry, processing, and shared states; these are not full-browser retry tests.
- Playwright specs under `apps/web/e2e/specs/learning-paths` cover path management (including course reorder and removal), the learner view and pagination. Component tests cover the course list (locked, current and collapsed courses, manager-only controls) and the enroll and continue actions.
