# Calendar Business Spec

## Business Overview

Calendar gives learners, trainers, and administrators one place to see time-based learning commitments. It combines scheduled live training, mandatory course due dates, and a user's Microsoft Outlook and Google Calendar events so users do not need to inspect separate systems to understand what is coming up. Users can also optionally publish Mentingo commitments into a dedicated `Mentingo` calendar in Outlook or Google Calendar. Administrators can additionally share external calendars, such as a company holiday calendar kept in Google Calendar, with everyone, selected groups, or specific people.

For HR and L&D operations, the calendar is a planning and coordination view. It helps administrators schedule instructor-led sessions in context, gives learners a clear reminder surface for required learning, and reduces conflicts with personal or work commitments already held in Outlook.

## Who Uses It

- Learners checking upcoming live sessions and mandatory course deadlines.
- Administrators scheduling live training from a calendar view.
- Trainers and authors who need visibility into training sessions connected to them.
- L&D managers reviewing time-sensitive learning obligations across the tenant.
- Microsoft 365 users who want a read-only view of their own Outlook calendar alongside Mentingo commitments, or want those commitments copied into Outlook.
- Google Workspace and Gmail users who want the same for their primary Google Calendar.
- Administrators who publish organization-wide or team calendars (holidays, office events, team schedules) maintained outside Mentingo.

## Feature Functions

- Display calendar events for the visible date range.
- Show live training events and mandatory course due-date events in a unified feed.
- Open event details directly from the calendar.
- Navigate from a live training event to the live training detail page.
- Create an offline or online live training session from a selected calendar date range when permitted.
- Connect, replace, reconnect, manually synchronize, or disconnect one Microsoft Outlook account from the Integrations tab in settings.
- Import the connected user's primary Outlook calendar as a read-only calendar source.
- Optionally export live trainings and mandatory course due dates to a separate, Mentingo-managed Outlook calendar.
- Reconcile exported events when Mentingo events change, recipients gain or lose eligibility, or a user manually synchronizes.
- Connect, replace, reconnect, manually synchronize, or disconnect one Google account, independently of the Outlook connection.
- Import the connected user's primary Google Calendar as a read-only calendar source and optionally export the same Mentingo commitments to a dedicated `Mentingo` Google calendar.
- Let administrators add, edit, manually synchronize, and delete shared calendars from an iCal address, choosing a name, default color, audience (everyone, groups, or specific people), and whether the calendar is always visible.
- Let each person show or hide live trainings, course due dates and their connected Outlook and Google calendars from a "My calendars" panel; the choice is remembered in their browser.
- Show shared calendars in an "Other calendars" panel where each person can hide or show a calendar (unless it is always visible) and pick their own color.
- Mask private and confidential Outlook, Google, and shared-calendar events and never expose their location or external link.
- Show synchronization, reconnect, admin-approval, stale-data, and six-month import-horizon guidance.
- Localize event titles and details according to the selected language.
- Apply permission, enrollment, authorship, host, and feature-flag rules before showing events or creation controls.

## End-User Value

Learners can quickly answer what training is scheduled, when mandatory courses are due, and whether those commitments conflict with Outlook events. Administrators can create live sessions while seeing their own existing commitments, which reduces accidental scheduling conflicts. Trainers get a more direct view of events they host or manage.

The Outlook connection is personal to each user. Imported events are not editable in Mentingo and are not made visible to tenant administrators or other users. Exported entries are independent copies for each eligible recipient; they do not send invitations or collect RSVPs. Mentingo remains the source of truth, so changes made to managed Outlook copies are overwritten during reconciliation.

Shared calendars are owned by administrators. A person's color and visibility choices affect only their own view. Shared events are read-only and are not exported to anyone's Outlook or Google Calendar.

## How It Works

The calendar page requests events for the current date range, selected language, and user timezone. The API returns a normalized event list instead of exposing separate live-training and due-date queries to the web app. Changing the selected day refreshes only the upcoming-events list; the calendar grid and selected-day events remain visible while that request is in flight.

Event details are resolved by source type. Live training events show session details and a link to the live-training page. Course due-date events represent mandatory group-course deadlines and show the relevant course deadline information.

Course due-date events are synchronized from group-course due dates. The synchronization updates existing events, creates missing ones, and reactivates cancelled events instead of producing duplicate calendar records.

A user can connect one Microsoft account from the Integrations tab in settings. Mentingo requests calendar read/write consent for new or outbound-enabled connections, performs an initial import, and then keeps a rolling window from 30 days in the past through six months in the future synchronized through Microsoft change notifications, incremental synchronization, and scheduled reconciliation. Selecting a different Microsoft account requires explicit replacement confirmation. Outbound synchronization is opt-in; existing read-only connections must be reauthorized before export starts.

When outbound synchronization is enabled, Mentingo creates or locates one non-default `Mentingo` calendar and exports eligible live trainings and course due dates asynchronously. Live trainings go to the author, hosts, and enrolled learners linked through the relevant course lesson. Due dates go to enrolled learners and the course owner. A durable Mentingo marker keeps these copies out of the inbound Outlook projection. If the dedicated calendar is deleted, Mentingo pauses export instead of recreating it silently.

Outlook events are stored as normalized calendar records and remain read-only. Deleted and cancelled Microsoft events are removed from the active calendar view. Private and confidential events are imported with a generic title and without their location or external link. If authorization expires, the last successfully imported data remains visible with a stale warning until the user reconnects. Disconnecting or archiving the user removes the connection and imported Outlook events.

Google Calendar works the same way and can be connected alongside Outlook. Mentingo requests read access to the user's calendars and permission to manage only calendars it creates; if the user declines either permission on Google's consent screen, the connection is not created and the user is told permissions are missing. Mentingo imports the primary calendar over the same 30-day/six-month window using Google incremental synchronization, push notifications, and scheduled reconciliation. Push notifications only speed synchronization up: if Google rejects the notification channel, synchronization continues through reconciliation. Private and confidential Google events are masked, free (transparent) events show as free, and tentative events show as tentative. Connecting Google Calendar only imports; export stays off until the user turns it on. Reconnecting the same account keeps the user's export choice, while a replacement account starts with export off. Because every Google connection already holds export permission, enabling export does not require reauthorization unless the connection needs to be reconnected. If the user deletes the `Mentingo` Google calendar, export turns off and Mentingo forgets that calendar and its exported events, so turning export back on creates a fresh calendar. Each exported event has a stable Google event ID, so an interrupted export run updates the existing copy instead of creating a duplicate. Exported copies carry a private Mentingo marker and are excluded from the import.

Administrators add a shared calendar by pasting its iCal address, for example Google Calendar's "Secret address in iCal format". Mentingo downloads the feed in the background when the calendar is added, when its address changes, on manual synchronization, and every 30 minutes. Recurring events are expanded over the same 30-day/six-month window, moved and cancelled occurrences are respected, and unchanged feeds are skipped. Events only appear for people in the calendar's audience; group audiences follow current group membership, so joining or leaving a group takes effect immediately. If a feed cannot be reached or is not a valid calendar, the administrator sees the error and the last synchronized events stay visible. Deleting a shared calendar removes its events for everyone.

## Key Technical Context

- Frontend route: `/calendar`.
- Frontend implementation: `apps/web/app/modules/Calendar` and the Settings Integrations tab.
- API implementation: `apps/api/src/calendar`.
- API endpoints: calendar event list/details plus Microsoft connection, sync, disconnect, OAuth callback, and notification endpoints under `/api/calendar/microsoft` and `/api/auth/microsoft-calendar`, and the equivalent Google endpoints under `/api/calendar/google` and `/api/auth/google-calendar`.
- Access requires `PERMISSIONS.CALENDAR_READ`.
- Creating live training from the calendar also depends on the Live Training feature and `PERMISSIONS.LIVE_TRAINING_CREATE`.
- Managing the personal Microsoft or Google connection uses the existing self-account permission.
- Supported event source types include Live Training, Course Due Date, Microsoft Outlook, Google Calendar, and Subscribed Calendar.
- Shared calendars are managed under `/api/calendar/subscriptions` and require `PERMISSIONS.SETTINGS_MANAGE`; listing visible shared calendars and saving personal color/visibility require `PERMISSIONS.CALENDAR_READ`.
- Shared-calendar iCal addresses are encrypted at rest, never returned by the API (only the host is shown), and only fetched from public HTTPS hosts, including after redirects.
- Shared-calendar tables (`calendar_subscriptions`, targets, synchronized events, and per-user preferences) are tenant-isolated with row-level security; synchronization runs on a BullMQ queue with a 30-minute cron.
- Calendar connections, imported events, and outbound mappings share provider-neutral tables keyed by a `provider` column; each user has at most one connection per provider.
- Microsoft and Google refresh tokens use envelope encryption at rest. OAuth state is signed and bound to the tenant, user, intended action, origin, expiry, and nonce.
- Tenant row-level security and owner filtering prevent users, including tenant administrators, from reading another user's imported Outlook events.
- BullMQ handles initial, incremental, webhook-triggered, lifecycle, and reconciliation sync work. Microsoft subscriptions are renewed before expiry and recreated if Microsoft no longer recognizes them. Google push channels cannot be renewed, so a new channel is opened before expiry and the previous one is stopped.
- Outbound mappings are isolated from imported Outlook mappings and are keyed per tenant, connection, Mentingo event, and recipient; BullMQ retries Graph work without blocking local calendar changes.
- The managed-event marker used to distinguish Mentingo-owned Outlook copies is configurable per deployment so installations can choose their own Microsoft Graph extended-property identifier.

## Test Evidence

- Web E2E coverage verifies opening a live training event from the calendar, seeing event details, navigating to the live-training detail page, and creating an offline live training session from the calendar.
- API E2E coverage verifies due-date event synchronization, updating existing due-date events, creating missing due-date events, and reactivating cancelled events without duplicate UIDs.
- API E2E coverage verifies Outlook events remain owner-only even for tenant administrators, cancelled imports stay hidden, and cross-user detail access returns not found.
- API unit coverage verifies Outlook event mapping, private-event masking, unsafe-link removal, tombstones, refresh-token envelope encryption, OAuth-state tamper protection, multi-page delta synchronization, deletion handling, token rotation, reconnect behavior, and subscription renewal/recreation.
- Web unit coverage verifies read-only Outlook details, safe Outlook navigation, metadata presentation, and link suppression for private events.
- API E2E coverage verifies Google events appear alongside Outlook events only for their owner, carry the Google Calendar source type and details payload, and that provider-scoped connection lookups never return another provider's connection.
- API unit coverage verifies Google event mapping, private-event masking, unsafe-link removal, cancellations and Mentingo-copy exclusion; tenant-managed credentials and consent URL; OAuth-state binding and Microsoft-state rejection; required-scope, refresh-token and account-replacement checks; incremental pagination, out-of-window removal and expired sync-token recovery; reconnect behavior; push-channel rotation, non-fatal channel rejection and notification token validation; and outbound payloads, all-day dates, in-place updates, recreation, stale-event removal, managed-calendar reuse/creation, deleted-calendar reset, stable event IDs with duplicate reconciliation, and import-only connect with export preference kept on reconnect.
- Google Calendar web unit and web E2E coverage is not yet added; they should verify the settings card states and the read-only Google event details.
- Shared calendars have no automated coverage yet; API E2E should verify audience filtering (everyone, groups, people), always-visible enforcement, per-user preferences, feed URL validation, and recurring-event expansion, and web E2E should verify the admin management flow and the "Other calendars" panel.
- Outbound API coverage should verify Graph payloads, mapping idempotency, recipient deduplication, authorization failures, and dedicated-calendar deletion handling.
