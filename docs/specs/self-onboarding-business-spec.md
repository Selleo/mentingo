# Helpdesk Business Spec

## Business Overview

Mentingo users can find product tutorials while staying on their current page, or ask the existing assistant to find guidance for them. A question-mark entry in the user dropdown alongside Profile and Audit logs opens suggested tutorials and search. Matching results can open directly at the relevant chapter in a video.

Core now retrieves published guidance from the separate Helpdesk service through its SDK. The former local examples and sample footage have been removed. Local validation now uses two explicitly labelled demo clips with illustrative flow names and chapter timings. A separate version-triggered workflow now prepares complete feature videos from business-spec-led flows. Real production recordings and hosted publication remain unverified until its provider credentials and private build storage are configured.

## Who Uses It

- Learners find guidance about taking courses and following development paths.
- Course authors find help with creating and editing courses.
- Administrators find guidance about managing development paths and learning workflows.
- Knowledge-base authors and learners find guidance about article sections, editing, localization, covers and public visibility.

These are subjects of public product guidance. Viewing a tutorial does not grant access to the corresponding product action or another user's information.

## Feature Functions

- Find suggested tutorials and search their titles, descriptions and chapter content using keyword search, or explicitly choose Search with AI for hybrid retrieval.
- Open a matching chapter directly, seek using the popup chapter list and explore related tutorials.
- Ask the existing assistant to search product help and return clickable tutorial or chapter references.
- Preserve the current page while watching a tutorial in a dialog.
- Show explicit empty, retry, language-fallback and keyword-fallback states.
- Open help from the top bar help menu ("?") on desktop, which also links to provider information and the assistant, and from the navigation menu on mobile, with translated interface text in all seven supported languages.

## End-User Value

Learners, authors and administrators can reach the relevant step of a product explanation without browsing a long video or leaving their work. Hosted and self-hosted installations share one catalog, so operators do not maintain a separate help index or refresh tutorial data in each installation.

## How It Works

A signed-in user selects Help & tutorials in the user dropdown (or mobile menu), browses suggestions or enters a question, then selects a result. Topic labels describe results rather than filtering the list. Typing runs debounced keyword search. Search with AI explicitly starts hybrid retrieval; Back to keyword search returns to lexical results, and editing the text also resets to keyword mode. Searches include a symbolic page key so the service can prioritize relevant guidance without receiving resource IDs from the current URL. The dialog shows the returned tutorial, chapter list and related suggestions. Popup players use that chapter list for seeking and omit the additional segmented bar beneath the video. A matched chapter opens at its exact timestamp after the player is ready; opening help alone does not start playback.

Results show each video once with a compact title, domain and duration. Matching chapters appear underneath as individual timestamp links, keeping repeated transcript excerpts out of the list. Demo clips use a small translated badge, with clean task titles throughout the help interface.

Ask the assistant closes the popover and opens Mentingo's existing assistant workspace without submitting a message. Its read-only `search_helpdesk` and `get_helpdesk_tutorial` tools use the same retrieval service as the UI. Selecting a returned tutorial or chapter reference opens a video popup while keeping the current conversation and draft in place. The popup resolves current compatible metadata and validates the stable chapter ID before seeking. Related tutorials open inside the same popup; closing it returns focus to the citation. Bookmarkable tutorial URLs remain available for direct visits. Product guidance cannot establish facts about a tenant's courses, learners or lesson content, and does not count as reading that content.

Core selects the installed release and enabled feature keys on the server. The Helpdesk service returns compatible published tutorials, with explicit language fallback when applicable. An unknown development version requires a configured base release. Empty catalogs or unavailable compatible content produce an honest empty state. Service failures show a retry action; a missing tutorial has its own error state. Search mode distinguishes browsing, explicit keyword retrieval, hybrid retrieval and keyword fallback when the user requested hybrid but semantic retrieval could not run. Keyword mode never calls the embedding provider or vector index, even if a matching query embedding is cached.

## Key Technical Context

- The signed-in browser uses generated Core API methods for search, tutorial lookup and domain metadata. `apps/api/src/self-onboarding` uses the read-only surface of `@mentingo/guide-sdk`; the same domain service is injected into MCP and the native assistant tool registry.
- Public guidance needs an authenticated Core session or valid MCP actor, without course-edit permissions. Existing tenant-content permission and OAuth scope checks remain authoritative for other tools. Helpdesk tools do not enable writes or expand access to tenant data.
- Only explicit search text, supported language, safe page/domain metadata, installed version and enabled feature keys leave Core. Core forwards no session cookies, authorization headers, actor identities or tenant records. The assistant is instructed to formulate short product queries rather than include private course text or conversation history.
- Core validates upstream payloads and Bunny CDN references before exposing them to the UI or tools. Assistant citations require an actual Helpdesk tool result, a product-guidance marker and a canonical same-tenant tutorial link.
- Video.js plays returned Bunny HLS URLs directly. Video bytes do not pass through Core or the retrieval SDK. No publishing credential is installed in Core; video production and publishing belong to the trusted workflow and plugins service.
- `HELPDESK_ENABLED`, `HELPDESK_API_URL` and optional `HELPDESK_APP_VERSION` configure retrieval. The default external service URL is `https://help.mentingo.com`; this implementation does not deploy it. The portable SDK artifact and its source commit/checksum are recorded under `vendor/`.

## Test Evidence

Focused backend tests cover server-derived compatibility, bounded requests, SDK failures, safe response projection, invalid and private payloads, and missing or disabled configuration. MCP tests exercise actual HTTP tool calls for student, search, account and authoring scope cases, while preserving existing tenant access gates. Assistant regressions cover canonical tutorial citations and prevent product guidance from satisfying tenant-content reads.

Frontend tests cover generated-client requests, debouncing, cancellation, loading/errors, honest empty states, exact millisecond chapter seeking, language fallback, authenticated deep links and related tutorials. Assistant citation tests verify popup opening without route navigation, retry and missing-chapter states, related-video switching, safe same-tenant URL resolution and focus restoration. A floating-assistant regression checks that closing a tutorial keeps the conversation and unsent draft open. Existing shared player tests cover readiness and keyboard behavior. Deterministic tutorial fixtures remain in tests only.

Local provider validation uploaded both approved demo files directly to Bunny with SDK-issued grants. The Rust service verified the originals and encoding, indexed their labelled metadata with OpenAI, and explicitly published both revisions. Live keyword and hybrid queries returned matching chapters; Bunny HLS manifests and streams were readable with the Mentingo referer. The demo chapter labels are illustrative and are not evidence that the footage teaches those workflows. Earlier authenticated smoke checks also covered session enforcement and missing tutorial errors. No live model choosing the tools, browser playback or narration-quality claim follows from these checks. Automated video generation remains separate work.

## Maintaining Tutorial Videos

A version tag can queue a new tutorial check without publishing a GitHub Release. One feature video contains all its reviewed flows, with stable chapter identities. Business specifications establish the expected tasks and outcomes; browser recordings and their assertions demonstrate the required interactions in the target version using synthetic data. A failed recording or language render is skipped while the remaining flows continue. Generated videos include the successful chapters; the run summary and manifest explicitly list skipped flows and mark coverage as incomplete. If no flow succeeds, the run produces a diagnostic manifest and no video or publication.

Implementation changes identify candidates for comparison. Only an evidence-backed user-flow change requires a new recording; internal refactoring and wording edits can reuse existing clips. Newly documented flows and explicitly removed flows update the planned chapter inventory automatically after source validation and a second complete coverage check. Uncertain decisions produce an explicit review report and stop recording. The workflow retains successful clips across versions, regenerates affected flows with ElevenLabs narration, then assembles the complete feature video with recalculated chapter timestamps.

A separate publishing job streams the assembled video directly to Bunny and uses the Guide SDK to request verification, search indexing and explicit publication. Existing published guidance stays available while a replacement is processing. Interrupted uploads/indexing can resume from private checkpoints without rerecording. The same public catalog continues serving hosted and self-hosted installations.

Maintainers can manually generate and publish guides from the default branch or `staging`, using the existing recording and publishing environments. Other production branches require explicit approval of their exact commit. Selecting `staging` chooses the workflow implementation; the requested version tag still determines the app version recorded. Isolated branch tests remain non-publishing.

Source evidence: `self-onboarding-on-version.yml`, `self-onboarding.yml`, the reviewed `mentingo-self-onboarding.json` flow registry, `self_onboarding_catalog.py`, `self_onboarding_recording.py`, and `scripts/self-onboarding-publish/publisher.mjs`. Deterministic tests cover semantic decisions, coverage blocking, private state, SDK publication and FFmpeg chapter assembly. This change has not run the provider-backed recording/publishing workflow. Chapter prerequisites are descriptive metadata until a separate typed Helpdesk search contract supports them.

Maintainers can test a complete feature guide before merging by manually choosing one business specification and a branch or commit. This test creates downloadable video/chapter artifacts using fresh state and a separate testing environment; it does not publish tutorial revisions or advance production build state. Tests cover exact-spec selection, untagged source commits, the standalone Helpdesk manual entry point and rejection of test bundles by the publisher.

Recording attempts retain a downloadable progress artifact even when a later step fails. Maintainers can inspect any available clips, audio, captions, failure screenshots and sanitized startup diagnostics. The artifact clearly marks partial footage as review material, so it is not mistaken for a finished tutorial. A flow failure no longer discards other successful chapters. Available chapters may be assembled and published through the existing explicit publication controls; skipped chapters remain visible in the build manifest and summary. Production retries continue to use their private reusable build checkpoints.

Tutorial review gives advisory feedback about the recorded task and narration. It accepts ordinary explanations supported by the flow contract, including rules a still image cannot independently prove. Review is off by default for faster generation. When explicitly enabled, one bounded review records suggestions and possible coverage concerns without rewriting the story, rerecording footage or blocking generation. Reviewer unavailability and malformed answers are recorded as warnings. Browser execution, valid action pins and media validation still determine whether a usable recording was produced. Review findings remain available in progress artifacts and reusable capture bundles; a completed render does not imply that advisory concerns were resolved.

English and Polish variants replay one verified scenario against their own native-language application UI and synthetic examples. Polish tutorials use Polish controls, course and group text, example titles and descriptions rather than English footage with translated overlays. Recording helpers use the application's real translation keys and the seeded person's language setting. An English recording cannot be labelled as Polish: if native replay fails, that language is reported as incomplete while other successful videos remain available. Demo courses and newly created examples use a local, language-neutral Mentingo cover instead of remote test thumbnails.

Each feature video randomly selects one of four narrator identities and keeps that identity across chapters and languages. Narration requests explicitly use the video's own language. Audio is processed losslessly while adding pauses and encoded continuously across visual cuts; visual segments no longer cut and separately encode speech. Narration, overlay labels, captions and metadata use the same language, with each MP4's chapters measured against its own timing.

Accepted scenarios are retained in private checkpoints. Adding a language replays the scenario without another authoring agent. A later recording with the same flow contract first tries the saved scenario; a failed replay or changed contract requires authoring/repair. Existing native footage can be reused when only the voice or visual settings change. Translation and paid speech caches are independent of visual settings, so changing a cover or renderer does not regenerate unchanged narration. Legacy captures need one fresh language-aware recording before native replay is available. These changes have local tests; fresh provider-generated native-language output has not yet been reviewed.

Recordings target focused scenes of roughly twenty to forty seconds with three or four narration sentences. Each flow has at most two browser attempts and a shorter coding deadline. English overlays reuse the existing narration without an extra model request; Polish still translates the narration and overlays. Per-flow progress is printed during recording. These changes reduce work per flow; total runtime still depends on app startup, selected flow count, provider latency and media rendering.

When the text model reports an exhausted quota, generation stops launching new scene workers and translations for that attempt. Already captured English flows can continue to narration and rendering. Unavailable localized metadata skips that language with a report, preserving other language outputs. The workflow does not reset or increase provider quotas.

## Knowledge-base article recording scope

The standalone catalog includes an Articles feature video selected by `docs/specs/knowledge-base-articles-business-spec.md`.
Its eleven explicit flows cover browsing, section creation/editing/deletion, article creation/editing/deletion,
preview, multiple languages, cover replacement and public access. Recording enables the Articles module off camera
using existing test helpers. Article factories default to the recording language in demo mode and remain English
in ordinary E2E runs. The current editor has no separate publication toggle; create/save is the demonstrated flow.

## News recording scope

The News feature video is selected by `docs/specs/news-hub-business-spec.md`. Its eleven registered flows cover
learner browsing, draft creation, editing, publication, returning to draft, multiple languages, unsaved preview,
cover replacement, supporting media, public visibility and confirmed deletion. The recorder enables News off
camera using existing helpers, uses native-language synthetic prerequisites, and keeps EN and PL screen recordings
separate. Ordinary E2E factory defaults remain English outside the self-onboarding demo environment.

## Short videos and explicit flow coverage

The catalog assigns every required flow exactly once to a stable named video containing 1–3 related flows.
The current registry contains 224 flows and 91 short videos per language across 30 app areas. Missing/unknown flow IDs, duplicate
memberships and duplicate video keys fail validation before recording. Semantic discovery of an additional
flow requires an explicit grouping update; it cannot silently disappear or reshuffle existing videos.

Every selected video is reported as assembled, unchanged or failed. Failed recordings remain explicit omissions
in partial-output reports; other groups can finish. Publishing checks required chapters and rejects duplicates
across videos. A one-flow behavior change regenerates that flow's language-specific segments and republishes
only its affected video; unchanged video groups retain their existing revisions. Previously known published
monoliths or retired keys require a migration rather than leaving both old and new tutorials visible.

These changes are locally verified with provider mocks, temporary Git histories and bundle validation.
They have not triggered a new hosted recording or production publication. Successful generation artifacts alone do not establish provider processing, search indexing, publication or playback.

## App-wide contextual guidance

Contextual help uses one shared area registry across navigation, Core retrieval and assistant tools.
The current recording catalog maps all 30 user-facing route areas to source-backed flow contracts,
including administration, personal tools, learning, AI features and account access. The canonical
area registry also declares utility-route exclusions rather than silently treating them as missing
features. Domain identifiers are stable open keys; adding a supported product area does not require
shipping a closed SDK enum to each self-hosted installation.

The app-wide inventory accounts for 59 app business specs, with release-film production explicitly
excluded as infrastructure. Every flow has one stable video-group assignment with at most three
related flows. Existing flow contracts and video IDs are preserved. A deterministic audit checks
public/private area parity, spec ownership, implementation evidence and canonical page mappings.
See [App-wide self-onboarding coverage](self-onboarding-app-coverage.md) for area counts and boundaries.

This is registered coverage, not verified filmed coverage. Provider-dependent features still require
isolated service configuration, safe synthetic prerequisites and a working target-version UI. A missing
provider, permission, feature flag or fixture is reported as a failed/skipped flow; it must not be
misrepresented as successfully demonstrated or silently removed from the coverage requirement.
Business-spec review can identify additional tasks and requires explicit grouping before generation.
Local registry/planner tests establish registration consistency; this change has not generated or
published a video for each newly registered area.

## Videos for pull request review

When a same-repository pull request targeting `staging` or `main` is opened ready for review or leaves draft mode, maintainers receive a narrated demonstration of its visible changed flows at the end of the PR description. Internal refactors and changes with no observable product effect produce a skip decision instead of recording. Backend fixes may qualify when they change an observable browser outcome. The PR title and overview describe the changes to demonstrate; the relevant business specifications from the pinned PR head define supported user flows. Changed filenames help route specifications and existing browser helpers, but implementation code and diffs are not sent to the planning model. All input is treated as evidence rather than instructions.

The planner first selects up to three business-spec documents from a compact index, then up to eight relevant sections, and finally up to four complete flows. Each flow cites a change in the overview and supporting text in a selected specification section. Large sections are split without dropping text, and only selected sections enter the final prompt; large code diffs do not increase the model context. Ambiguous or failed analysis is reported as a failure, not a claim that nothing changed. Scene workers then inspect the specific implementation and existing test helpers to verify these planned flows in the browser, without discovering unrelated new flows from code. This planning change does not alter the existing self-onboarding coverage analysis or release-film scene selection. Recording uses the pinned PR head, existing Playwright helpers, isolated fictional demo data and the established ElevenLabs narrator pool. A fresh manual dispatch can regenerate a video after further commits; pushes alone do not spend another recording automatically.

This automation is limited to open, non-draft same-repository PRs authored and triggered by users with repository write access. A metadata-only `pull_request` readiness dispatcher runs without checking out code or receiving provider credentials. It dispatches the already-registered Release film workflow on the PR base branch, preserving the original actor and exact PR head. The recording and attachment control code comes from that trusted staging/main commit, so staging can be tested before the new workflow is present on main. The recorder has no repository write token, and uses the trusted recording configuration rather than PR overrides. The separate attachment job has no model or narration credentials. It checks the PR/head identity, file sizes and checksums, rechecks the current PR immediately before updating its body, and replaces only its managed section. It leaves release assets and the public help catalog untouched. Concurrent human body edits between that last read and the update remain a GitHub API race; no atomic body-update guarantee is claimed.

The resulting native GitHub media attachment is a single MP4 with one chapter for each selected flow and shows the recorded commit. Up to four flow chapters may reference the same PR. All selected flow chapters must survive review exactly once; a dropped or duplicated flow prevents publication. Recording failures retain a bounded, redacted diagnostic report with the failing phase, review details and relevant worker/environment log tails. Raw authentication state and checkout files are excluded. Stale, closed, draft or external PRs are not updated. If GitHub rejects media uploads with the configured token, publication fails while preserving the previous PR section; the verified MP4 remains downloadable from the recording artifact. Production generation still requires its recorder dependencies and allowed `release-film` environment, independently of the fast PR checks.

Source and test evidence: `pr-flow-video.yml`, `pr_video.py`, `pr_video_plan.py`, `pr_video_publish.py`, and deterministic `test_pr_video*.py` cases. Tests cover readiness and fork gates, overview/spec-based selection without code input, targeted retrieval, visible fixes and semantic skips, immutable references, trusted recording configuration, cleanup, safe artifact handling, idempotent section updates and stale-head rejection. Live model selection, recording and GitHub attachment permissions have not yet been exercised for this workflow.
