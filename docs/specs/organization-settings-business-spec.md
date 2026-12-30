# Organization Settings Business Spec

## Business Overview

Organization Settings give tenant administrators a central place to control platform-wide policies that affect access, security, communication, learner eligibility, and operational limits. These settings let HR, L&D, and platform administrators adapt Mentingo to the organization's governance model without changing product code.

The feature covers decisions such as which login methods are available, whether registration is invite-only, which system email triggers are enabled, which roles must use MFA, what default course currency should be used, whether age limits apply, how many live trainings may run in parallel, and which supporting files should appear on the login page.

For HR and L&D, this matters because learning programs often need to follow company security rules, onboarding policies, commercial configuration, and employee eligibility constraints. Organization Settings make those controls visible and maintainable by authorized administrators.

## Who Uses It

- Tenant administrators configure organization-wide authentication, registration, security, and learner eligibility rules.
- HR and L&D operations owners manage communication triggers and login-page support materials that affect learner onboarding.
- Administrators responsible for the contract buy the subscription and check what the organization pays for and when it renews.
- Learning operations teams set live-training capacity rules and default course currency when those features are enabled.
- Support-mode users are directed to the organization area when their access is focused on tenant configuration rather than personal account settings.

## Feature Functions

An installation with exactly one organization can pair with Mission Control using its own integration key with tenant management permission. The operator can connect or disconnect Phishing, Competencies and Content Marketplace, review usage, register Voice Mentor and deliver usage alerts. Voice registration pins the initial Mission Control destination for the installation. Changing it requires operator intervention.

This access does not allow managing other organizations, changing subscription terms or issuing integration keys. Adding a second organization, even an inactive one, ends standalone authorization on subsequent requests. Previously saved settings remain in place.

Administrators with settings management access can review Voice Mentor usage when the connected service makes it available. Organization settings show the base allowance, adjustments, total, used and remaining time, per-person allowance, renewal and last update. The billing month and last update remain visible. A previously confirmed reading can be shown for up to 24 hours during an outage. Changes to allowances are managed outside the learning platform. When the shared Voice Mentor pool reaches 80% or 100% in enforcement mode, tenant administrators receive an in-app notification. Mission Control sends a separate Mentingo-branded email in each administrator’s preferred language with a link to organization settings. The email uses Mentingo’s sender and logo independently of the organization’s announcement templates.

Administrators who can manage settings can request more Voice Mentor time from the usage card when enforcement is active. They can request whole hours for the current shared pool. The team receives the organization, current period, hours, signed-in administrator's email and any optional note (up to 500 characters). The note is included in the team's request email and request history. All settings administrators see the pending request until the team approves or rejects it. Approval adds the hours once for that period and preserves usage and individual limits. The team agrees pricing separately. Payment is handled outside the platform. Only customer requests appear in request history. Operators can still make manual changes independently.

- Require SSO sign-in by turning off password login in the organization's login methods.
- Require invite-only registration when open self-registration should be disabled.
- Enable or disable user email triggers used by operational learning workflows.
- Require MFA for selected roles, including group managers.
- Let signed-in learners browse public free courses before enrolling, using an optional course-preview setting.
- Set the default course currency when Stripe-based course pricing is configured.
- Set, change, or clear the tenant age limit.
- Define the maximum number of live trainings that may run in parallel.
- Upload, preview, and remove login-page support documents with administrator-provided display names.
- Buy a Mentingo subscription from the Billing tab, seeing the exact price, VAT, renewal and cancellation terms before ordering.
- Review the active subscription: status, seats, plugins, renewal date and renewal amount.
- Change seats, plugins or the payment interval, cancel or resume the subscription, pay an overdue renewal and change the payment card.
- Keep company and billing details up to date for the contract and invoices.
- Switch platform features on or off from a Features catalogue that explains what each feature does, where it appears, who sees it, and which integration it needs.

## End-User Value

Organization Settings help administrators keep Mentingo aligned with company policy and learner-program operations. Learners experience the right access rules, security expectations, and onboarding materials, while administrators gain a single control point for settings that would otherwise require support or engineering work.

## How It Works

Settings are grouped into tabs in a side menu: Account, Notifications, Security, Organization, Login methods, Platform appearance, Features, Integrations, and Billing. Personal details, the profile photo, interface language, and onboarding reset are in Account; discussion and administrator notification preferences are in Notifications; the password is in Security. Each user sees only the tabs their permissions allow, and the page address keeps the open tab.

An administrator uses the Organization tab to review configuration status and adjust registration, currency, age limit, and live-training limits. The Login methods tab holds sign-in methods, MFA requirements by role, and login-page documents. New tenants start with invite-only registration enabled, and an administrator can allow self-registration when appropriate. Mentingo shows controls that are relevant to the current tenant setup, such as login methods only for administrators who can manage environment settings and default currency only when Stripe is configured. There is no separate SSO enforcement switch: an organization that wants SSO-only access turns off password login, and tenants that had the former switch enabled were migrated to password login turned off.

The invite-only switch has its own section and applies as soon as it is changed. The registration form is saved or cancelled separately. Other changes are saved through dedicated settings controls and immediately affect the tenant's platform behavior.

When personal details are only partly saved because a request fails, the saved part is kept and the rest stays in the form so the user can try again or cancel it.

Login-page documents can be added with a display name, previewed, and removed, and the add option is hidden once the document limit is reached; these files are available publicly on the login page so unauthenticated learners or visitors can access the organization's supporting materials.

The public course preview switch starts disabled. When enabled, signed-in learners can browse published, unarchived free courses before enrolling. Students with AI access can chat with mentors and restart their preview conversations without enrolling or entering Learn mode. Lesson pages explain that quizzes and learning progress require enrollment and offer an enrollment action. Administrators previewing a course see a Learn-mode action instead. Paid lessons retain their existing access rules, and anonymous course access remains a separate setting.

The Features tab gathers every platform feature switch in one place, as cards for course settings, Q&A, news, knowledge base, development paths, gamification, and leaderboards. Each switch shows the icon of the feature's page in the sidebar. Visitor access for news, knowledge base, and Q&A and the leaderboard visibility mode stay disabled until their feature is on, and leaderboards stay locked until gamification is on. Features that depend on an integration, such as live training, cannot be switched on until it is configured and link to the matching integration. Turning a feature off asks for confirmation and explains that nothing is deleted. Branding, theme, and the course-list layout remain under Platform appearance.

The Billing tab appears only for organizations whose subscription is managed there; organizations billed by hand do not see it. An administrator first saves the company name, country, tax ID, address, billing email and billing language (Polish or English). The Mentingo team then checks the company. Until it is approved, the administrator can already see prices but cannot pay. The billing contact gets an email once the company is approved.

To buy, the administrator chooses the number of seats (at least as many as there are active users), monthly or yearly payment, and plugins. All plugins are listed: one that is already on is marked, one that would be switched off without the plan carries a warning with the date, and one that is not set up for the organization cannot be chosen until the administrator contacts us. The same warning is shown on an accepted offer before its first payment. Mentingo then shows the platform and plugin prices, net amount, VAT, the total to pay now, the renewal date and amount, and how to cancel. That payments are not refunded except where the law requires it is shown when cancelling, not when ordering. The administrator accepts the current legal documents before ordering. Sole traders also ask for the service to start immediately and can state that the purchase is professional. Payment happens on a separate secure page. If the price or documents changed in the meantime, the order is refused and the current version is shown.

Returning from the payment page does not count as payment. The tab follows the exact order the payment page was opened for: it reports that the payment is being confirmed, and shows success only once that order is paid and applied. When the payment fails or expires, it says that nothing has changed and the administrator can try again. When a payment arrives after the period it was for has ended, the change is not made and the tab says that the Mentingo team will refund or credit it. Seats and plugins change only after the payment is confirmed. An organization that has already paid for the current period by invoice cannot buy online until that period ends. An organization whose subscription has ended can buy again.

An organization that has been billed by hand, or that uses Mentingo for free, can receive an offer in the same tab. It shows the seats, plugins, price with VAT and the date of the first payment. The administrator accepts the legal documents and adds a card; nothing is charged until that date, and the current seats and plugins stay until then. Changes made before the first payment start with it, except new plugins: the administrator can start them right away by paying for the days until that payment. If the offer changed in the meantime, accepting it is refused. Free access is shown as free, without a renewal date or card.

An active subscription can be changed in the same tab. Before confirming, the administrator sees what changes and is paid now, and what the subscription renews as and costs from the next renewal. More seats are paid for immediately, only for the time left in the paid period, and are added after the payment is confirmed. For new plugins the administrator chooses between starting right away on the same terms and starting with the next payment, at no cost until then. A plugin that is already on is not charged for before the next payment. Fewer seats, removed plugins and another payment interval start with the next renewal and can be undone until then. Seats cannot be reduced below the number of active users.

Cancelling takes two steps and states exactly when access ends. If that has changed by the time the administrator confirms, for example because a renewal failed, nothing is cancelled and the new effect is shown for another confirmation. The subscription then does not renew, everyone keeps access until the end of the paid period, and the cancellation can be taken back until that moment. When a renewal payment fails, the tab shows the date until which access is kept and leads to a page to pay it. Cancelling an unpaid renewal ends access immediately and cancels the unpaid amount. The payment card can be changed at any time on a separate secure page.

Users without settings-management access do not see administrator organization controls. The Settings navigation also adapts by showing only the tabs and cards the current user's permissions allow.

## Key Technical Context

- The Organization tab is assembled in `apps/web/app/modules/Dashboard/Settings/components/admin/OrganizationTabContent.tsx` and the Login methods tab in `LoginMethodsTabContent.tsx` in the same directory.
- Organization settings are handled by `apps/api/src/settings/settings.controller.ts` and the settings service, with public global settings used where unauthenticated pages need tenant configuration.
- Administrative changes require `PERMISSIONS.SETTINGS_MANAGE`.
- The Billing tab requires `PERMISSIONS.SUBSCRIPTION_MANAGE`, granted to administrators. It is added by `apps/web/app/modules/Dashboard/Settings/hooks/useBillingTab.tsx`, with screens in `components/billing` and the API in `apps/api/src/tenant-subscription`.
- Prices, orders, payments and subscription records are kept in Mission Control. Mentingo stores none of them and sends requests signed for the specific organization. If Mission Control cannot be reached, billing is reported as unavailable and the rest of Settings keeps working.
- Support-mode sessions can view billing but cannot save details, order, change or cancel.
- Settings behavior is tenant-scoped and stored in global tenant settings rather than per-user settings.
- Login-page documents use the Settings login-page files endpoints and existing file validation for supported document types.

## Test Evidence

Frontend Playwright coverage verifies invite-only registration, user email trigger persistence, role-based MFA, default currency, age-limit updates, settings navigation/access rules, and login-page file upload, validation, preview, deletion, and max-file behavior. Backend E2E coverage verifies global settings reads and updates, permission denials, removal of the former SSO enforcement endpoint, learning-path/course-discussion/calendar/live-training settings, and login-page file access rules.

Focused API HTTP tests cover the course-preview toggle permission and persistence, along with preview eligibility. Frontend component tests cover the resulting learner enrollment and administrator Learn-mode calls to action; browser coverage for the new switch has not been run.

Billing API tests cover permissions, support-mode restrictions, signed requests, refusals and validation against a local stand-in for Mission Control. Web component tests cover buying, returning from payment, changing, cancelling, resuming, overdue payments and who sees the Billing tab. Database-backed API tests cover which system roles can open billing, the permission backfill for existing organizations and the active-user count. No test uses a real payment provider, and browser coverage has not been written.
