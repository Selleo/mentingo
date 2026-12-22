# User Profile Business Spec

## Business Overview

The user profile gives each person one page that shows who they are and what they have achieved in Mentingo. Learners see their learning summary, badges, recent courses and certificates together, so they can pick up a course, see how close the next badge is, or share proof of completion without searching the platform.

The same page works as a public card inside the organization: colleagues see the person's name, photo and certificates, while personal learning data stays private to its owner.

## Who Uses It

- Learners reviewing their own progress, badges, recent courses and certificates.
- Content creators, trainers, group managers and administrators viewing their own profile, limited to the sections their permissions allow.
- Colleagues opening another person's profile from a shared link.

## Feature Functions

- Show the person's photo, name and, on their own profile, their role.
- Show job title, contact details and description to viewers who can manage courses.
- Copy a link to one's own profile.
- Go to account settings to edit personal details.
- Show a learning summary: completed courses and lessons, total certificates and the longest and current streak.
- Show earned and upcoming badges, the current level and progress toward the next badge.
- Show the four courses the learner was most recently active in.
- List certificates, newest first, with preview, download and LinkedIn sharing.
- On small screens, offer shortcuts to account settings and sign-out.

## End-User Value

Learners get a clear picture of their progress and an easy way back to their latest courses. Certificates can be downloaded or shared in one step, which supports recognition and external proof of skills. HR and L&D teams benefit from learners who can find their own evidence of completion instead of asking for it.

## How It Works

**Own profile.** The owner sees the header with Edit profile and Share profile, followed by the learning summary, badges, learning history and certificates. Editing takes place in Settings, on the Account tab; the profile page itself is read-only.

**Someone else's profile.** Visitors see the header and the certificates. They do not see the learning summary, badges, learning history or settings shortcuts, and they cannot share the profile or download or share the person's certificates.

**Learning history.** The list contains courses the learner has started or completed, ordered by when they last opened or completed each one. Courses that were only assigned are left out. If the list cannot be loaded, the page says so and offers a retry instead of claiming that no course was started.

**Badges.** Earned badges come first, followed by those still to earn. The earned count and level stay visible after every badge has been earned. The section appears only when gamification is enabled for the organization.

**Certificates.** The certificate total covers all active certificates, not only those currently on screen. Certificates load in groups of twelve, and Show more loads the next group.

**Settings shortcuts.** The Notifications shortcut appears only when the person has notification settings to manage, using the same rule as the Notifications tab in Settings.

The profile no longer shows a carousel of courses created by the person. Courses by the same author remain available from the course page.

## Key Technical Context

- The page lives in `apps/web/app/modules/Profile` at `/profile/:id`; support-mode sessions are redirected away from it.
- Each section requires its own permission: the learning summary `PERMISSIONS.STATISTICS_READ_SELF`, learning history `PERMISSIONS.COURSE_READ_ASSIGNED`, badges `PERMISSIONS.GAMIFICATION_READ` and certificates `PERMISSIONS.CERTIFICATE_READ`. A section the person cannot read is not shown and its data is not requested. The default Trainer role, for example, has no learning summary or learning history.
- Sharing a certificate requires ownership and `PERMISSIONS.CERTIFICATE_SHARE`. The API enforces both regardless of what the page shows.
- Learning history comes from `GET /api/course/learning-history`, which always returns the signed-in person's own courses.

## Test Evidence

- API E2E coverage verifies that learning history is ordered by latest activity, is limited to four started courses, excludes other learners' courses and is refused without access to assigned courses.
- Frontend unit coverage verifies owner and visitor actions, permission-gated sections, the certificate total and paging, share failures, learning history loading, empty and error states, the Notifications shortcut and the badge summary after every badge is earned.
- No Playwright spec covers the profile page end to end.
