# Certificates Business Spec

## Business Overview

Certificates provide formal proof that a learner completed a course or learning path. They support HR and L&D needs around recognition, compliance evidence, auditability, and external sharing of learning achievements.

The feature also gives course managers controlled ways to handle certificate validity and resets when course requirements change. Existing certificates can remain valid for historical record, receive updated validity rules, expire automatically, or be reset when the organization needs learners to re-complete training.

## Who Uses It

- Learners viewing, downloading, or sharing certificates from their profile.
- HR and L&D administrators reviewing learner certificate records.
- Course administrators managing certificate availability, validity, and resets for courses they can update.
- External viewers opening public certificate share pages created by learners.

## Feature Functions

- List active certificates for a learner profile, newest first, loading more on request.
- Open centered certificate previews for completed courses and learning paths, including from dashboard certificate tiles and the course overview certificate card.
- Switch certificate preview language between all supported platform languages.
- Download certificate PDFs with generated filenames.
- Share certificates externally through LinkedIn/public share links.
- Configure whether a course issues certificates.
- Preview course certificates with the signed-in user's name before enabling issuance.
- Customize and save the certificate font color from the live preview.
- Upload or remove the signature displayed on course certificates.
- Set certificate validity rules for a course.
- Show the impact of validity changes before applying them to active certificates.
- Reset course certificates for all holders, selected groups, or selected users.
- Optionally notify affected learners when certificates are reset.
- Archive expired or reset certificates while preserving activity history.

## End-User Value

Learners receive portable proof of completion that they can keep, download, and share outside Mentingo. HR and L&D teams get a reliable record of achievement for audits, compliance programs, and internal mobility.

For administrators, the reset and validity tools reduce operational risk. When a course changes materially, the team can identify affected certificate holders, choose the right reset scope, and keep historical certificate activity instead of silently overwriting records.

## How It Works

Learners access certificates from the profile certificate area, dashboard certificate tiles, or an eligible course overview certificate card. Each certificate opens in a centered preview, can be rendered as a PDF, and can be shared when sharing is enabled. On a profile, only the certificate owner can download or share; visitors can only preview. Certificate rendering is available in every supported platform language, including Spanish and French, even when the related course or learning path does not have a translation in that language; in that case Mentingo falls back to the base title. Public share endpoints serve external certificate pages and images, while protected certificate listing, rendering, and share-link creation remain permission-gated. A public link works only after the certificate's owner creates it: sharing issues a persistent, unguessable share token, and the public page and image are reached by that token, never by the certificate ID. Certificates and their share images do not show the learner's email address. Issued certificates print their certificate ID in the bottom margin of the PDF, preview, and share image so a specific certificate can be identified and verified; previews of a template without an issued certificate omit it.

Course certificate settings are managed from the admin course settings workflow and the certificate card on the modern course page. Administrators can preview the certificate with their own signed-in name, enable or disable certificate issuance with an immediately saved switch, customize the certificate font color in the live preview and receive confirmation after closing the color picker, upload or remove the certificate signature, define validity, inspect how a validity change affects active certificates, and choose whether the change applies only to future certificates or also to existing active certificates. When validity is enabled for the first time and no active certificates exist, the confirmation focuses on enabling validity without showing the later-change empty-state message. When certificate issuance is disabled, the dependent settings remain visible for context but cannot be edited until issuance is enabled again.

Certificate reset actions archive matching active certificates, reset the relevant learner progress, record certificate activity, and optionally send reset emails. Reset scope can target all certificate holders for the course, selected groups, or selected users with active certificates.

Certificate validity and earned course completion are separate. Natural expiry, including expiry caused by applying a shorter validity period, archives the certificate without resetting learning. Earned completion remains earned whether repetition is enabled, disabled or has never been started. These changes do not award completion to learners who have not finished the course.

For opted-in course repetition, starting again preserves the existing certificate until its deadline or successful replacement. Completing repetition issues a new certificate when the course qualifies and archives the previous active certificate as replaced. Failed issuance preserves the prior accepted result and certificate. Explicit administrative reset still clears course learning and removes the temporary repetition. See [Course Repetition](course-repetition-business-spec.md).

## Key Technical Context

- Profile certificate UI lives under `apps/web/app/modules/Profile/Certificates`.
- Course certificate settings live in both the admin course settings workflow and the modern course stat-card modal; certificate reset tools remain in the admin settings workflow.
- API endpoints are implemented under `apps/api/src/certificates`.
- Core permissions include `PERMISSIONS.CERTIFICATE_READ`, `PERMISSIONS.CERTIFICATE_RENDER`, and `PERMISSIONS.CERTIFICATE_SHARE`.
- Course certificate validity and reset operations require `PERMISSIONS.COURSE_UPDATE` or `PERMISSIONS.COURSE_UPDATE_OWN`.
- Public share endpoints intentionally allow external certificate page and image access for share workflows, but only through an owner-issued share token (`share_token` on course and learning-path certificates); a certificate ID alone returns 404.
- Certificate PDFs, previews, share pages, and share images use the shared supported-language list, so new platform languages become available to certificates through the same contract.

## Test Evidence

- API E2E coverage verifies authenticated certificate listing, archived certificate exclusion, pagination and sorting, single certificate retrieval, PDF downloads, custom download filenames, validity-impact counts, bulk validity application, expiration handling, reset by all/users/groups, reset validation, reset options, reset-user search, authorization, and activity logging.
- Frontend unit/source evidence covers profile certificate cards, previews, downloads, language toggles, LinkedIn sharing controls, certificate theme behavior, the modern course certificate stat card and modal, disabled settings, immediate issuance updates, signature controls, color saving on picker close, validity-impact confirmation including its first-enable empty state, and reset dialogs.
- I did not find a dedicated frontend E2E certificate spec in the current test tree.
