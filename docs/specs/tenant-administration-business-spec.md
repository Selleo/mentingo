# Tenant Administration Business Spec

## Business Overview

Tenant Administration lets managing platform admins create and maintain separate customer or organization workspaces in Mentingo. Each tenant has its own name, host, status, initial admin, settings, users, and tenant-scoped learning data.

For HR and L&D vendors or enterprise platform operators, this enables a multi-tenant LMS model. Several organizations can be served from one product while their users, settings, and learning records remain separated.

The main workflow starts in the super-admin tenant list. A managing admin browses or searches tenants, reviews each organization's latest recorded activity and recent activity volume, creates a new tenant, edits tenant identity or status, launches support mode, or permanently removes an organization that is no longer required. Authorized external systems can use the Integration API for tenant creation, update, deactivation, and permanent deletion when administration needs to be automated.

## Who Uses It

- Managing platform admins browse customer tenants, use recent activity signals to identify organizations that may need attention, and permanently remove obsolete organizations when retention is no longer required.
- Integration operators automate tenant creation, updates, deactivation, and permanent deletion from an authorized external system, and update an organization's supported integration settings by name.
- Platform operators activate or deactivate tenant workspaces.
- Tenant admins benefit because a newly created tenant receives default global settings and an invited admin account.
- Support staff use the tenant list as the starting point for temporary support-mode access.

## Feature Functions

- Browse, search, filter by status, paginate, and open organizations from a central tenant list.
- Review and sort by the latest recorded activity, historical actor email, or rolling 14-day activity volume.
- Hover or focus the latest activity to review the organization's five most recent actions.
- Compare each organization's activity volume with the preceding 14-day period and review its share of active users.
- Create an organization with its host, status, default settings, and invited initial admin.
- Update organization identity, host, and active/inactive status.
- Permanently delete another organization after confirming an irreversible warning.
- Automate organization creation, partial updates, deactivation, permanent deletion, and supported integration-setting updates through the Integration API.
- List background events that failed for good in any organization, and replay them, through the admin API.
- Normalize organization hosts and prevent duplicate or invalid hosts.
- Restrict administration to authorized users in the managing organization and prevent them from deleting their current organization.

## End-User Value

Tenant Administration gives platform teams a repeatable way to onboard and operate multiple organizations. It reduces setup effort, keeps customer environments separated, and helps operators spot quiet or highly active organizations without repeatedly entering individual workspaces.

## How It Works

A managing admin opens Tenant Administration and can immediately compare recent organization activity. The list defaults to active organizations, while the status filter can reveal inactive organizations or all statuses. Organization hosts are displayed without the protocol and constrained to a compact 25-character-width area; hovering or focusing a truncated host reveals its complete value. Each row shows the latest recorded activity with the actor's email, the number of recorded activities in the rolling 14-day window, the percentage change from the preceding 14 days, and unique active users as a share of all current users. Hovering or focusing the dotted latest-activity area reveals the five most recent actions with their dates and actor emails. A zero current-period count is labeled as no activity, and unchanged trends are omitted to keep the table scannable. The admin can sort these signals to bring the newest, oldest, busiest, or quietest organizations into view. Status uses the product badge system, changing trends use compact green or red text and icons, and the managing-organization flag uses a check or minus icon. Search, status filtering, sorting, and pagination keep the current list visible while Mentingo loads updated results.

From the same page, the admin searches for a tenant or starts a new tenant form. Tenant creation collects the tenant identity, host, status, and first admin details. Mentingo normalizes and validates the host, prevents duplicate hosts, creates the tenant with invite-only registration enabled by default, and creates an invited admin user in the new tenant. Tenant administrators can later allow self-registration in Organization Settings.

Row-level Edit and Delete actions are grouped in a compact actions menu. When an organization must be removed rather than disabled, the admin chooses Delete from that menu. Mentingo presents an explicit warning that the organization and its tenant-owned users, learning records, activity, and settings will be permanently removed. The admin must confirm before deletion proceeds. The current managing organization cannot be deleted, preventing an admin from removing the workspace that authorizes tenant administration.

When editing a tenant, the admin updates the tenant's name, host, or active/inactive status. An authorized integration can submit the same partial updates for a tenant identified in the API path or permanently delete a tenant that is no longer required. Integration deletion uses the same safeguards as the administrative UI: only a managing organization can perform it, and it cannot delete itself. Host changes refresh platform host handling so traffic resolves to the correct tenant. Status changes let operators make a tenant inactive when access should be disabled.

Access is restricted to users who have tenant-management permission and are operating from a designated managing tenant. Normal tenant users and learners are redirected away from this area.

When an organization's access end date passes, Mentingo blocks it like an inactive organization. If the integration that manages it gave it an access-ended page (for example the trial-end page hosted by Mission Control), people who open the organization's address are sent to that page instead of the generic inactive notice; organizations deactivated without an access end date keep the generic notice. The managing integration can also read how many active courses and AI Mentor lessons an organization has, even after its access has ended, to personalize that follow-up.

The managing integration can also give an organization a date from which its user limit is enforced. From then on, while the organization has more active users than the limit and its overflow allow, only its administrators can sign in; everyone else, including people already signed in, sees that their account and progress are safe and that they should contact an administrator. Access returns to everyone as soon as enough users are archived or the limit is raised. Without that date, going over the limit only stops new users from being added.

An authorized integration operator can update supported settings for an existing organization, such as its Luma, OpenAI, or LiveKit connection credentials. Luma is Mentingo's connected AI service. The operator submits the setting's name and value for the selected organization. Mentingo saves it encrypted and confirms which setting changed without returning the value. This API operation does not create provider keys or automatically provision them during tenant creation, and it adds no new UI.

## Key Technical Context

- Frontend tenant pages live in `apps/web/app/modules/SuperAdmin` and are routed under `/super-admin/tenants`.
- The tenant API lives in `apps/api/src/super-admin/tenants.controller.ts` and `apps/api/src/super-admin/tenants.service.ts`.
- Integration lifecycle endpoints live in `apps/api/src/integration/integration.controller.ts` and reuse the tenant service's validation, update, and deletion safeguards.
- `PATCH /api/integration/tenants/:tenantId/api-keys` accepts `{ "name": "OPENAI_API_KEY", "value": "<value>" }`. Names come from the existing `ALLOWED_SECRETS` list, not a Luma-only list. Unsupported names, extra fields, non-string values, and values over 4096 characters are rejected; empty and multiline strings are supported like the existing environment API. It requires `X-API-Key`, Integration API access, tenant-management permission, and a key owned by a managing tenant. The path determines the target; `X-Tenant-Id` is optional and cannot grant managing access. The response contains only `data.tenantId` and `data.updatedKeys`.
- Key updates reuse the existing encrypted secret service and target-tenant transaction. The existing environment-change event records the actor and changed key names, never secret values. Other tenant secrets and global process configuration are unchanged.
- `accessEndedPageUrl` (http or https only, nullable) is accepted on integration tenant create/update and returned on tenant responses. `GET /api/tenant-access/ended-page` is public, allowed for blocked tenants in `TenantResolverService`, and returns the page only once `accessEndsAt` has passed; the web `/tenant-inactive` route redirects to it.
- `userLimitEnforcedFrom` (nullable date) is accepted on integration tenant update and returned on tenant responses. `SessionService` checks it when tokens are issued and on every session, course-content grant and MCP credential check. Users with `PERMISSIONS.TENANT_MANAGE` and support sessions are exempt, and logout stays available. Web sends kept-out people to `/sign-in-restricted`.
- `GET /api/integration/tenants/:tenantId/usage-summary` returns `courseCount` (not archived) and `aiMentorCount` (AI Mentor lessons) for managing-tenant integration keys.
- `GET /api/super-admin/dead-outbox-events` lists outbox events that will not be retried, with a `failureReason` (`delivery-failed`, `invalid-payload` or `claim-abandoned`). Payloads and error texts are left out because they can hold personal data. `POST /api/super-admin/dead-outbox-events/replay` accepts up to 100 `eventIds` and gives them fresh attempts; steps that already succeeded are not repeated, and events that are no longer dead are skipped. There is no UI for this yet.
- Tenant administration requires `PERMISSIONS.TENANT_MANAGE` and `ManagingTenantAdminGuard`.
- Hard deletion uses the tenant foreign-key cascade to remove tenant-scoped relational records atomically; the API independently rejects attempts to delete the current managing tenant.
- Activity summaries use tenant-scoped audit records and display historical actor emails without exposing role snapshots. The five-action preview is loaded in one additional batched query for the visible organization page rather than one query per row.
- Activity trend compares the rolling last 14 days with the immediately preceding 14 days. Active-user reach counts distinct, non-archived, non-deleted actors in the latest window against all non-archived, non-deleted users in the organization.
- A tenant-and-time database index supports latest-activity and rolling 14-day aggregation across the organization list.
- Tenant creation runs setup inside the new tenant context to create default global settings, including invite-only registration, and the initial admin user. This default applies to new tenants; it does not change existing tenant settings.
- Tenant host create/update invalidates the CORS cache so host routing stays current.

## Test Evidence

Frontend coverage verifies protocol-free host display with truncation and a full-value tooltip; activity-summary, five-action hover preview, trend, and active-user reach rendering; activity sort requests; status filtering; the hard-delete confirmation flow; protection of the current organization; tenant browsing; opening details; creation; updates; and denial for non-managing users. Backend E2E coverage verifies role-free latest actor snapshots, the newest-five activity limit, rolling current and previous 14-day activity summaries, distinct active-user reach, activity sorting, active/inactive filtering with matching totals, cascading tenant deletion, and rejection of current-tenant deletion. Integration API E2E coverage verifies tenant creation with invite-only registration enabled, partial updates, deactivation, permanent deletion, persisted update values, host normalization, current-managing-tenant protection, and rejection of lifecycle operations from non-managing tenants. Access-ended coverage verifies the usage summary counts and its availability for ended tenants, rejection of non-web page addresses, that the page is returned only after the access end date, that the rest of the API stays blocked, and that the web inactive page redirects only when a page is set. User-limit enforcement coverage verifies that only administrators can sign in or keep using a session, that nothing changes before the date or within the limit, that archiving users restores access, and that logout works.

Focused unit tests for the update endpoint cover the actual controller/guard metadata, missing and invalid credentials, permission checks, managing-owner/header separation, every supported environment name, empty/multiline values, unknown-name rejection at both schema and service boundaries, nonexistent tenants, key replacement, encryption/decryption, tenant-context isolation, preserving other settings, secret-free responses/events, and storage errors. Storage and transaction execution are mocked; these tests do not prove PostgreSQL RLS or transaction rollback. No live database tests or app servers are required for this focused suite.

API startup generates the Integration API schema; in development it also generates the full API schema. Run `pnpm generate:client` afterward to regenerate the frontend client.
