# Automations Business Spec

## Business Overview

Automations let organization administrators configure event-driven emails for learners and staff. They reduce repetitive notification work while keeping account-access messages and learning updates tied to the right recipient and published email content.

The Automations workspace brings workflows, reusable workflow templates, email templates, and delivery logs together. Administrators can review a workflow before enabling it and use logs to see what happened after an event.

## Who Uses It

- HR and L&D administrators with automation-management access create and enable notification workflows for their organization.
- Administrators with email-template access prepare localized email content used by workflows.
- Administrators with log access review delivery outcomes when a notification needs investigation.
- Learners and staff receive the resulting course, account-access, and other event emails.

## Feature Functions

- Create and manage event-driven email workflows.
- Welcome newly assigned group members with a personalized email, optionally tailored per group with a group condition.
- Start from a workflow template or edit a workflow's steps and recipients.
- Use published built-in or custom email templates for delivery.
- Enable, disable, and archive workflows as needs change.
- Review runs and delivery outcomes in the workspace logs.
- Audit who created, saved a draft, published/applied, activated, deactivated, duplicated, archived, deleted, or simulated a workflow in Activity Logs.
- Protect account-access links when the requested email address changes or a request becomes too old.
- Keep an enabled workflow's published template from being restored into a draft.

## End-User Value

Administrators can maintain timely, relevant communication without sending each message manually. Recipients get messages that reflect current account ownership and approved template content.

## How It Works

An administrator opens the Automations workspace, chooses an event, configures the email steps and recipients, then enables the workflow. The list shows each automation as a rule with its event, number of emails and an on/off switch; a workflow with unapplied changes cannot be switched on. Mentingo reacts to matching events, prepares recipient-specific content, and records the outcome for review.

Course completion has one shared condition: “Learner completed a course” (“Uczestnik ukończył kurs”). Each email action chooses the completing learner or administrators who opted into completion notifications in that organization. The default learner and administrator workflows use this same condition while retaining their separate templates, activation settings, and audiences. Existing saved administrator workflows keep their configured templates, mappings, and explicitly selected recipients; opening and saving them uses the shared condition rather than introducing a second administrator-only condition.

To welcome new group members, choose “User assigned to a group”. The trigger fires for every group. To tailor the email to a specific group, add a condition, choose “Group”, and pick the group: the Yes path runs when the user was added to that group, and the No path runs for any other group. The condition matches the group itself, so it keeps working after the group is renamed and for recipients in every language. Add email steps using published templates on the paths you need. Keep the email recipient set to the event recipient: this is the newly assigned user, not the administrator or everyone in the group. Map first name, last name, email, group name, and group ID into the template as needed. Enable the workflow when ready; adding this trigger does not enable any automatic email by default.

To tell learners about new training, use the built-in "New public course" workflow. It starts disabled; an administrator enables it when the organization wants these emails. It fires once per course, the first time the course becomes published (visible to everyone), whether it is published from the course page, created as published, published in bulk, or unarchived while published. It does not fire for private or archived courses, and unpublishing and publishing the same course again does not repeat it. Courses published while the workflow is disabled are not counted, so they notify learners the next time they are published after it is enabled. The email goes to active learners who can browse public courses, except course authors and the person who published it; the course name uses each learner's language with the course's base-language fallback. Administrators can narrow the audience with another recipient choice, such as a group or role.

Individual assignments, account creation with groups, bulk edits, imports, integration API requests, and MCP-assisted assignments use the same new-membership behavior. Saving unchanged memberships, removing a membership, or changing group details does not send a welcome. Removing and later re-adding a user is a new assignment and can send another welcome. Existing members are not backfilled when the workflow is enabled. Group names use the assigned user’s language with the group’s base-language fallback.

Activity Logs capture changes saved by administrators, including workflow configuration and localized name or description edits. Explicitly saving a draft and publishing/applying it are separate actions. Apply persists current editor changes and publishes them together, recording only the apply event; it does not add a draft-save event. Initial activation can also apply the first draft. Creation from a workflow template identifies that template, and duplication identifies the source workflow. Repeating activation, deactivation, or archiving without a state change creates no additional log.

Simulation entries identify a saved workflow when available and summarize success or validation issues, evaluated steps, and preview counts. Unsaved workflows can also be simulated. Sample values and rendered email content are excluded from simulation logs. Automatic runs and email delivery outcomes remain in the workspace run history.

Account-access emails use short-lived links. If a user's email changes before a queued message is prepared, Mentingo skips the old-address delivery; an already issued automation magic link also stops working after the change. A request that has aged past its lifetime does not gain a new lifetime merely because delivery was delayed.

Custom templates must remain published while an enabled workflow depends on them. Only archived templates can be restored into drafts, and a dependent enabled workflow blocks that restoration.

## Key Technical Context

- The workspace is at `/admin/automations`; its tabs are gated separately by `AUTOMATION_MANAGE`, `EMAIL_TEMPLATE_MANAGE`, and `AUTOMATION_LOG_READ`.
- Group membership and its notification snapshot are saved in the same database transaction through the durable outbox. Only rows actually inserted can produce occurrences, including concurrent assignments; failures roll back both records. Groups selected in conditions are validated against the current tenant before applying; simulation previews the Yes path of the selected group.
- The API separates workflow management, account-action token preparation, email delivery, and run history. Tenant-scoped database access and the email queue carry the work after an event.
- Learning and account events (course assignment, first login, inactivity, completions, new users, announcements, chat mentions, certificate and due-date reminders) are turned into notifications by outbox handlers after the triggering change commits, so a failure while preparing recipients is retried instead of failing the action that caused it. Recipients are read when the handler runs; each notification is identified by its source event, so a retried handler never creates the same automation run twice. The new public course notification is identified by the course instead, so it runs at most once per course.
- A built-in automation that emails a broad audience can be marked disabled by default; setup then creates it disabled for every organization, and an administrator's later choice is kept.
- Historical `admin_finished_course` workflow and delivery identifiers remain compatibility inputs, not an additional selectable condition. Saved draft/applied workflows are normalized on read; old queued occurrences and field aliases remain processable. Built-in scenario keys stay stable so setup does not create duplicate defaults or overwrite administrator changes.
- When a built-in email template gains a tag, setup at startup adds the default mapping for it to the stored email steps of that built-in automation, draft and applied, as long as the step still uses the built-in template and the automation still has its original trigger. Mappings an administrator set are kept. The discussion emails got their unsubscribe links this way.
- Magic-link requests retain the requested recipient on the account-action intent; delivery and redemption compare it with the current account email.
- Email-template lifecycle mutations use a shared lock and dependency check to protect enabled workflows.
- Management actions require `AUTOMATION_MANAGE`; viewing the cross-resource activity timeline separately requires `ACTIVITY_LOG_READ`. Automation mutations publish audit events through the existing outbox in their database transaction, and activity handlers preserve event-time names and actual changed values.

## Test Evidence

Focused API service regressions cover old and changed email addresses, request-age expiry, and template restoration restrictions. A backend E2E regression covers rejecting an issued magic link after the account email changes; it has not been run against the shared development database.

Existing web E2E coverage exercises magic-link receipt and sign-in and email-template lifecycle. No dedicated automation workflow browser E2E spec was found in this pass.

Focused automation service and activity-handler tests cover every management action, precise draft differences, source context, repeated lifecycle requests, failed writes, event materialization, and simulation summaries without sample data. These unit tests verify transaction-handle propagation and error propagation; they do not prove rollback against a live database. No new authenticated browser check was run for those management actions.

Group-assignment coverage includes the public event catalog and variables, group-condition Yes/No matching and required group selection, tenant-scoped group readiness, and synthetic simulation of the selected group. A run-creation regression confirms that a delivery is queued only when the group condition matches the assigned group, with identity and group fields preserved. A real template-rendering regression resolves the public variables into personalized subject, HTML, and plain text, including HTML escaping. No authenticated browser or SMTP end-to-end proof is claimed.

Course-completion regressions exercise one selectable condition, action-level audience selection, legacy workflow normalization, queued legacy occurrences, and both certificate branches of the seeded learner workflow. Isolated PostgreSQL/Redis E2E tests verify persisted default reconciliation without duplicate rows and actual template delivery through the test email adapter: the completing learner receives their email, only opted-in administrators in the same tenant receive the administrator email, and another tenant's opted-in administrator receives neither. No production writes or real SMTP delivery are involved.

## AI-assisted authoring

Administrators can choose **Create with AI** beside the manual create action on the automation list, or open **Edit with AI** in an existing workflow. On each automation in the list, **Edit with AI** opens a small menu with suitable requests and a field for the administrator’s own words; sending one opens the editor with the AI panel. The AI creator is a full-height panel beside the editor; the editor itself keeps its layout and the main menu narrows to icons while the panel is open. The panel holds the whole conversation, with the changes each request made, the way through the changes, **Apply** and the field for the next request. Each listed change leads to its element. Other private drafts open from the panel's title. An empty panel offers example requests that fill the field without sending it. On smaller screens the panel covers the editor and can be hidden to look at the result. Closing the panel keeps the draft.

Each step and email shows whether AI is writing it and, in an existing workflow, whether it is new or changed. In a workflow made from scratch everything is new, so its elements carry no labels and offer the same menu from the AI icon shown on hover. The administrator can edit any element directly or use **Ask AI to change** on it: a small menu offers requests that suit that element or accepts the administrator's own request. The conversation lists every element AI changed, and each entry leads to it on the canvas. Stopping AI stops further AI writes to the draft and preserves completed changes.

Changes are reviewed where they are, on the canvas. A changed element shows its previous and new text in place, removed elements stay visible as removed, and each element has a single control for AI. On a labelled element (**New**, **Changed** or **Removed**) the label itself opens a menu that explains why AI suggests the change and takes a request about it. The administrator asks AI to leave out anything unwanted; an element restored to its saved version stops counting as a change. **Apply** always covers the whole draft. The panel steps through the changes and leads to **Apply**, which first states whether the changes can be applied or what has to be fixed. Shared-template changes need explicit confirmation, and the reason is shown whenever applying is not yet possible. New workflows start disabled. Editing a shared email template requires email-template management permission and explicit approval.

## Returning to creator work

Authors can search their private creator conversations from the panel's title and resume an unfinished draft. Opening a conversation restores its messages and editor. Once the draft contains changes, the canvas shows them for review before approval. Applied sessions open as read-only conversations. Access follows the current tenant, author and management permissions.

A new AI reply or question appears at the end of the conversation, and any follow-up already typed is preserved.

Available conditions depend on the trigger. For example, an author can filter a group assignment by the assigned group. Course completion does not expose a group-membership condition. The creator asks how to proceed before broadening that audience.
