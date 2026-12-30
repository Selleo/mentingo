# Activity Logs Business Spec

## Business Overview

Activity Logs give authorized administrators a searchable record of important activity across a tenant. The page shows who acted, when it happened, what kind of action was taken, and which resource was affected.

For HR and L&D teams, this turns platform operations into an auditable timeline. When someone updates course content, changes users or groups, modifies settings, publishes an announcement, or completes a learning action, the organization has a place to inspect the history instead of relying on memory or manual notes.

The main workflow is investigation: an admin opens Activity Logs, identifies the affected resource by its readable name and type, searches for a relevant actor, role, resource ID, or metadata value, narrows the list by action, resource, or date range, and expands a row to review the context behind a specific event.

## Who Uses It

- Platform administrators review tenant activity when they need to explain who changed content, settings, users, groups, or announcements.
- HR and L&D administrators use the timeline to audit learning operations, especially around course updates, enrollments, completions, and learner-facing messages.
- Support or operations users with activity-log access troubleshoot tenant issues by checking the sequence of recent actions.

## Feature Functions

- Review a chronological, paginated activity timeline.
- Search activity by actor email, actor role, resource ID, or recorded metadata.
- Filter activity to one or more action types, such as created, updated, deleted, login, enrollment, completion, or certificate activity.
- Filter activity to an exact resource type, such as course, lesson, user, group, announcement, live training, article, Q&A, settings, or integration activity; selecting a resource narrows the action filter to actions that can occur on that resource.
- Narrow investigations to a date range.
- Expand individual rows to inspect structured details such as changed fields, before/after values, and event context.
- Identify affected courses, lessons, users, groups, and other named resources without interpreting internal IDs, including activity such as enrollments that has no additional metadata.
- Track key platform events across authentication, users, groups, courses, lessons, chapters, announcements, settings, categories, Q&A, news, articles, live training, certificates, and integrations.
- Record successful single-course and bulk-course deletions, including enough course context to investigate hard-deleted courses later.
- Track who created, edited, published, archived, restored, or deleted an email template, and when a translation language was added or removed.
- Audit automation creation (including workflow templates), draft saves and edits, publication/application, activation, deactivation, duplication, archiving, deletion, and simulation.
- Track who exported or imported a course or learning path as a Mentingo package, including integration exports and content-marketplace imports.
- Preserve actor identity, actor role, timestamp, action type, resource type, and resource reference where the source event provides it.

## End-User Value

Activity Logs reduce investigation time and strengthen accountability. Administrators can answer questions like "who changed this course?", "when was this setting updated?", or "which learner-facing action happened?" without asking multiple teams to reconstruct events manually.

For compliance-oriented learning programs, the feature gives HR and L&D a tenant-scoped evidence trail that supports internal reviews, support handoffs, and operational control.

## How It Works

An administrator opens `/admin/activity-logs` from the admin navigation. Mentingo lists the latest events by day, each as a short sentence with the person, the action, the resource type and the readable resource name, lets the admin search across actor and event details, narrow the view by resource, one or more actions, or date, and provides pagination for longer histories. Selecting an event expands it so the admin can inspect the resource ID alongside any event metadata.

For audit consistency, Mentingo prefers a name captured when the event happened. If the log does not contain one, it resolves the current tenant-scoped resource from the stored resource ID. If the resource no longer exists and no historical name was captured, the page clearly marks the name as unavailable while preserving the ID for investigation.

The general search is intentionally broader than the older email-only filter: it can find values stored in the actor email, actor role, resource ID, and serialized event metadata. The backend still accepts the previous actor-email query parameter for compatibility, and when both the old email filter and the broader keyword search are present, both filters must match.

When supported domain events happen elsewhere in Mentingo, the activity-log handlers translate those events into audit entries. Course deletion is recorded only after the deletion succeeds: a single deletion keeps the course reference and title, while a bulk deletion keeps one aggregate entry with the deleted course IDs, titles, and count. In normal runtime those entries are queued for persistence so user workflows are not blocked by log writing. In test mode they can be written directly so behavior is deterministic. Each entry recorded from an event keeps the time the action happened, even when the event is delivered late or retried, so the timeline stays in the order actions took place.

Email-template changes appear with the administrator, template name, and action. Editing details show before and after values for changed localized names, subjects, and content, alongside the affected fields and languages. Publishing one template also records the automatic archive of the previously active template. Administrators can add translations in supported languages and remove a saved non-base translation; removal clears that language's name, subject, and content after confirmation.

Package export and import entries are recorded only after the background job succeeds: an export once the package is built and stored, an import once its content is saved. Failed or abandoned jobs are not logged. The entry points at the exported or imported course or learning path, and its details show only what the resource itself does not: exports note when an integration key pre-authorized them, and imports show the import mode (copy or sync), plus the archive's source (such as the content marketplace), that the content already existed, and the created or reused courses of a learning path, each only when it applies.

Automation entries preserve the workflow name at the time of the action, including after deletion. Draft saves show actual changes to metadata and workflow definitions, while publication/application and activation retain the applied definition and execution-version changes. Changes saved as part of Apply are included in its single publication/application entry; only an explicit Save draft action produces a draft-save entry. Template-based creation and duplication retain their source context. Simulation entries summarize outcomes, issue codes, and counts without recording sample inputs or rendered emails; unsaved simulations have no resource ID. Automatic execution and delivery outcomes are available in automation run history.

Integration entries say what changed. Switching a login method on or off names the method and shows whether it was enabled before and after. Saving or removing integration credentials names the integration and shows, per key, whether it was set before and whether it is set, newly set, or changed afterwards; secret values themselves are never written to the log. Integration entries recorded before this change only list the changed keys. Entries that do not point at a single named record are described instead of showing "n/a": platform settings as such, bulk course updates by the number of courses, and user imports or password emails by the number of users. Update entries show their context next to the before and after values, so entries that only carry context, such as tool calls made through MCP, are no longer empty.

## Key Technical Context

- Frontend UI lives in `apps/web/app/modules/ActivityLogs/ActivityLogs.page.tsx`.
- API endpoint is `GET /api/activity-logs` in `apps/api/src/activity-logs/activity-logs.controller.ts`.
- Route and API access require `ACTIVITY_LOG_READ`.
- `ActivityLogsService` supports pagination, backward-compatible actor-email filtering, broad keyword search, multi-value `actionTypes` filtering, exact `resourceType` filtering, and `from`/`to` date filters; `to` is handled as the end of the selected day.
- Activity-log responses include a nullable `resourceName`, resolved in batches from event metadata first and current tenant-scoped resources second; settings, integrations, bulk actions, and unresolved resources have no name there, and the web describes them from their type and metadata context (`getActivityLogResourceName`).
- `UpdateEnvEvent` carries optional `previousValues`/`updatedValues`/`context` snapshots. `EnvService` builds them with `buildEnvActivityDetails`, which keeps only login-method switch values and reduces every other key to `not_set`/`set`/`changed`; `LoginMethodsService` replaces them with the method's effective enabled state.
- Activity-log action, resource, and resource-to-action mapping values are exposed from `packages/shared` so API validation and web filter options use the same contract.
- Activity handlers under `apps/api/src/activity-logs/handlers` convert domain events into user-readable audit metadata, including the course deletion event emitted by the course service.
- Native package jobs run in a forked queue sandbox without activity-log handlers, so `NativeArchiveJobFulfillmentService` writes `NativeArchiveExportedEvent` and `NativeArchiveImportedEvent` to the outbox after the job's work succeeds; the API's outbox dispatcher materializes them and `NativeArchiveActivityHandler` records `export` and `import` entries on the course or learning-path resource.
- Email-template actions each publish a distinct domain event through the outbox within the template mutation transaction. The activity handler records those events when dispatched.

## Test Evidence

API E2E coverage verifies paginated retrieval, readable resource-name resolution for metadata-free course enrollment activity, event-time name precedence, date filtering including logs created on the selected `to` date, multi-action/resource filtering, broad keyword matching across actor email, resource ID, and metadata, and pagination totals with active filters. Broader activity-log E2E coverage verifies records for many source events such as course creation/update/deletion, lesson, chapter, enrollment, announcement, group, category, settings, environment, login, refresh, and logout activity. Environment entries are checked for before/after key states without secret values, and login-method E2E coverage checks that switching magic link on records its previous and new state.

Frontend component coverage verifies that metadata-free activity displays its resolved resource name and ID and that unresolved names use the translated fallback. Unit tests cover the descriptions of login-method, integration, MCP, settings, bulk-course, users-import, and password-email entries, and that update entries show their context. No dedicated frontend Activity Logs E2E spec was found.

Focused handler tests cover email-template actions. Email-template service and handler tests verify distinct events inside successful mutations and before/after edit values; lifecycle API E2E verifies a failed outbox publication rolls back the edit. No authenticated browser E2E check of these new rows was run.

Native package export and import activity has no dedicated automated tests yet; the API and web typechecks pass with the new action types.

Automation unit tests exercise management events through outbox materialization and the activity handler, precise before/after differences, no-op lifecycle requests, failed mutations, and saved/unsaved simulation summaries. Frontend tests verify that the automation filter includes deletion, draft saves, simulation, and lifecycle actions, with labels in every supported language. Database transaction rollback and the new automation rows have not been verified in authenticated browser or database E2E tests.
