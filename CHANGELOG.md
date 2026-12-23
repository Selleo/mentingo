<a name="v4.41.0"></a>

## [v4.41.0] - 18.12.2026

### Features:

- show Voice Mentor limits and let admins request more time ([#2426](https://github.com/Selleo/mentingo/issues/2426))

- email learners when a new public course is published ([#2378](https://github.com/Selleo/mentingo/issues/2378))

### Bug Fixes:

- preserve MCP OAuth grants across Redis resets ([#2438](https://github.com/Selleo/mentingo/issues/2438))

- resolve several small issues for a more reliable platform experience ([#2416](https://github.com/Selleo/mentingo/issues/2416))

- create automation email deliveries in batches for large audiences ([#2434](https://github.com/Selleo/mentingo/issues/2434))

- allow exporting courses with up to 5 GB of media and explain size failures ([#2432](https://github.com/Selleo/mentingo/issues/2432))

- count course participants from active enrollments instead of drifting summary stats ([#2431](https://github.com/Selleo/mentingo/issues/2431))

### Chores:

- speed up internal quality checks ([#2437](https://github.com/Selleo/mentingo/issues/2437))

### Code Refactoring:

- split learning path repository and service by responsibility ([#2435](https://github.com/Selleo/mentingo/issues/2435))

<a name="v4.40.0"></a>

## [v4.40.0] - 15.12.2026

### Bug Fixes:

- keep the rich text toolbar on one row and make the whole editor clickable ([#2424](https://github.com/Selleo/mentingo/issues/2424))

- stop showing Course Creator progress after changes apply ([#2418](https://github.com/Selleo/mentingo/issues/2418))

### Chores:

- enforce no-non-null-assertion and no-nested-ternary lint rules ([#2395](https://github.com/Selleo/mentingo/issues/2395))

- give the course page a cleaner, more consistent look ([#2398](https://github.com/Selleo/mentingo/issues/2398))

### Code Refactoring:

- prepare voice templates and reuse authorized turn context ([#2422](https://github.com/Selleo/mentingo/issues/2422))

- skip empty Mentor retrieval and overlap prompt reads ([#2421](https://github.com/Selleo/mentingo/issues/2421))

### Documentation:

- update changelog for version v4.40.0

- consolidate Mentingo AI feature coverage and scenarios ([#2399](https://github.com/Selleo/mentingo/issues/2399))

### Tests:

- verify background translation for long courses ([#2401](https://github.com/Selleo/mentingo/issues/2401))

<a name="v4.39.0"></a>

## [v4.39.0] - 11.12.2026

### Features:

- share external calendars with everyone, groups or specific people ([#2417](https://github.com/Selleo/mentingo/issues/2417))

- resume course translations after interruptions ([#2406](https://github.com/Selleo/mentingo/issues/2406))

- include the Core tenant on Luma requests ([#2390](https://github.com/Selleo/mentingo/issues/2390))

- show Core Assistant messages in Langfuse sessions ([#2391](https://github.com/Selleo/mentingo/issues/2391))

- introduce a refreshed, consistent look and feel across the web app ([#2372](https://github.com/Selleo/mentingo/issues/2372))

- allow access to usage and a health score for each organization ([#2371](https://github.com/Selleo/mentingo/issues/2371))

### Bug Fixes:

- show course list label on courses toggle for students ([#2420](https://github.com/Selleo/mentingo/issues/2420))

- retry invalid translation batches and preserve author edits ([#2397](https://github.com/Selleo/mentingo/issues/2397))

- recover from malformed PR video planner results ([#2394](https://github.com/Selleo/mentingo/issues/2394))

- keep course progress consistent everywhere and make it easier to… ([#2384](https://github.com/Selleo/mentingo/issues/2384))

- restore PR video recording and report release publish failures ([#2385](https://github.com/Selleo/mentingo/issues/2385))

- reopen the creator conversation when AI replies ([#2383](https://github.com/Selleo/mentingo/issues/2383))

- keep release and PR films rendering when a font lacks an emoji ([#2382](https://github.com/Selleo/mentingo/issues/2382))

- stop PDF presentations from freezing lessons ([#2381](https://github.com/Selleo/mentingo/issues/2381))

- pass the upload token to the release film publisher ([#2380](https://github.com/Selleo/mentingo/issues/2380))

- explain and block Apply for unfinished course media ([#2377](https://github.com/Selleo/mentingo/issues/2377))

- make the AI mentor placeholder text readable for low-vision learners ([#2379](https://github.com/Selleo/mentingo/issues/2379))

- show release films in a native player with a Mentingo cover ([#2376](https://github.com/Selleo/mentingo/issues/2376))

- record visible PR fixes, explain skipped videos and route release films ([#2375](https://github.com/Selleo/mentingo/issues/2375))

### Chores:

- split course transfer materializer into focused services ([#2387](https://github.com/Selleo/mentingo/issues/2387))

- add automated checks for lesson editing, live lessons and lesson access ([#2388](https://github.com/Selleo/mentingo/issues/2388))

- make SCORM import and runtime easier to maintain ([#2373](https://github.com/Selleo/mentingo/issues/2373))

- add automated checks for lesson audio progress, analytics and notifications ([#2374](https://github.com/Selleo/mentingo/issues/2374))

### Code Refactoring:

- split course controller into feature controllers ([#2386](https://github.com/Selleo/mentingo/issues/2386))

### Documentation:

- update changelog for version v4.39.0

### Tests:

- cover directory sync settings, run outcomes and scheduling ([#2415](https://github.com/Selleo/mentingo/issues/2415))

- cover article sections, visibility, resources and translations ([#2414](https://github.com/Selleo/mentingo/issues/2414))

- cover announcement audiences, read state, scheduling and emails ([#2413](https://github.com/Selleo/mentingo/issues/2413))

- cover content marketplace browsing, copying and course updates ([#2400](https://github.com/Selleo/mentingo/issues/2400))

- cover course chat realtime delivery, threads, mentions and access ([#2412](https://github.com/Selleo/mentingo/issues/2412))

- cover audio transcription and voice mentor sessions ([#2411](https://github.com/Selleo/mentingo/issues/2411))

- cover document ingestion, chunking and embeddings ([#2410](https://github.com/Selleo/mentingo/issues/2410))

- cover live training catalog, management, materials, sessions and LiveKit webhooks ([#2409](https://github.com/Selleo/mentingo/issues/2409))

- cover automation email claims, template usage and cleanup ([#2408](https://github.com/Selleo/mentingo/issues/2408))

- verify recovered AI courses are saved in Core ([#2404](https://github.com/Selleo/mentingo/issues/2404))

- verify delivery from an AI-generated automation ([#2403](https://github.com/Selleo/mentingo/issues/2403))

- verify Course Creator recovery after a lost acknowledgment ([#2396](https://github.com/Selleo/mentingo/issues/2396))

- verify course translation recovery after a failed batch ([#2392](https://github.com/Selleo/mentingo/issues/2392))

- cover file uploads, thumbnails and lesson media progress ([#2389](https://github.com/Selleo/mentingo/issues/2389))

<a name="v4.38.1"></a>

## [v4.38.1] - 02.12.2026

### Bug Fixes:

- restore creator sessions and use the published competencies SDK ([#2370](https://github.com/Selleo/mentingo/issues/2370))

### Documentation:

- update changelog for version v4.38.1

<a name="v4.38.0"></a>

## [v4.38.0] - 02.12.2026

### Features:

- build competencies and automations with live AI drafts ([#2366](https://github.com/Selleo/mentingo/issues/2366))

- send people to a custom page when an organization's access has ended ([#2363](https://github.com/Selleo/mentingo/issues/2363))

- let connected AI assistants view, check, edit and translate AI mentor and judge settings ([#2365](https://github.com/Selleo/mentingo/issues/2365))

- let connected AI assistants add images to quiz questions ([#2364](https://github.com/Selleo/mentingo/issues/2364))

- show learners feedback on their quiz answers ([#2360](https://github.com/Selleo/mentingo/issues/2360))

- add option to shuffle quiz questions and answer options for each learner's attempt ([#2359](https://github.com/Selleo/mentingo/issues/2359))

- let users adjust text size, contrast, motion and font to suit their needs ([#2357](https://github.com/Selleo/mentingo/issues/2357))

### Bug Fixes:

- fill-in-the-blanks dnd blanks look greyed out in quiz preview ([#2362](https://github.com/Selleo/mentingo/issues/2362))

- identify podcast generation in authoring progress ([#2356](https://github.com/Selleo/mentingo/issues/2356))

### Chores:

- split settings into separate parts for each feature ([#2367](https://github.com/Selleo/mentingo/issues/2367))

- make the news easier to maintain ([#2369](https://github.com/Selleo/mentingo/issues/2369))

- make user management easier to maintain ([#2368](https://github.com/Selleo/mentingo/issues/2368))

- improve backend e2e test coverage ([#2342](https://github.com/Selleo/mentingo/issues/2342))

### Code Refactoring:

- split MCP tool registrations into per-area files ([#2358](https://github.com/Selleo/mentingo/issues/2358))

### Documentation:

- update changelog for version v4.38.0

<a name="v4.37.0"></a>

## [v4.37.0] - 27.11.2026

### Features:

- automatically import users and groups from Google Workspace ([#2354](https://github.com/Selleo/mentingo/issues/2354))

- connect Google Calendar to keep your schedule and events in sync ([#2340](https://github.com/Selleo/mentingo/issues/2340))

- alert admins to courses at risk of missing their due dates and summarize overdue ones ([#2348](https://github.com/Selleo/mentingo/issues/2348))

- improve course authoring review and Mentor conduct ([#2351](https://github.com/Selleo/mentingo/issues/2351))

- add lesson podcasts and realtime authoring updates ([#2337](https://github.com/Selleo/mentingo/issues/2337))

- create standard courses with AI ([#2330](https://github.com/Selleo/mentingo/issues/2330))

- add tenant user limits with overflow and capacity alerts ([#2317](https://github.com/Selleo/mentingo/issues/2317))

- let admins assign up to five competency tracks per person ([#2326](https://github.com/Selleo/mentingo/issues/2326))

### Bug Fixes:

- track learning time for all learners and keep it saved when a long session disconnects ([#2349](https://github.com/Selleo/mentingo/issues/2349))

- keep users signed in after their roles are updated ([#2347](https://github.com/Selleo/mentingo/issues/2347))

- explain why video exports fail and retry video uploads that get interrupted ([#2345](https://github.com/Selleo/mentingo/issues/2345))

- show learner's own words when reviewing drag-and-drop blanks ([#2352](https://github.com/Selleo/mentingo/issues/2352))

- stop asking about unwatched videos when leaving a lesson where you've watched them all ([#2344](https://github.com/Selleo/mentingo/issues/2344))

### Chores:

- make the grading view clearer and easier to use ([#2343](https://github.com/Selleo/mentingo/issues/2343))

- let admins know when a marketplace course has a new version available ([#2346](https://github.com/Selleo/mentingo/issues/2346))

- automatically check the platform against accessibility standards ([#2327](https://github.com/Selleo/mentingo/issues/2327))

### Documentation:

- update changelog for version v4.37.0

- highlight live training, competencies, gamification and more in README

<a name="v4.36.0"></a>

## [v4.36.0] - 24.11.2026

### Features:

- add charts showing course activity and popularity to reports ([#2288](https://github.com/Selleo/mentingo/issues/2288))

### Bug Fixes:

- recognize PowerPoint files exported from Google Slides so they upload correctly ([#2339](https://github.com/Selleo/mentingo/issues/2339))

- keep showing upload progress until attached files finish processing ([#2315](https://github.com/Selleo/mentingo/issues/2315))

- show phishing training scenario names and descriptions in your language ([#2323](https://github.com/Selleo/mentingo/issues/2323))

### Chores:

- show the certificate ID on certificates ([#2336](https://github.com/Selleo/mentingo/issues/2336))

- resolve security warnings in our development tools ([#2333](https://github.com/Selleo/mentingo/issues/2333))

- patch the last critical security issues ([#2331](https://github.com/Selleo/mentingo/issues/2331))

- close known security holes in third-party packages ([#2329](https://github.com/Selleo/mentingo/issues/2329))

### Documentation:

- update changelog for version v4.36.0

### Styles:

- show quiz add question button as outline ([#2325](https://github.com/Selleo/mentingo/issues/2325))

<a name="v4.35.0"></a>

## [v4.35.0] - 20.11.2026

### Features:

- add discussion notification preferences and follow controls ([#2291](https://github.com/Selleo/mentingo/issues/2291))

- email forum mentions and grouped discussion replies ([#2289](https://github.com/Selleo/mentingo/issues/2289))

- notify discussion participants about new replies ([#2283](https://github.com/Selleo/mentingo/issues/2283))

- give pages and lessons unique titles and a lesson heading ([#2279](https://github.com/Selleo/mentingo/issues/2279))

### Bug Fixes:

- let screen reader and voice users find search and use the profile menu ([#2322](https://github.com/Selleo/mentingo/issues/2322))

- let screen reader and phone users use quiz fields, embeds, toasts, charts and breadcrumbs ([#2319](https://github.com/Selleo/mentingo/issues/2319))

- show which quiz answer has keyboard focus ([#2318](https://github.com/Selleo/mentingo/issues/2318))

- make grey text and link focus readable for low-vision learners ([#2284](https://github.com/Selleo/mentingo/issues/2284))

- take admins back to the users list after creating a new user ([#2310](https://github.com/Selleo/mentingo/issues/2310))

- record PR flows together with existing film credentials ([#2272](https://github.com/Selleo/mentingo/issues/2272))

- let learners see their true/false answer clearly in quiz review ([#2308](https://github.com/Selleo/mentingo/issues/2308))

- recover course generation and restore Voice Mentor streaming ([#2258](https://github.com/Selleo/mentingo/issues/2258))

- screen readers and the video player speak the user's language ([#2282](https://github.com/Selleo/mentingo/issues/2282))

- stop search boxes from dropping letters as you type ([#2281](https://github.com/Selleo/mentingo/issues/2281))

### Chores:

- support file drops across AI course creator ([#2316](https://github.com/Selleo/mentingo/issues/2316))

### Documentation:

- update changelog for version v4.35.0

### Tests:

- catch accessibility regressions in the learner app before release ([#2295](https://github.com/Selleo/mentingo/issues/2295))

- unblock E2E checks blocked by an outdated AI mentor preview expectation ([#2320](https://github.com/Selleo/mentingo/issues/2320))

- stop random failures in the course translation check for AI Judge lessons ([#2280](https://github.com/Selleo/mentingo/issues/2280))

- check that platform settings really change what users see ([#2271](https://github.com/Selleo/mentingo/issues/2271))

- catch broken dashboards and reports earlier ([#2270](https://github.com/Selleo/mentingo/issues/2270))

- catch broken learning, AI mentor, live training and statistics earlier ([#2267](https://github.com/Selleo/mentingo/issues/2267))

<a name="v4.34.0"></a>

## [v4.34.0] - 18.11.2026

### Features:

- show forum reactions and mentions in real time ([#2236](https://github.com/Selleo/mentingo/issues/2236))

- show a failed status for quizzes the learner did not pass ([#2239](https://github.com/Selleo/mentingo/issues/2239))

- allow completing fill-in-the-blank and matching questions without dragging ([#2229](https://github.com/Selleo/mentingo/issues/2229))

- show author-defined quiz feedback to students ([#2129](https://github.com/Selleo/mentingo/issues/2129)) ([#2235](https://github.com/Selleo/mentingo/issues/2235))

- add authors interface to configure quiz feedback mode and score-range messages ([#2230](https://github.com/Selleo/mentingo/issues/2230))

- let course authors set custom quiz feedback ([#2228](https://github.com/Selleo/mentingo/issues/2228))

- add videos showing visible pull request changes ([#2261](https://github.com/Selleo/mentingo/issues/2261))

### Bug Fixes:

- keep collapsed sidebar out of focus order and add skip link ([#2274](https://github.com/Selleo/mentingo/issues/2274))

- keep report filters open while searching for an option ([#2243](https://github.com/Selleo/mentingo/issues/2243))

- plan PR videos from overviews and business specs ([#2269](https://github.com/Selleo/mentingo/issues/2269))

- make the simulation chat accessible and announce new replies to screen readers ([#2268](https://github.com/Selleo/mentingo/issues/2268))

- stop arrow keys from changing answers on already-reviewed quizzes ([#2262](https://github.com/Selleo/mentingo/issues/2262))

- generate PR videos from staging review events ([#2265](https://github.com/Selleo/mentingo/issues/2265))

- give downloaded certificates a proper title, file name and language ([#2257](https://github.com/Selleo/mentingo/issues/2257))

- allow testing PR videos from staging ([#2263](https://github.com/Selleo/mentingo/issues/2263))

- make quiz answers easier to follow with screen readers ([#2256](https://github.com/Selleo/mentingo/issues/2256))

- label icon buttons in lessons and certificate preview for screen readers ([#2245](https://github.com/Selleo/mentingo/issues/2245))

### Chores:

- allow multiple integration keys per organization and enforce organization access end ([#2276](https://github.com/Selleo/mentingo/issues/2276))

- clean up course, enrollment, curriculum and learning-path e2e specs ([#2259](https://github.com/Selleo/mentingo/issues/2259))

- give course discussions their own dedicated forum pages ([#2241](https://github.com/Selleo/mentingo/issues/2241))

- improve automated testing to catch issues earlier ([#2254](https://github.com/Selleo/mentingo/issues/2254))

### Documentation:

- update changelog for version v4.34.0

### Tests:

- catch broken news, articles, Q&A, announcements and email templates earlier ([#2266](https://github.com/Selleo/mentingo/issues/2266))

- catch broken sign-in, access control and user management earlier ([#2260](https://github.com/Selleo/mentingo/issues/2260))

- cover quiz feedback ranges in duplication, transfer and translation ([#2129](https://github.com/Selleo/mentingo/issues/2129)) ([#2237](https://github.com/Selleo/mentingo/issues/2237))

- move self-onboarding recording language checks to vitest ([#2253](https://github.com/Selleo/mentingo/issues/2253))

<a name="v4.33.0"></a>

## [v4.33.0] - 17.11.2026

### Features:

- add audio completion tracking setting ([#2208](https://github.com/Selleo/mentingo/issues/2208))

- display lesson statuses in the lesson sidebar ([#2231](https://github.com/Selleo/mentingo/issues/2231))

- add forum API with general topics and course threads ([#2189](https://github.com/Selleo/mentingo/issues/2189))

- notify learners and reviewers about open answer grading ([#2225](https://github.com/Selleo/mentingo/issues/2225))

- count re-graded quiz scores toward achievements ([#2206](https://github.com/Selleo/mentingo/issues/2206))

- let reviewers grade open quiz answers ([#2179](https://github.com/Selleo/mentingo/issues/2179))

- add quiz time limit to the editor and learner view ([#2180](https://github.com/Selleo/mentingo/issues/2180))

### Bug Fixes:

- give the video play button a name instead of the thumbnail URL ([#2244](https://github.com/Selleo/mentingo/issues/2244))

- make PDF previews load reliably ([#2255](https://github.com/Selleo/mentingo/issues/2255))

- speed up SCORM export and keep SCORM preview playback stable ([#2234](https://github.com/Selleo/mentingo/issues/2234))

- remove the redundant SSO settings section ([#2201](https://github.com/Selleo/mentingo/issues/2201))

- show achievement toasts for rewards earned in lessons ([#2227](https://github.com/Selleo/mentingo/issues/2227))

- enable Voice Mentor in lesson previews for authorized users ([#2197](https://github.com/Selleo/mentingo/issues/2197))

- stretch placed matching answers across the slot and center their text ([#2205](https://github.com/Selleo/mentingo/issues/2205))

- align course completion conditions and action audiences in automations ([#2188](https://github.com/Selleo/mentingo/issues/2188))

### Chores:

- add content marketplace course preview with chapters, lessons and learning outcomes ([#2200](https://github.com/Selleo/mentingo/issues/2200))

- align registration with password login settings ([#2207](https://github.com/Selleo/mentingo/issues/2207))

- include audio playback in content lesson learning time calculations ([#2191](https://github.com/Selleo/mentingo/issues/2191))

### Documentation:

- update changelog for version v4.33.0

### Tests:

- cover matching questions in duplication, translation and SCORM ([#2223](https://github.com/Selleo/mentingo/issues/2223))

<a name="v4.32.0"></a>

## [v4.32.0] - 12.11.2026

### Features:

- add matching questions to quizzes ([#2178](https://github.com/Selleo/mentingo/issues/2178))

### Bug Fixes:

- keep the sidebar visible during course page loading ([#2195](https://github.com/Selleo/mentingo/issues/2195))

### Chores:

- improve Slack login reliability and redirect authentication errors to the login page ([#2196](https://github.com/Selleo/mentingo/issues/2196))

- improve table layouts and simplify the settings experience ([#2193](https://github.com/Selleo/mentingo/issues/2193))

- make outbox event processing reliable and unified ([#2181](https://github.com/Selleo/mentingo/issues/2181))

- add activity logs to native import and export ([#2175](https://github.com/Selleo/mentingo/issues/2175))

### Documentation:

- update changelog for version v4.32.0

<a name="v4.31.1"></a>

## [v4.31.1] - 11.11.2026

### Features:

- use native Luma chat and embeddings with Core fallback ([#2111](https://github.com/Selleo/mentingo/issues/2111))

- make open quiz answers wait for review ([#2168](https://github.com/Selleo/mentingo/issues/2168))

### Bug Fixes:

- show tutorial steps clearly and publish videos in parallel ([#2150](https://github.com/Selleo/mentingo/issues/2150))

- prevent voice mentor audio gaps during authentication ([#2192](https://github.com/Selleo/mentingo/issues/2192))

- ensure learning outcomes are preserved when sharing courses ([#2169](https://github.com/Selleo/mentingo/issues/2169))

### Documentation:

- update changelog for version v4.31.1

### Tests:

- add AI evaluators and history-based regression datasets ([#2105](https://github.com/Selleo/mentingo/issues/2105))

<a name="v4.31.0"></a>

## [v4.31.0] - 10.11.2026

### Features:

- sort report columns and show latest activity first ([#2118](https://github.com/Selleo/mentingo/issues/2118))

- enforce quiz time limits on the server ([#2177](https://github.com/Selleo/mentingo/issues/2177))

- rank learners on gamification leaderboards ([#2167](https://github.com/Selleo/mentingo/issues/2167))

### Bug Fixes:

- prevent login issues when MFA role settings are missing ([#2186](https://github.com/Selleo/mentingo/issues/2186))

- guide learners to sign in when accessing content without being logged in ([#2184](https://github.com/Selleo/mentingo/issues/2184))

- show lesson preview prompts only on quizzes ([#2170](https://github.com/Selleo/mentingo/issues/2170))

### Chores:

- improve the course list banner for a better browsing experience ([#2183](https://github.com/Selleo/mentingo/issues/2183))

### Documentation:

- update changelog for version v4.31.0

<a name="v4.30.0"></a>

## [v4.30.0] - 09.11.2026

### Features:

- add reviewer role for grading open quiz answers ([#2166](https://github.com/Selleo/mentingo/issues/2166))

- let admins configure gamification and custom achievements ([#2160](https://github.com/Selleo/mentingo/issues/2160))

- support interactive AI Mentor course previews ([#2161](https://github.com/Selleo/mentingo/issues/2161))

- place source images without rewriting lessons ([#2154](https://github.com/Selleo/mentingo/issues/2154))

- build gamification core with achievements, XP and levels ([#2151](https://github.com/Selleo/mentingo/issues/2151))

### Bug Fixes:

- ensure the embedded lesson editor updates correctly when switching lessons ([#2164](https://github.com/Selleo/mentingo/issues/2164))

- allow updating global course preview settings in support mode ([#2165](https://github.com/Selleo/mentingo/issues/2165))

- find product tutorials in the assistant ([#2162](https://github.com/Selleo/mentingo/issues/2162))

- make learning path statuses consistent with courses ([#2158](https://github.com/Selleo/mentingo/issues/2158))

### Chores:

- enhance color personalization and branding settings ([#2163](https://github.com/Selleo/mentingo/issues/2163))

- allow creating new competencies directly within job profiles ([#2159](https://github.com/Selleo/mentingo/issues/2159))

- secure certificate rendering and sharing ([#2155](https://github.com/Selleo/mentingo/issues/2155))

- enforce MFA and session boundaries ([#2153](https://github.com/Selleo/mentingo/issues/2153))

- isolate SCORM content on a dedicated origin with short-lived grants ([#2148](https://github.com/Selleo/mentingo/issues/2148))

- enhance platform security for a safer user experience ([#2146](https://github.com/Selleo/mentingo/issues/2146))

### Documentation:

- update changelog for version v4.30.0

<a name="v4.29.0"></a>

## [v4.29.0] - 05.11.2026

### Features:

- preview free public courses before enrollment ([#2156](https://github.com/Selleo/mentingo/issues/2156))

- add searchable self-onboarding videos and automated publishing ([#2115](https://github.com/Selleo/mentingo/issues/2115))

- enable single sign-on (SSO) with Microsoft Entra for easier login ([#2117](https://github.com/Selleo/mentingo/issues/2117))

### Bug Fixes:

- show enrolled course authors in the course's enrolled students list ([#2157](https://github.com/Selleo/mentingo/issues/2157))

- preserve final tutorial captions when publishing videos ([#2147](https://github.com/Selleo/mentingo/issues/2147))

- preserve learning outcomes in native course imports ([#2145](https://github.com/Selleo/mentingo/issues/2145))

- reuse existing categories when importing course packages ([#2114](https://github.com/Selleo/mentingo/issues/2114))

- move source icons right of AI conversation titles and hide row status ([#2112](https://github.com/Selleo/mentingo/issues/2112))

- name native course exports after course titles ([#2109](https://github.com/Selleo/mentingo/issues/2109))

- simplify course catalog entry and update Polish naming ([#2108](https://github.com/Selleo/mentingo/issues/2108))

- keep drawers and page edges visible in films ([#2107](https://github.com/Selleo/mentingo/issues/2107))

- reuse the shared Slack icon in AI Conversations ([#2106](https://github.com/Selleo/mentingo/issues/2106))

- watch release films directly in release notes ([#2104](https://github.com/Selleo/mentingo/issues/2104))

### Chores:

- add a user switcher to simplify testing during development ([#2152](https://github.com/Selleo/mentingo/issues/2152))

- improve course package handling to increase app performance ([#2113](https://github.com/Selleo/mentingo/issues/2113))

### Documentation:

- update changelog for version v4.29.0

<a name="v4.28.0"></a>

## [v4.28.0] - 02.11.2026

### Features:

- add audio player to content lessons ([#2100](https://github.com/Selleo/mentingo/issues/2100))

- show signed external assistant conversations in Mentingo ([#2096](https://github.com/Selleo/mentingo/issues/2096))

### Bug Fixes:

- stabilize release film recording and narration ([#2103](https://github.com/Selleo/mentingo/issues/2103))

- keep existing content when opening the article editor ([#2102](https://github.com/Selleo/mentingo/issues/2102))

- ensure all document attachments are preserved in articles and news ([#2101](https://github.com/Selleo/mentingo/issues/2101))

### Documentation:

- update changelog for version v4.28.0

<a name="v4.27.0"></a>

## [v4.27.0] - 30.10.2026

### Features:

- introduce competencies plugin to help manage and track learner skills ([#2090](https://github.com/Selleo/mentingo/issues/2090))

- add course authoring Autopilot and multi-file uploads ([#2097](https://github.com/Selleo/mentingo/issues/2097))

### Bug Fixes:

- grant assistant runtime database access during migrations ([#2098](https://github.com/Selleo/mentingo/issues/2098))

### Chores:

- introduce a new workflow trigger for when users join groups ([#2092](https://github.com/Selleo/mentingo/issues/2092))

- improve phishing plugin's views ([#2073](https://github.com/Selleo/mentingo/issues/2073))

### Documentation:

- update changelog for version v4.27.0

- update changelog for version v4.26.0

<a name="v4.26.0"></a>

## [v4.26.0] - 29.10.2026

### Features:

- add permission-aware AI Assistant with persistent conversations ([#2078](https://github.com/Selleo/mentingo/issues/2078))

- allow learners to optionally repeat courses to reinforce their knowledge and skills ([#2053](https://github.com/Selleo/mentingo/issues/2053))

### Bug Fixes:

- maintain better course hero quality and add thumbnail fallback ([#2094](https://github.com/Selleo/mentingo/issues/2094))

- restore valid certificate downloads for authorized users ([#2093](https://github.com/Selleo/mentingo/issues/2093))

- find lesson attachments through learner MCP search ([#2089](https://github.com/Selleo/mentingo/issues/2089))

- preserve light-mode branding in email clients ([#2085](https://github.com/Selleo/mentingo/issues/2085))

- ensure users can log in through their provider after a role change ([#2082](https://github.com/Selleo/mentingo/issues/2082))

- keep database migrations independent of runtime roles ([#2083](https://github.com/Selleo/mentingo/issues/2083))

- restore assistant deployment and browser test startup ([#2081](https://github.com/Selleo/mentingo/issues/2081))

- preserve actionable course application failures ([#2079](https://github.com/Selleo/mentingo/issues/2079))

- hide sign-up while registration settings load and remove stray zero render ([#2076](https://github.com/Selleo/mentingo/issues/2076))

- prevent unauthorized access to protected pages ([#2075](https://github.com/Selleo/mentingo/issues/2075))

### Chores:

- improve environment configuration page ([#2095](https://github.com/Selleo/mentingo/issues/2095))

- increase Learn API CPU and memory allocation ([#2086](https://github.com/Selleo/mentingo/issues/2086))

- improve settings navigation with new tabs and highlight recommended courses layout ([#2074](https://github.com/Selleo/mentingo/issues/2074))

### Code Refactoring:

- course service for easier maintainability ([#2080](https://github.com/Selleo/mentingo/issues/2080))

### Documentation:

- update changelog for version v4.26.0

<a name="v4.25.0"></a>

## [v4.25.0] - 23.10.2026

### Features:

- group global search results by course and clarify AI search ([#2069](https://github.com/Selleo/mentingo/issues/2069))

- allow organizations to configure their preferred login methods ([#2041](https://github.com/Selleo/mentingo/issues/2041))

- find relevant content across courses and uploaded documents ([#2068](https://github.com/Selleo/mentingo/issues/2068))

- show AI course progress and background notifications ([#2058](https://github.com/Selleo/mentingo/issues/2058))

- load the course picker with infinite scroll ([#2065](https://github.com/Selleo/mentingo/issues/2065))

- inline admin editing on the modern courses page ([#2059](https://github.com/Selleo/mentingo/issues/2059))

### Bug Fixes:

- keep voice mentor delivery consistent across sentences ([#2066](https://github.com/Selleo/mentingo/issues/2066))

- move activity logs to the user dropdown ([#2067](https://github.com/Selleo/mentingo/issues/2067))

- prevent duplicate avatars from appearing before text responses in AI mentor ([#2063](https://github.com/Selleo/mentingo/issues/2063))

- help MCP agents read lessons without guessing chapter IDs ([#2061](https://github.com/Selleo/mentingo/issues/2061))

### Chores:

- improve the learning paths view for more user-friendly experience ([#2071](https://github.com/Selleo/mentingo/issues/2071))

### Documentation:

- update changelog for version v4.25.0

<a name="v4.24.0"></a>

## [v4.24.0] - 21.10.2026

### Features:

- introduce content marketplace to make discovering and accessing learning content easier ([#2054](https://github.com/Selleo/mentingo/issues/2054))

- let student assistants read free public and enrolled lessons ([#2052](https://github.com/Selleo/mentingo/issues/2052))

- automatically attach release films above release notes ([#2046](https://github.com/Selleo/mentingo/issues/2046))

### Bug Fixes:

- prevent session interruptions caused by issues during authentication token refresh ([#2057](https://github.com/Selleo/mentingo/issues/2057))

- allow default MCP connections with account access ([#2048](https://github.com/Selleo/mentingo/issues/2048))

### Chores:

- allow demos to pause background search indexing ([#2060](https://github.com/Selleo/mentingo/issues/2060))

- disable tracing for global-search embeddings ([#2051](https://github.com/Selleo/mentingo/issues/2051))

### Documentation:

- update changelog for version v4.24.0

<a name="v4.23.0"></a>

## [v4.23.0] - 16.10.2026

### Features:

- adapt voice delivery and guidance to the configured provider ([#2045](https://github.com/Selleo/mentingo/issues/2045))

- trace MCP tool calls in Langfuse ([#2044](https://github.com/Selleo/mentingo/issues/2044))

- add hybrid search and scoped student MCP tools ([#2037](https://github.com/Selleo/mentingo/issues/2037))

- introduce reports for easier tracking and analysis of platform data ([#2030](https://github.com/Selleo/mentingo/issues/2030))

- expand MCP administration and search ([#2032](https://github.com/Selleo/mentingo/issues/2032))

- introduce automations for managing email workflows, recipients and templates ([#2026](https://github.com/Selleo/mentingo/issues/2026))

### Bug Fixes:

- align MCP trace user identity with AI Mentor ([#2047](https://github.com/Selleo/mentingo/issues/2047))

- recover course previews and optional images ([#2029](https://github.com/Selleo/mentingo/issues/2029))

- prevent competing session synchronizer update loops ([#2039](https://github.com/Selleo/mentingo/issues/2039))

- complete knowledge-file search and simplify AI search controls ([#2038](https://github.com/Selleo/mentingo/issues/2038))

- prevent navigation loops and standardize route data loading ([#2031](https://github.com/Selleo/mentingo/issues/2031))

### Chores:

- update phishing views to match the design system ([#2024](https://github.com/Selleo/mentingo/issues/2024))

### Code Refactoring:

- centralize and harden course and learning path sharing ([#2042](https://github.com/Selleo/mentingo/issues/2042))

- use shared mentingo package repository for the voice mentor and judge result UI ([#2023](https://github.com/Selleo/mentingo/issues/2023))

### Documentation:

- update changelog for version v4.23.0

- document Mentingo MCP capabilities and setup ([#2014](https://github.com/Selleo/mentingo/issues/2014))

<a name="v4.22.0"></a>

## [v4.22.0] - 10.10.2026

### Features:

- add reviewable AI course authoring ([#2025](https://github.com/Selleo/mentingo/issues/2025))

### Bug Fixes:

- verify blocking errors before failing learners ([#2018](https://github.com/Selleo/mentingo/issues/2018))

- make AI Mentor replies more natural with Luna low reasoning ([#2013](https://github.com/Selleo/mentingo/issues/2013))

### Chores:

- simplify lesson headers and sidebar labels ([#2011](https://github.com/Selleo/mentingo/issues/2011))

### Documentation:

- update changelog for version v4.22.0

### Styles:

- show lesson types when hovering over icons in the course table of contents ([#2015](https://github.com/Selleo/mentingo/issues/2015))

<a name="v4.21.0"></a>

## [v4.21.0] - 02.10.2026

### Features:

- add simulations and Mission Control integration

- add Mentingo MCP server ([#1994](https://github.com/Selleo/mentingo/issues/1994))

- allow admins to archive courses ([#2000](https://github.com/Selleo/mentingo/issues/2000))

- implement native Mentingo package export and import ([#1997](https://github.com/Selleo/mentingo/issues/1997))

- enable admins to create and customize email templates ([#1977](https://github.com/Selleo/mentingo/issues/1977))

### Bug Fixes:

- align production Docker toolchain with workspace

- return learners to their intended course after registration ([#2006](https://github.com/Selleo/mentingo/issues/2006))

- simplify the login changelog link to display only the version number ([#2009](https://github.com/Selleo/mentingo/issues/2009))

- restore application deployments ([#2008](https://github.com/Selleo/mentingo/issues/2008))

- return users to their intended route after provider login ([#1995](https://github.com/Selleo/mentingo/issues/1995))

- preserve localized AI Mentor content correctly when duplicating courses ([#2002](https://github.com/Selleo/mentingo/issues/2002))

- restore reliable master course sharing after the quiz updates ([#1987](https://github.com/Selleo/mentingo/issues/1987))

### Chores:

- add automated release video recording for local and CI workflows ([#2003](https://github.com/Selleo/mentingo/issues/2003))

- add activity logs to track changes made to email templates ([#2004](https://github.com/Selleo/mentingo/issues/2004))

- display the platform signet in mobile navigation ([#2007](https://github.com/Selleo/mentingo/issues/2007))

- disable user sign-ups by default for newly created tenants ([#2005](https://github.com/Selleo/mentingo/issues/2005))

- improve how deleted users are displayed ([#2001](https://github.com/Selleo/mentingo/issues/2001))

- improve enrolled tab layout ([#1985](https://github.com/Selleo/mentingo/issues/1985))

### Code Refactoring:

- improve quiz reliability and maintainability for a smoother learner experience ([#1946](https://github.com/Selleo/mentingo/issues/1946))

### Documentation:

- update changelog for version v4.21.0

<a name="v4.20.1"></a>

## [v4.20.1] - 21.09.2026

### Bug Fixes:

- preserve transparency in PNG platform logos ([#1983](https://github.com/Selleo/mentingo/issues/1983))

- ensure courses can be shared correctly and display the right author ([#1968](https://github.com/Selleo/mentingo/issues/1968))

### Documentation:

- update changelog for version v4.20.1

<a name="v4.20.0"></a>

## [v4.20.0] - 18.09.2026

### Features:

- enable voice conversations in AI Mentor Practice ([#1973](https://github.com/Selleo/mentingo/issues/1973))

- let admins review AI conversations and past practice attempts ([#1972](https://github.com/Selleo/mentingo/issues/1972))

- add scrollable voice mentor history and word highlighting to welcome messages ([#1970](https://github.com/Selleo/mentingo/issues/1970))

### Chores:

- display global search on mobile ([#1978](https://github.com/Selleo/mentingo/issues/1978))

### Documentation:

- update changelog for version v4.20.0

- rewrite README, add trust-layer and GEO docs, add real screenshots ([#1976](https://github.com/Selleo/mentingo/issues/1976))

### Tests:

- extend news test coverage ([#1980](https://github.com/Selleo/mentingo/issues/1980))

- extend course discussions test coverage ([#1979](https://github.com/Selleo/mentingo/issues/1979))

<a name="v4.19.1"></a>

## [v4.19.1] - 08.09.2026

### Features:

- let integrations update tenant environment settings ([#1963](https://github.com/Selleo/mentingo/issues/1963))

- generate AI Mentor settings with the organization’s selected AI provider ([#1926](https://github.com/Selleo/mentingo/issues/1926))

### Bug Fixes:

- keep AI Mentor transcripts readable while improving pronunciation ([#1960](https://github.com/Selleo/mentingo/issues/1960))

- correct group manager statistics for more accurate reporting ([#1956](https://github.com/Selleo/mentingo/issues/1956))

- prevent live training issues when settings are changed during an active session ([#1957](https://github.com/Selleo/mentingo/issues/1957))

### Chores:

- open the relevant course directly from mention notifications ([#1962](https://github.com/Selleo/mentingo/issues/1962))

- improve drag-and-drop support for uploading multiple files ([#1961](https://github.com/Selleo/mentingo/issues/1961))

### Documentation:

- update changelog for version v4.19.1

<a name="v4.19.0"></a>

## [v4.19.0] - 04.09.2026

### Features:

- make AI Mentor voice conversations faster and more reliable ([#1924](https://github.com/Selleo/mentingo/issues/1924))

- introduce a group manager role for managing assigned user groups ([#1927](https://github.com/Selleo/mentingo/issues/1927))

### Bug Fixes:

- restore reliable frontend end-to-end tests ([#1954](https://github.com/Selleo/mentingo/issues/1954))

- prevent course overview hero image from flickering ([#1950](https://github.com/Selleo/mentingo/issues/1950))

- keep resource library buttons responsive while videos are uploading ([#1949](https://github.com/Selleo/mentingo/issues/1949))

- display breadcrumb navigation in the correct language ([#1942](https://github.com/Selleo/mentingo/issues/1942))

- ensure the mention picker stays fully visible in course discussions ([#1930](https://github.com/Selleo/mentingo/issues/1930))

- ensure global search course progress is correctly displayed ([#1928](https://github.com/Selleo/mentingo/issues/1928))

- prevent course progress in draft mode and restore the summary generation button ([#1925](https://github.com/Selleo/mentingo/issues/1925))

- migrate Langfuse tracing to v4 ([#1912](https://github.com/Selleo/mentingo/issues/1912))

- propagate AI Mentor custom voices through course sharing ([#1874](https://github.com/Selleo/mentingo/issues/1874))

### Chores:

- improve the look of To-do and AI Mentor tiles on the dashboard ([#1948](https://github.com/Selleo/mentingo/issues/1948))

- improve the default dashboard tile order for a more intuitive layout ([#1947](https://github.com/Selleo/mentingo/issues/1947))

- prevent editing course details for shared courses ([#1943](https://github.com/Selleo/mentingo/issues/1943))

- improve course access handling and refresh error page styling ([#1939](https://github.com/Selleo/mentingo/issues/1939))

- improve logo appearance and consistency in navigation ([#1938](https://github.com/Selleo/mentingo/issues/1938))

- improve rich text styling in content lesson ([#1937](https://github.com/Selleo/mentingo/issues/1937))

- show the correct course author when sharing courses ([#1940](https://github.com/Selleo/mentingo/issues/1940))

- make horizontally scrolling through course lists smoother with improved preloading ([#1933](https://github.com/Selleo/mentingo/issues/1933))

- ensure AI Mentor task description heading styles display correctly ([#1932](https://github.com/Selleo/mentingo/issues/1932))

- improve certificate signature quality and appearance ([#1929](https://github.com/Selleo/mentingo/issues/1929))

- make duplicating courses smoother and more intuitive ([#1931](https://github.com/Selleo/mentingo/issues/1931))

- show a clear error when a course trailer file is too large ([#1934](https://github.com/Selleo/mentingo/issues/1934))

- improve learner experience with required video progress ([#1936](https://github.com/Selleo/mentingo/issues/1936))

### Documentation:

- update changelog for version v4.19.0

- update bunny configuration information ([#1951](https://github.com/Selleo/mentingo/issues/1951))

<a name="v4.18.0"></a>

## [v4.18.0] - 20.08.2026

### Features:

- make course time estimates reflect video length ([#1920](https://github.com/Selleo/mentingo/issues/1920))

- allow admins to highlight selected courses as featured ([#1889](https://github.com/Selleo/mentingo/issues/1889))

### Bug Fixes:

- prevent course loading flicker and improve the responsive course overview ([#1918](https://github.com/Selleo/mentingo/issues/1918))

- improve learner progress tracking and dashboard clarity for AI Mentor practice ([#1909](https://github.com/Selleo/mentingo/issues/1909))

### Documentation:

- update changelog for version v4.18.0

<a name="v4.17.1"></a>

## [v4.17.1] - 18.08.2026

### Bug Fixes:

- prevent dashboard redirect loops after session refresh ([#1902](https://github.com/Selleo/mentingo/issues/1902))

### Documentation:

- update changelog for version v4.17.1

<a name="v4.17.0"></a>

## [v4.17.0] - 18.08.2026

### Features:

- speed up AI Mentor lesson creation and deliver more realistic learner practice ([#1818](https://github.com/Selleo/mentingo/issues/1818))

- tailor dashboard widgets for learners, administrators, and content creators ([#1893](https://github.com/Selleo/mentingo/issues/1893))

- allow content creators to make their resources private ([#1879](https://github.com/Selleo/mentingo/issues/1879))

- introduce a customizable dashboard with role-based widgets and layouts saving ([#1797](https://github.com/Selleo/mentingo/issues/1797))

### Bug Fixes:

- ensure AI translations use the correct lesson title instead of the lesson description ([#1885](https://github.com/Selleo/mentingo/issues/1885))

- avoid app rendering errors during auth transitions ([#1880](https://github.com/Selleo/mentingo/issues/1880))

- display correct translations for localized categories and groups ([#1738](https://github.com/Selleo/mentingo/issues/1738))

- prevent occasional app loading issues and flickering when updating courses ([#1873](https://github.com/Selleo/mentingo/issues/1873))

### Chores:

- show additional activity details in the activity logs table ([#1882](https://github.com/Selleo/mentingo/issues/1882))

- take students directly to the first lesson after enrolling in a course ([#1881](https://github.com/Selleo/mentingo/issues/1881))

- improve design for changing course list layout ([#1420](https://github.com/Selleo/mentingo/issues/1420)) ([#1735](https://github.com/Selleo/mentingo/issues/1735))

### Documentation:

- update changelog for version v4.17.0

<a name="v4.16.0"></a>

## [v4.16.0] - 11.08.2026

### Features:

- let managing admins impersonate any organization user ([#1850](https://github.com/Selleo/mentingo/issues/1850))

- implement modern course overview ([#1766](https://github.com/Selleo/mentingo/issues/1766))

- enable Outlook Calendar integration for easier event management ([#1801](https://github.com/Selleo/mentingo/issues/1801))

- allow admins to generate AI mentor evaluation configurations with AI ([#1802](https://github.com/Selleo/mentingo/issues/1802))

- add in-app mention notifications and improve the notification system ([#1753](https://github.com/Selleo/mentingo/issues/1753))

- allow translating ai mentor name ([#1788](https://github.com/Selleo/mentingo/issues/1788))

- add structured AI judge configuration ([#1779](https://github.com/Selleo/mentingo/issues/1779))

### Bug Fixes:

- allow users to continue progressing through courses with legacy videos ([#1859](https://github.com/Selleo/mentingo/issues/1859))

- stabilize course statistics queries ([#1844](https://github.com/Selleo/mentingo/issues/1844))

- prevent historical admin announcements from appearing for new content creators ([#1848](https://github.com/Selleo/mentingo/issues/1848))

- block sharing with inactive organizations and allow organization deletion ([#1842](https://github.com/Selleo/mentingo/issues/1842))

- ensure reliable article editing access for content creators ([#1840](https://github.com/Selleo/mentingo/issues/1840))

- align permission matrix with enforced access ([#1839](https://github.com/Selleo/mentingo/issues/1839))

- allow content creators to read groups ([#1837](https://github.com/Selleo/mentingo/issues/1837))

- prevent app crashes by safely processing each organization’s data access ([#1831](https://github.com/Selleo/mentingo/issues/1831))

- allow users to delete chapters with existing student progress ([#1820](https://github.com/Selleo/mentingo/issues/1820))

- ensure imported students are enrolled in courses assigned to their groups ([#1819](https://github.com/Selleo/mentingo/issues/1819))

- ensure course attachments and cover image variants are copied correctly ([#1791](https://github.com/Selleo/mentingo/issues/1791))

- preserve shared course status when the source course is updated ([#1786](https://github.com/Selleo/mentingo/issues/1786))

### Chores:

- centralize course management in the course overview ([#1866](https://github.com/Selleo/mentingo/issues/1866))

- add French language support across the platform ([#1832](https://github.com/Selleo/mentingo/issues/1832))

- improve news and knowledge base editing experience ([#1829](https://github.com/Selleo/mentingo/issues/1829))

- remove redundant category archiving functionality ([#1823](https://github.com/Selleo/mentingo/issues/1823))

- include live training details in calendar activity logs ([#1826](https://github.com/Selleo/mentingo/issues/1826))

- limit content creators to viewing statistics for their own courses ([#1827](https://github.com/Selleo/mentingo/issues/1827))

- record course deletions in activity logs ([#1822](https://github.com/Selleo/mentingo/issues/1822))

- display organization activity metrics in the organization list ([#1798](https://github.com/Selleo/mentingo/issues/1798))

- add activity logging and test coverage for SCORM and development paths ([#1768](https://github.com/Selleo/mentingo/issues/1768))

- improve course statistics search and course list hero responsiveness ([#1793](https://github.com/Selleo/mentingo/issues/1793))

- optimize average quiz results load time ([#1771](https://github.com/Selleo/mentingo/issues/1771))

- refine AI mentor prompts for better responses ([#1787](https://github.com/Selleo/mentingo/issues/1787))

- add an integration endpoint for updating tenant information ([#1773](https://github.com/Selleo/mentingo/issues/1773))

### Code Refactoring:

- improve entity type validation with reusable guards ([#1748](https://github.com/Selleo/mentingo/issues/1748))

### Documentation:

- update changelog for version v4.16.0

<a name="v4.15.0"></a>

## [v4.15.0] - 14.07.2026

### Features:

- add an option to install the platform as an app (PWA) ([#1764](https://github.com/Selleo/mentingo/issues/1764))

- add option to require password change on login ([#1763](https://github.com/Selleo/mentingo/issues/1763))

- allow configuring local LLM providers ([#1754](https://github.com/Selleo/mentingo/issues/1754))

- add progress bar showing video progression ([#1744](https://github.com/Selleo/mentingo/issues/1744))

### Bug Fixes:

- correct behavior of scale question type ([#1745](https://github.com/Selleo/mentingo/issues/1745))

### Chores:

- improve ai mentor user experience for students ([#1765](https://github.com/Selleo/mentingo/issues/1765))

- allow uploading multiple files to the asset library at once ([#1755](https://github.com/Selleo/mentingo/issues/1755))

- add an option to automatically translate AI mentor instructions and completion conditions using AI ([#1742](https://github.com/Selleo/mentingo/issues/1742))

- improve the live training management experience for admins ([#1740](https://github.com/Selleo/mentingo/issues/1740))

- improve activity logs for article language changes ([#1760](https://github.com/Selleo/mentingo/issues/1760))

- improve resending password emails experience ([#1728](https://github.com/Selleo/mentingo/issues/1728))

- add automatic database migrations during application startup ([#1684](https://github.com/Selleo/mentingo/issues/1684))

- protect private courses from being deleted ([#1727](https://github.com/Selleo/mentingo/issues/1727))

- improve global search with base language matching ([#1730](https://github.com/Selleo/mentingo/issues/1730))

### Documentation:

- update changelog for version v4.15.0

<a name="v4.14.1"></a>

## [v4.14.1] - 06.07.2026

### Bug Fixes:

- video completion tracking for multilingual courses and for disabled tracking ([#1733](https://github.com/Selleo/mentingo/issues/1733))

- correct fill-in-the-blank behavior when quiz feedback is hidden ([#1726](https://github.com/Selleo/mentingo/issues/1726))

### Chores:

- add a migration to backfill existing video lesson progress data ([#1734](https://github.com/Selleo/mentingo/issues/1734))

### Documentation:

- update changelog for version v4.14.1

<a name="v4.14.0"></a>

## [v4.14.0] - 01.07.2026

### Features:

- allow bulk status and category updates for courses ([#1681](https://github.com/Selleo/mentingo/issues/1681))

- allow admins to duplicate course ([#1686](https://github.com/Selleo/mentingo/issues/1686))

- add keyboard shortcuts for easier video playback control ([#1687](https://github.com/Selleo/mentingo/issues/1687))

- add translation support for AI mentor instructions and completion conditions ([#1689](https://github.com/Selleo/mentingo/issues/1689))

- allow admins to resend password setup and reset emails to users ([#1675](https://github.com/Selleo/mentingo/issues/1675))

- save video progress so learners can resume where they left off ([#1670](https://github.com/Selleo/mentingo/issues/1670))

- allow video lessons to be completed based on watched frame coverage ([#1633](https://github.com/Selleo/mentingo/issues/1633))

### Bug Fixes:

- video playback access for unregistered users ([#1711](https://github.com/Selleo/mentingo/issues/1711))

- display the correct sentence in fill-in-the-blank exercises ([#1682](https://github.com/Selleo/mentingo/issues/1682))

- correct hero preview redirect ([#1673](https://github.com/Selleo/mentingo/issues/1673))

### Chores:

- expand activity log filters for easier searching ([#1709](https://github.com/Selleo/mentingo/issues/1709))

- add Spanish language support ([#1706](https://github.com/Selleo/mentingo/issues/1706))

- add trainer role to MFA enforcement settings ([#1700](https://github.com/Selleo/mentingo/issues/1700))

- improve the ordering of completed courses ([#1701](https://github.com/Selleo/mentingo/issues/1701))

- improve public chapter access for free courses ([#1699](https://github.com/Selleo/mentingo/issues/1699))

- extend integration API with tenant creation and deactivation endpoints ([#1690](https://github.com/Selleo/mentingo/issues/1690))

- improve AI mentor feedback quality and clarity ([#1680](https://github.com/Selleo/mentingo/issues/1680))

- use optimized image variants across the platform ([#1676](https://github.com/Selleo/mentingo/issues/1676))

- improve video playback quality with resolution controls ([#1674](https://github.com/Selleo/mentingo/issues/1674))

- add a native time input option to calendar date and time fields ([#1664](https://github.com/Selleo/mentingo/issues/1664))

- add a sample user import file ([#1672](https://github.com/Selleo/mentingo/issues/1672))

- improve live training session interface ([#1668](https://github.com/Selleo/mentingo/issues/1668))

- allow users to have separate accounts with the same email across tenants ([#1665](https://github.com/Selleo/mentingo/issues/1665))

### Documentation:

- update changelog for version v4.14.0

- update deployment documentation with Docker log retention guidelines ([#1679](https://github.com/Selleo/mentingo/issues/1679))

- add business document specifications ([#1625](https://github.com/Selleo/mentingo/issues/1625))

- add setup guide for LiveKit integration ([#1659](https://github.com/Selleo/mentingo/issues/1659))

<a name="v4.13.0"></a>

## [v4.13.0] - 23.06.2026

### Features:

- generate multiple image resolutions automatically on upload ([#1640](https://github.com/Selleo/mentingo/issues/1640))

### Bug Fixes:

- prevent external HTTP resources from being routed through S3 ([#1661](https://github.com/Selleo/mentingo/issues/1661))

- resolve tenants correctly in LiveKit webhooks based on the host ([#1663](https://github.com/Selleo/mentingo/issues/1663))

- make email triggers work properly and improve their test coverage ([#1654](https://github.com/Selleo/mentingo/issues/1654))

- reset quiz questions properly when retaking a quiz ([#1652](https://github.com/Selleo/mentingo/issues/1652))

- improve group selector search in the user edit view ([#1649](https://github.com/Selleo/mentingo/issues/1649))

### Chores:

- improve support mode by allowing admin user impersonation ([#1660](https://github.com/Selleo/mentingo/issues/1660))

- improve user import reliability and performance ([#1646](https://github.com/Selleo/mentingo/issues/1646))

- improve AI mentor lesson feedback and voice mode experience ([#1650](https://github.com/Selleo/mentingo/issues/1650))

- centralize global search and improve its reliability ([#1648](https://github.com/Selleo/mentingo/issues/1648))

- hide AI mentor results when AI services are not configured ([#1656](https://github.com/Selleo/mentingo/issues/1656))

- display certificate expiry dates for clearer certificate validity ([#1631](https://github.com/Selleo/mentingo/issues/1631))

### Documentation:

- update changelog for version v4.13.0

<a name="v4.12.1"></a>

## [v4.12.1] - 19.06.2026

### Bug Fixes:

- show author avatar and name for unregistered users ([#1653](https://github.com/Selleo/mentingo/issues/1653))

- show course preview cards correctly during AI course generation ([#1645](https://github.com/Selleo/mentingo/issues/1645))

- improve hero news image display ([#1644](https://github.com/Selleo/mentingo/issues/1644))

### Chores:

- improve live training experience based on feedback ([#1630](https://github.com/Selleo/mentingo/issues/1630))

### Documentation:

- update changelog for version v4.12.1

<a name="v4.12.0"></a>

## [v4.12.0] - 17.06.2026

### Bug Fixes:

- exclude deleted users from course statistics ([#1621](https://github.com/Selleo/mentingo/issues/1621))

### Chores:

- improve AI-powered course generation quality and reliability ([#1620](https://github.com/Selleo/mentingo/issues/1620))

- improve voice mentor responses ([#1626](https://github.com/Selleo/mentingo/issues/1626))

- add a direct link to the changelog from the login page version number ([#1627](https://github.com/Selleo/mentingo/issues/1627))

- disable enrollment actions until users are selected ([#1622](https://github.com/Selleo/mentingo/issues/1622))

### Code Refactoring:

- improve resource library structure for easier maintenance ([#1628](https://github.com/Selleo/mentingo/issues/1628))

### Documentation:

- update changelog for version v4.12.0

### Tests:

- add coverage for course discussions ([#1623](https://github.com/Selleo/mentingo/issues/1623))

<a name="v4.11.0"></a>

## [v4.11.0] - 11.06.2026

### Features:

- add course due date notifications ([#1567](https://github.com/Selleo/mentingo/issues/1567))

### Bug Fixes:

- restore proper color picker rendering across the platform ([#1615](https://github.com/Selleo/mentingo/issues/1615))

- preserve AI mentor lesson content when changing mentor avatars ([#1613](https://github.com/Selleo/mentingo/issues/1613))

- add missing translations in the permission matrix ([#1603](https://github.com/Selleo/mentingo/issues/1603))

- improve continue learning button behavior and navigation logic ([#1601](https://github.com/Selleo/mentingo/issues/1601))

- correct signup redirection for imported users ([#1596](https://github.com/Selleo/mentingo/issues/1596))

- improve SCORM export reliability and error handling ([#1595](https://github.com/Selleo/mentingo/issues/1595))

- restore reliable report downloads ([#1599](https://github.com/Selleo/mentingo/issues/1599))

### Chores:

- improve modern course layout performance with faster loading ([#1612](https://github.com/Selleo/mentingo/issues/1612))

- allow only latin charactest in course links ([#1618](https://github.com/Selleo/mentingo/issues/1618))

- update development path URLs across the platform ([#1616](https://github.com/Selleo/mentingo/issues/1616))

- include lesson files in global search results ([#1614](https://github.com/Selleo/mentingo/issues/1614))

- make import button disabled while processing ([#1608](https://github.com/Selleo/mentingo/issues/1608))

- allow formatting AI mentor task descriptions ([#1607](https://github.com/Selleo/mentingo/issues/1607))

- show image links as custom nodes while editing content ([#1606](https://github.com/Selleo/mentingo/issues/1606))

- hide AI mentor lesson actions in admin preview mode ([#1602](https://github.com/Selleo/mentingo/issues/1602))

- adjust live training notifications ([#1600](https://github.com/Selleo/mentingo/issues/1600))

- improve course sharing functionality ([#1593](https://github.com/Selleo/mentingo/issues/1593))

### Documentation:

- update changelog for version v4.11.0

- adjust README to consider most value for HR and L&D enterprise ([#1611](https://github.com/Selleo/mentingo/issues/1611))

<a name="v4.10.0"></a>

## [v4.10.0] - 03.06.2026

### Features:

- add a feature flag to control course discussions availability ([#1581](https://github.com/Selleo/mentingo/issues/1581))

- add live trainings with calendar scheduling ([#1542](https://github.com/Selleo/mentingo/issues/1542))

- add translation support for course categories ([#1539](https://github.com/Selleo/mentingo/issues/1539))

- add translation support for announcements ([#1545](https://github.com/Selleo/mentingo/issues/1545))

- add translation support for group names and characteristics ([#1543](https://github.com/Selleo/mentingo/issues/1543))

- allow courses to repeat in cycles for continuous learning programs ([#1537](https://github.com/Selleo/mentingo/issues/1537))

### Bug Fixes:

- improve course management in support mode and resolve magic link issues for sub-tenants ([#1585](https://github.com/Selleo/mentingo/issues/1585))

- enable proper SSO login in multi-tenant environments ([#1570](https://github.com/Selleo/mentingo/issues/1570))

- restore overdue course email notifications ([#1563](https://github.com/Selleo/mentingo/issues/1563))

- restore presentation previews for uploaded files ([#1552](https://github.com/Selleo/mentingo/issues/1552))

- display trailer videos correctly in the continue learning section ([#1557](https://github.com/Selleo/mentingo/issues/1557))

- make certificate modal close properly ([#1556](https://github.com/Selleo/mentingo/issues/1556))

- display lesson statuses correctly in learning mode ([#1553](https://github.com/Selleo/mentingo/issues/1553))

- restore course preview navigation and course card opening ([#1555](https://github.com/Selleo/mentingo/issues/1555))

- make course discussions visible to enrolled learners ([#1533](https://github.com/Selleo/mentingo/issues/1533))

- allow quizzes with student answers to be deleted safely ([#1523](https://github.com/Selleo/mentingo/issues/1523))

### Chores:

- refine live training email notifications and recipient management ([#1583](https://github.com/Selleo/mentingo/issues/1583))

- improve password reset and change experience ([#1571](https://github.com/Selleo/mentingo/issues/1571))

- refine voice mentor audio player behavior ([#1574](https://github.com/Selleo/mentingo/issues/1574))

- improve SCORM experience and support streamable uploads ([#1564](https://github.com/Selleo/mentingo/issues/1564))

- improve the voice mentor audio player experience ([#1561](https://github.com/Selleo/mentingo/issues/1561))

- adjust enrolled students filtering and course learning requirements ([#1558](https://github.com/Selleo/mentingo/issues/1558))

- improve the SCORM experience with usability and reliability enhancements ([#1551](https://github.com/Selleo/mentingo/issues/1551))

- rename learning paths to development paths across the platform ([#1546](https://github.com/Selleo/mentingo/issues/1546))

- improve the learning paths experience with usability enhancements ([#1531](https://github.com/Selleo/mentingo/issues/1531))

- remove autoplay functionality ([#1524](https://github.com/Selleo/mentingo/issues/1524))

### Documentation:

- update changelog for version v4.10.0

<a name="v4.9.0"></a>

## [v4.9.0] - 16.05.2026

### Features:

- allow creators add tables to rich text content ([#1508](https://github.com/Selleo/mentingo/issues/1508))

- add an asset library to organize and reuse course materials easily ([#1503](https://github.com/Selleo/mentingo/issues/1503))

- introduce course chat discussions for real-time learner interactions ([#1495](https://github.com/Selleo/mentingo/issues/1495))

- introduce learning paths to group related courses together ([#1491](https://github.com/Selleo/mentingo/issues/1491))

- enable SCORM export for sharing courses across learning platforms ([#1480](https://github.com/Selleo/mentingo/issues/1480))

- add activity logs view to help users track recent actions and updates ([#1460](https://github.com/Selleo/mentingo/issues/1460))

- add support for importing SCORM course packages into the platform ([#1476](https://github.com/Selleo/mentingo/issues/1476))

- add integration endpoint for retrieving student progress ([#1474](https://github.com/Selleo/mentingo/issues/1474))

- add new controls for managing voice mentor interactions ([#1437](https://github.com/Selleo/mentingo/issues/1437))

### Bug Fixes:

- improve multiple file uploads for smoother course creation ([#1499](https://github.com/Selleo/mentingo/issues/1499))

- one command application setup ([#1461](https://github.com/Selleo/mentingo/issues/1461))

- resolve issue preventing users from completing lessons with videos ([#1438](https://github.com/Selleo/mentingo/issues/1438))

### Chores:

- improve fill-in-the-blank exercises with support for repeated words ([#1506](https://github.com/Selleo/mentingo/issues/1506))

- improve file storage reliability with better error handling and timeouts ([#1516](https://github.com/Selleo/mentingo/issues/1516))

- add AGENTS.md to document AI agent guidelines ([#1490](https://github.com/Selleo/mentingo/issues/1490))

- make background event processing more reliable with Postgres listener ([#1482](https://github.com/Selleo/mentingo/issues/1482))

- add scroll to navigation on smaller devices ([#1443](https://github.com/Selleo/mentingo/issues/1443))

- improve testing workflows with flexible browser selection and add nightly Firefox test runs ([#1444](https://github.com/Selleo/mentingo/issues/1444))

- make MFA issuer use company name specified by provider ([#1442](https://github.com/Selleo/mentingo/issues/1442))

- enhance account recovery security by preventing email exposure ([#1441](https://github.com/Selleo/mentingo/issues/1441))

- clean up deployment workflows for unused environments ([#1440](https://github.com/Selleo/mentingo/issues/1440))

- bump AWS credentials action to v4 across deployment workflows ([#1439](https://github.com/Selleo/mentingo/issues/1439))

- update storage paths to make file management simpler and more organized ([#1428](https://github.com/Selleo/mentingo/issues/1428))

### Code Refactoring:

- improve test setup to run checks fully in parallel ([#1430](https://github.com/Selleo/mentingo/issues/1430))

### Documentation:

- update changelog for version v4.9.0

### Tests:

- extend coverage with settings ([#1472](https://github.com/Selleo/mentingo/issues/1472))

- extend statistics test coverage ([#1459](https://github.com/Selleo/mentingo/issues/1459))

- extend coverage with ai tests ([#1458](https://github.com/Selleo/mentingo/issues/1458))

- extend coverage with learning-based activities ([#1457](https://github.com/Selleo/mentingo/issues/1457))

- extend coverage with support mode functionality ([#1456](https://github.com/Selleo/mentingo/issues/1456))

- add environment variables test coverage to ensure stable configuration handling ([#1455](https://github.com/Selleo/mentingo/issues/1455))

- add Q&A test coverage to improve platform reliability ([#1454](https://github.com/Selleo/mentingo/issues/1454))

- add coverage for course enrollment flows ([#1451](https://github.com/Selleo/mentingo/issues/1451))

- add coverage for internationalization and improve test cases ([#1453](https://github.com/Selleo/mentingo/issues/1453))

- add coverage for announcements and multi-tenant access handling ([#1452](https://github.com/Selleo/mentingo/issues/1452))

- add coverage for curriculum activities ([#1450](https://github.com/Selleo/mentingo/issues/1450))

- add coverage for news and articles flows ([#1449](https://github.com/Selleo/mentingo/issues/1449))

- add coverage for tenant and course workflows ([#1448](https://github.com/Selleo/mentingo/issues/1448))

- implement end-to-end flows for authentication processes and navigation ([#1445](https://github.com/Selleo/mentingo/issues/1445))

- add test coverage for users, groups, and categories to improve platform reliability ([#1435](https://github.com/Selleo/mentingo/issues/1435))

<a name="v4.8.0"></a>

## [v4.8.0] - 09.04.2026

### Features:

- add files with relevant context to ai mentor lessons from course generation ([#1394](https://github.com/Selleo/mentingo/issues/1394))

- add video upload queueing to make uploads smoother and more reliable ([#1404](https://github.com/Selleo/mentingo/issues/1404))

- add flexible roles and permission rules for more precise access control ([#1360](https://github.com/Selleo/mentingo/issues/1360))

### Bug Fixes:

- display the correct avatar in AI mentor lesson previews ([#1422](https://github.com/Selleo/mentingo/issues/1422))

- ensure the pricing tab is visible when available ([#1421](https://github.com/Selleo/mentingo/issues/1421))

- make the emoji picker work properly in AI mentor chat ([#1419](https://github.com/Selleo/mentingo/issues/1419))

- progress not being counted correctly after multiple quiz attempts ([#1417](https://github.com/Selleo/mentingo/issues/1417))

- make Q&A properly visible to users who aren’t logged in ([#1412](https://github.com/Selleo/mentingo/issues/1412))

- make course configuration toggles update correctly when changed ([#1413](https://github.com/Selleo/mentingo/issues/1413))

- prevent crashes when non-authors open draft courses ([#1399](https://github.com/Selleo/mentingo/issues/1399))

- correct the student progress preview shown to admins in the statistics view ([#1409](https://github.com/Selleo/mentingo/issues/1409))

- prevent layout overflow on the course settings page ([#1414](https://github.com/Selleo/mentingo/issues/1414))

### Chores:

- adjust fill in the blanks translations ([#1426](https://github.com/Selleo/mentingo/issues/1426))

- improve video uploads with fully parallel processing for faster performance ([#1425](https://github.com/Selleo/mentingo/issues/1425))

- improve platform security with automated vulnerability scanning ([#1391](https://github.com/Selleo/mentingo/issues/1391))

- make voice conversations with AI mentor feel faster and more responsive ([#1418](https://github.com/Selleo/mentingo/issues/1418))

- improve fill-in-the-blanks answer validation for more accurate results ([#1407](https://github.com/Selleo/mentingo/issues/1407))

- hide the pricing tab when payments aren’t set up ([#1396](https://github.com/Selleo/mentingo/issues/1396))

- show a dedicated AI mentor loading state when moving between lessons ([#1400](https://github.com/Selleo/mentingo/issues/1400))

- automatically play welcome message on voice ai mentor conversation start ([#1408](https://github.com/Selleo/mentingo/issues/1408))

- improve voice mentor quality ([#1405](https://github.com/Selleo/mentingo/issues/1405))

### Documentation:

- update changelog for version v4.8.0

<a name="v4.7.0"></a>

## [v4.7.0] - 27.03.2026

### Features:

- make voice mentors sound more natural with emotion-aware speech ([#1392](https://github.com/Selleo/mentingo/issues/1392))

- add support for German, Lithuanian, and Czech languages ([#1393](https://github.com/Selleo/mentingo/issues/1393))

- enable real-time interaction with voice AI mentor ([#1372](https://github.com/Selleo/mentingo/issues/1372))

- add API rate limiting to keep the app stable during heavy usage ([#1380](https://github.com/Selleo/mentingo/issues/1380))

- automatically log users in after sign-up ([#1374](https://github.com/Selleo/mentingo/issues/1374))

### Bug Fixes:

- make certificate backgrounds load more consistently ([#1371](https://github.com/Selleo/mentingo/issues/1371))

### Chores:

- extend activity logs to include failed login attempts ([#1388](https://github.com/Selleo/mentingo/issues/1388))

- update email footers to show the correct company name ([#1387](https://github.com/Selleo/mentingo/issues/1387))

- load error tracking only when enabled via environment settings ([#1384](https://github.com/Selleo/mentingo/issues/1384))

- improve security for password resets and magic sign-in links ([#1385](https://github.com/Selleo/mentingo/issues/1385))

- improve create and reset password tokens security ([#1378](https://github.com/Selleo/mentingo/issues/1378))

### Documentation:

- update changelog for version v4.7.0

<a name="v4.6.1"></a>

## [v4.6.1] - 23.03.2026

### Features:

- add fullscreen mode to PDF previews for easier reading ([#1375](https://github.com/Selleo/mentingo/issues/1375))

### Bug Fixes:

- improved access permissions, signup page background, post-login redirects and certificate download ([#1366](https://github.com/Selleo/mentingo/issues/1366))

- certificate download functionality has correct background ([#1364](https://github.com/Selleo/mentingo/issues/1364))

### Documentation:

- update changelog for version v4.6.1

<a name="v4.6.0"></a>

## [v4.6.0] - 17.03.2026

### Features:

- add option to preview pdf files in lesson content ([#1363](https://github.com/Selleo/mentingo/issues/1363))

- implemented embedding resources to ai course generation ([#1344](https://github.com/Selleo/mentingo/issues/1344))

- implement customizable registration form builder for admins ([#1356](https://github.com/Selleo/mentingo/issues/1356))

- enable admins and content creators to complete courses ([#1340](https://github.com/Selleo/mentingo/issues/1340))

### Bug Fixes:

- video player not working on Firefox ([#1355](https://github.com/Selleo/mentingo/issues/1355))

### Documentation:

- update changelog for version v4.6.0

<a name="v4.5.1"></a>

## [v4.5.1] - 10.03.2026

### Chores:

- improve loading speed by caching platform logos, certificate backgrounds, and login screen images ([#1345](https://github.com/Selleo/mentingo/issues/1345))

- update workflow with new environment variables ([#1339](https://github.com/Selleo/mentingo/issues/1339))

### Documentation:

- update changelog for version v4.5.1

<a name="v4.5.0"></a>

## [v4.5.0] - 03.03.2026

### Features:

- enable adding a signature image to certificates and exporting to LinkedIn ([#1334](https://github.com/Selleo/mentingo/issues/1334))

- implement speech to text ([#1333](https://github.com/Selleo/mentingo/issues/1333))

- introduce support mode to help super admins manage tenants more effectively ([#1325](https://github.com/Selleo/mentingo/issues/1325))

- introduce AI-powered course generation ([#1319](https://github.com/Selleo/mentingo/issues/1319))

- enable exporting and synchronizing courses across tenants ([#1320](https://github.com/Selleo/mentingo/issues/1320))

### Bug Fixes:

- improve Luma and Langfuse setup reliability ([#1337](https://github.com/Selleo/mentingo/issues/1337))

- ensure lesson and course progress update correctly after lesson deletion ([#1328](https://github.com/Selleo/mentingo/issues/1328))

### Chores:

- speed up certificate generation and improve download experience ([#1323](https://github.com/Selleo/mentingo/issues/1323))

- improve image upload across the app ([#1321](https://github.com/Selleo/mentingo/issues/1321))

### Documentation:

- update changelog for version v4.5.0

<a name="v4.4.0"></a>

## [v4.4.0] - 23.02.2026

### Features:

- enable external integrations through API ([#1302](https://github.com/Selleo/mentingo/issues/1302))

- introduce super-admins role with ability to manage tenants ([#1276](https://github.com/Selleo/mentingo/issues/1276))

- improve password change security with confirm password field ([#1291](https://github.com/Selleo/mentingo/issues/1291))

### Bug Fixes:

- visual artifacts in video player ([#1318](https://github.com/Selleo/mentingo/issues/1318))

- ensure staging environment works correctly ([#1308](https://github.com/Selleo/mentingo/issues/1308))

- restore correct AI mentor behavior ([#1306](https://github.com/Selleo/mentingo/issues/1306))

- ensure PR preview environments set up storage correctly ([#1299](https://github.com/Selleo/mentingo/issues/1299))

- eliminate flickering in fill-in-the-blanks questions ([#1290](https://github.com/Selleo/mentingo/issues/1290))

- ensure video upload processes smoothly regardless of environment ([#1298](https://github.com/Selleo/mentingo/issues/1298))

### Chores:

- enhance animations and interactions in the modern courses layout ([#1312](https://github.com/Selleo/mentingo/issues/1312))

- enhance API documentation clarity and access control ([#1315](https://github.com/Selleo/mentingo/issues/1315))

- improve modern course list animations and expand behavior ([#1305](https://github.com/Selleo/mentingo/issues/1305))

- reorganize image fields in settings ([#1304](https://github.com/Selleo/mentingo/issues/1304))

- improve thumbnail performance and quality ([#1301](https://github.com/Selleo/mentingo/issues/1301))

- improve registration page responsiveness and editor usability ([#1296](https://github.com/Selleo/mentingo/issues/1296))

### Documentation:

- update changelog for version v4.4.0

<a name="v4.3.0"></a>

## [v4.3.0] - 13.02.2026

### Features:

- introduce a new video player with autoplay support ([#1288](https://github.com/Selleo/mentingo/issues/1288))

- highlight due dates and free lessons with course badges ([#1289](https://github.com/Selleo/mentingo/issues/1289))

### Bug Fixes:

- possibility to add course when there is none, show student courses in edge case ([#1287](https://github.com/Selleo/mentingo/issues/1287))

- flaky tests for reliable development ([#1265](https://github.com/Selleo/mentingo/issues/1265))

- ensure provider sign-in works correctly in multi-tenant setups ([#1263](https://github.com/Selleo/mentingo/issues/1263))

### Chores:

- improve accuracy of lesson duration tracking ([#1297](https://github.com/Selleo/mentingo/issues/1297))

- improve modern courses view ([#1267](https://github.com/Selleo/mentingo/issues/1267))

- improve account security and course data accuracy ([#1293](https://github.com/Selleo/mentingo/issues/1293))

- improve in-progress indicators for chapters and lessons ([#1286](https://github.com/Selleo/mentingo/issues/1286))

- enhance admin experience in user management ([#1285](https://github.com/Selleo/mentingo/issues/1285))

### Documentation:

- update changelog for version v4.3.0

### Tests:

- cover login, certificate upload, and user archiving flows with tests ([#1225](https://github.com/Selleo/mentingo/issues/1225))

<a name="v4.2.0"></a>

## [v4.2.0] - 03.02.2026

### Features:

- allow passwordless login with magic links ([#1252](https://github.com/Selleo/mentingo/issues/1252))

- allow adding task descriptions to AI Mentor lessons ([#1248](https://github.com/Selleo/mentingo/issues/1248))

- update course list with a modern layout ([#1251](https://github.com/Selleo/mentingo/issues/1251))

### Bug Fixes:

- ensure quiz resets correctly after submission ([#1259](https://github.com/Selleo/mentingo/issues/1259))

- allow saving lesson without selecting a chapter ([#1245](https://github.com/Selleo/mentingo/issues/1245))

### Chores:

- improve AI mentor task description ([#1256](https://github.com/Selleo/mentingo/issues/1256))

- restore staging seed script ([#1253](https://github.com/Selleo/mentingo/issues/1253))

- prepare database for multi-tenant support ([#1229](https://github.com/Selleo/mentingo/issues/1229))

- improve admin course preview navigation ([#1243](https://github.com/Selleo/mentingo/issues/1243))

- optimize caching to ensure reliable updates ([#1242](https://github.com/Selleo/mentingo/issues/1242))

- keep lesson editor visible while editing a course ([#1240](https://github.com/Selleo/mentingo/issues/1240))

### Documentation:

- update changelog for version v4.2.0

### Tests:

- cover course preview with E2E tests ([#1217](https://github.com/Selleo/mentingo/issues/1217))

<a name="v4.1.0"></a>

## [v4.1.0] - 23.01.2026

### Features:

- enable reliable uploads for news and knowledge base multimedia ([#1231](https://github.com/Selleo/mentingo/issues/1231))

- allow collapsing the sidebar ([#1232](https://github.com/Selleo/mentingo/issues/1232))

- use SEO-friendly URLs for courses ([#1184](https://github.com/Selleo/mentingo/issues/1184))

- allow adding multimedia before lesson creation ([#1218](https://github.com/Selleo/mentingo/issues/1218))

- allow adding files like privacy policy to login page ([#1180](https://github.com/Selleo/mentingo/issues/1180))

- enhance global search capabilities ([#1124](https://github.com/Selleo/mentingo/issues/1124))

- allow admins to transfer course ownership ([#1198](https://github.com/Selleo/mentingo/issues/1198))

### Bug Fixes:

- cleanup of PR preview environments ([#1226](https://github.com/Selleo/mentingo/issues/1226))

- correct sorting in enrolled students list ([#1220](https://github.com/Selleo/mentingo/issues/1220))

- prevent unrestricted file upload ([#1212](https://github.com/Selleo/mentingo/issues/1212))

### Chores:

- ensure PR preview environments are cleaned up correctly ([#1224](https://github.com/Selleo/mentingo/issues/1224))

- remove vendor lock-in for video storage ([#1210](https://github.com/Selleo/mentingo/issues/1210))

- remove Creative Commons licenses from approved options ([#1196](https://github.com/Selleo/mentingo/issues/1196))

- improve AI mentor loader with clear progress messages ([#1185](https://github.com/Selleo/mentingo/issues/1185))

- update seed data to support the new lesson content type ([#1195](https://github.com/Selleo/mentingo/issues/1195))

- add performance tests to ensure the app scales reliably to enterprise level ([#1186](https://github.com/Selleo/mentingo/issues/1186))

### Code Refactoring:

- simplify resource uploads configuration ([#1221](https://github.com/Selleo/mentingo/issues/1221))

### Documentation:

- update changelog for version v4.1.0

### Tests:

- cover unassigning students from groups ([#1223](https://github.com/Selleo/mentingo/issues/1223))

- add E2E coverage for announcements, drag-and-drop, and global search ([#1205](https://github.com/Selleo/mentingo/issues/1205))

- cover course creation and completion with statistics checks ([#1213](https://github.com/Selleo/mentingo/issues/1213))

- update E2E tests with correct seed data ([#1207](https://github.com/Selleo/mentingo/issues/1207))

- cover critical scenarios with E2E tests ([#1122](https://github.com/Selleo/mentingo/issues/1122))

<a name="v4.0.0"></a>

## [v4.0.0] - 13.01.2026

### Features:

- allow creating lessons that combine video, presentations, files, and text ([#1158](https://github.com/Selleo/mentingo/issues/1158))

- allow admins to update user roles in bulk ([#1182](https://github.com/Selleo/mentingo/issues/1182))

- include generator metadata for better platform identification ([#1174](https://github.com/Selleo/mentingo/issues/1174))

- introduce active user count analytics ([#1140](https://github.com/Selleo/mentingo/issues/1140))

- make course statistics easier to analyze with filters ([#1133](https://github.com/Selleo/mentingo/issues/1133))

- add insight into students’ last completed lesson in course statistics ([#1165](https://github.com/Selleo/mentingo/issues/1165))

### Bug Fixes:

- ensure deployed applications function correctly ([#1179](https://github.com/Selleo/mentingo/issues/1179))

- show correct and incorrect true/false answers based on student responses ([#1173](https://github.com/Selleo/mentingo/issues/1173))

- improve mandatory course enrollment and group re-enrollment behavior ([#1171](https://github.com/Selleo/mentingo/issues/1171))

### Chores:

- enable branch preview environments for easier testing ([#1150](https://github.com/Selleo/mentingo/issues/1150))

- improve email layout with adjusted spacing ([#1175](https://github.com/Selleo/mentingo/issues/1175))

- improve navigation and progress overview for students ([#1168](https://github.com/Selleo/mentingo/issues/1168))

### Code Refactoring:

- make group enrollment easier to manage ([#1177](https://github.com/Selleo/mentingo/issues/1177))

### Documentation:

- update changelog for version v4.0.0

<a name="v3.26.0"></a>

## [v3.26.0] - 07.01.2026

### Bug Fixes:

- ensure release process runs correctly ([#1170](https://github.com/Selleo/mentingo/issues/1170))

### Chores:

- refine report generation based on feedback ([#1167](https://github.com/Selleo/mentingo/issues/1167))

### Documentation:

- update changelog for version v3.26.0

<a name="v3.25.0"></a>

## [v3.25.0] - 02.01.2026

### Features:

- make video uploads more reliable with resume support and processing feedback ([#1157](https://github.com/Selleo/mentingo/issues/1157))

- improve the appearance of email notifications ([#1154](https://github.com/Selleo/mentingo/issues/1154))

- allow admins to define a minimum age for registration ([#1145](https://github.com/Selleo/mentingo/issues/1145))

- allow generating and exporting reports to Excel ([#1142](https://github.com/Selleo/mentingo/issues/1142))

- allow toggling quiz feedback visibility ([#1134](https://github.com/Selleo/mentingo/issues/1134))

- enable automatic translations powered by AI ([#1089](https://github.com/Selleo/mentingo/issues/1089))

- improve video upload experience ([#1090](https://github.com/Selleo/mentingo/issues/1090))

- allow admins to manage news and articles visibility in settings ([#1123](https://github.com/Selleo/mentingo/issues/1123))

- improve news navigation and summary readability ([#1120](https://github.com/Selleo/mentingo/issues/1120))

- allow admins to mark courses as mandatory for groups ([#994](https://github.com/Selleo/mentingo/issues/994))

- add bulk seed for k6 performance tests ([#1114](https://github.com/Selleo/mentingo/issues/1114))

- add articles feature to the platform ([#1111](https://github.com/Selleo/mentingo/issues/1111))

### Bug Fixes:

- allow changing course status regardless of UI language ([#1147](https://github.com/Selleo/mentingo/issues/1147))

- ensure lessons and courses update correctly after changes ([#1137](https://github.com/Selleo/mentingo/issues/1137))

- improve account security by consistently enforcing MFA ([#1135](https://github.com/Selleo/mentingo/issues/1135))

### Chores:

- improve article change tracking and test coverage ([#1136](https://github.com/Selleo/mentingo/issues/1136))

- show default course currency based on Stripe configuration ([#1141](https://github.com/Selleo/mentingo/issues/1141))

- remove unused SCORM button ([#1131](https://github.com/Selleo/mentingo/issues/1131))

### Code Refactoring:

- simplify API tests setup for easier maintenance ([#1102](https://github.com/Selleo/mentingo/issues/1102))

### Documentation:

- update changelog for version v3.25.0

<a name="v3.24.0"></a>

## [v3.24.0] - 18.12.2025

### Features:

- introduce news functionality ([#1105](https://github.com/Selleo/mentingo/issues/1105))

- add autoplay to streamline lesson progression ([#1024](https://github.com/Selleo/mentingo/issues/1024))

- provide learning time insights for admins ([#1055](https://github.com/Selleo/mentingo/issues/1055))

- add Q&A section with most frequently asked questions and answers ([#1082](https://github.com/Selleo/mentingo/issues/1082))

- enhance enrolled students table with improved sorting and pagination ([#1074](https://github.com/Selleo/mentingo/issues/1074))

### Bug Fixes:

- correct translations and group enrollment for users in multiple groups ([#1084](https://github.com/Selleo/mentingo/issues/1084))

- improve AI mentor lesson evaluation ([#1070](https://github.com/Selleo/mentingo/issues/1070))

### Chores:

- add license check action

### Code Refactoring:

- replaced exceljs lib

### Documentation:

- update changelog for version v3.24.0

<a name="v3.23.0"></a>

## [v3.23.0] - 11.12.2025

### Features:

- enable multi-language user interface support for courses ([#1062](https://github.com/Selleo/mentingo/issues/1062))

- allow admins to unenroll groups from courses ([#1065](https://github.com/Selleo/mentingo/issues/1065))

- add log tracking to improve visibility into user actions ([#1038](https://github.com/Selleo/mentingo/issues/1038))

- prepare environment for multi-language course ([#969](https://github.com/Selleo/mentingo/issues/969))

- allow customizing the AI mentor’s appearance ([#1003](https://github.com/Selleo/mentingo/issues/1003))

- allow admin to unenroll users from courses ([#1017](https://github.com/Selleo/mentingo/issues/1017))

- allow assigning users to multiple groups ([#991](https://github.com/Selleo/mentingo/issues/991))

- allow admin to enforce sequential lesson progression for students ([#981](https://github.com/Selleo/mentingo/issues/981))

### Bug Fixes:

- handle unenrollment properly for students assigned to multiple groups ([#1069](https://github.com/Selleo/mentingo/issues/1069))

- ensure quiz completion is tracked correctly ([#1068](https://github.com/Selleo/mentingo/issues/1068))

- ensure AI mentor messages update correctly ([#1046](https://github.com/Selleo/mentingo/issues/1046))

- not working enforcing lesson sequence when creating a new course ([#1061](https://github.com/Selleo/mentingo/issues/1061))

- improve student dashboard layout on mobile ([#1042](https://github.com/Selleo/mentingo/issues/1042))

- auto-generate certificates when course certificate settings change ([#1053](https://github.com/Selleo/mentingo/issues/1053))

- improve button behavior in the mobile menu ([#1039](https://github.com/Selleo/mentingo/issues/1039))

- close the global search modal after selecting an item ([#1040](https://github.com/Selleo/mentingo/issues/1040))

- reduce excessive gaps between elements in texts ([#1047](https://github.com/Selleo/mentingo/issues/1047))

- improve horizontal spacing in course description ([#1048](https://github.com/Selleo/mentingo/issues/1048))

- certificate generation no longer ignores settings ([#1033](https://github.com/Selleo/mentingo/issues/1033))

- correctly display users with no groups in statistics ([#1029](https://github.com/Selleo/mentingo/issues/1029))

- ensure image uploads in text lessons handle links correctly ([#1022](https://github.com/Selleo/mentingo/issues/1022))

- make drag-and-drop in quizzes work properly on mobile ([#1015](https://github.com/Selleo/mentingo/issues/1015))

### Chores:

- clean up dependencies by removing intro.js ([#1063](https://github.com/Selleo/mentingo/issues/1063))

### Documentation:

- update changelog for version v3.23.0

<a name="v3.22.0"></a>

## [v3.22.0] - 01.12.2025

### Features:

- allow admin to enroll a whole group to a course ([#841](https://github.com/Selleo/mentingo/issues/841))

- add email icons to improve notification appearance ([#992](https://github.com/Selleo/mentingo/issues/992))

- allow to add images to text lessons ([#926](https://github.com/Selleo/mentingo/issues/926))

- make email configuration easier and more reliable with updated email provider settings ([#983](https://github.com/Selleo/mentingo/issues/983))

- allow admin to set default interface language when creating users ([#972](https://github.com/Selleo/mentingo/issues/972))

- add Polish language support for email subjects and content ([#979](https://github.com/Selleo/mentingo/issues/979))

- show admins a warning when configuration is incomplete ([#919](https://github.com/Selleo/mentingo/issues/919))

- adjust users view to bigger volume of users ([#967](https://github.com/Selleo/mentingo/issues/967))

- allow admin to preview student conversations with AI mentor ([#851](https://github.com/Selleo/mentingo/issues/851))

- enhance email notifications for clarity and visual appeal ([#930](https://github.com/Selleo/mentingo/issues/930))

### Bug Fixes:

- step counter in setup script ([#1014](https://github.com/Selleo/mentingo/issues/1014))

- ensure messages thread update correctly after new messages in ai mentor preview ([#1013](https://github.com/Selleo/mentingo/issues/1013))

- ensure content creators can edit only their own courses ([#1008](https://github.com/Selleo/mentingo/issues/1008))

- improve message scrolling behavior in AI mentor lesson ([#1011](https://github.com/Selleo/mentingo/issues/1011))

- ensure cropped svg avatars display correctly ([#1009](https://github.com/Selleo/mentingo/issues/1009))

- improve display of true/false questions on mobile ([#1007](https://github.com/Selleo/mentingo/issues/1007))

- add option to drop files ([#896](https://github.com/Selleo/mentingo/issues/896))

- added error message for lesson title length limit ([#940](https://github.com/Selleo/mentingo/issues/940))

- sort lessons order in stats ([#914](https://github.com/Selleo/mentingo/issues/914))

- ensure SVG email icons load correctly ([#993](https://github.com/Selleo/mentingo/issues/993))

- stabilize end-to-end tests for more reliable checks ([#948](https://github.com/Selleo/mentingo/issues/948))

- prevent AI mentor lesson view from resizing content incorrectly ([#990](https://github.com/Selleo/mentingo/issues/990))

- long course title weirdly stretching UI ([#976](https://github.com/Selleo/mentingo/issues/976))

- improve alignment of the edit course button for clearer layout in student's view ([#982](https://github.com/Selleo/mentingo/issues/982))

- prevent long lesson titles from stretching the interface ([#942](https://github.com/Selleo/mentingo/issues/942))

- ensure consistent and reliable releases ([#966](https://github.com/Selleo/mentingo/issues/966))

- improve placement of the edit course button for admins ([#975](https://github.com/Selleo/mentingo/issues/975))

- keep the lesson editor visible while scrolling the chapters list ([#974](https://github.com/Selleo/mentingo/issues/974))

- annoying logo display while developing on local environment ([#925](https://github.com/Selleo/mentingo/issues/925))

- AI mentor not responding ([#970](https://github.com/Selleo/mentingo/issues/970))

### Chores:

- simplify project delivery by removing redundant files ([#1001](https://github.com/Selleo/mentingo/issues/1001))

### Code Refactoring:

- improve student deletion system ([#828](https://github.com/Selleo/mentingo/issues/828))

- certificates components ([#950](https://github.com/Selleo/mentingo/issues/950))

### Documentation:

- update changelog for version v3.22.0

- update documentation to clarify contributing to project ([#937](https://github.com/Selleo/mentingo/issues/937))

<a name="v3.21.0"></a>

## [v3.21.0] - 19.11.2025

### Features:

- add prompt management to tailor AI mentor's conversations to various needs ([#897](https://github.com/Selleo/mentingo/issues/897))

- improve selecting range of records in a table by holding shift button ([#913](https://github.com/Selleo/mentingo/issues/913))

- added emoji picker in ai mentor ([#912](https://github.com/Selleo/mentingo/issues/912))

- added evaluators and scores to langfuse ([#866](https://github.com/Selleo/mentingo/issues/866))

- enhance range of email notification triggers ([#822](https://github.com/Selleo/mentingo/issues/822))

- create script for easier local setup ([#917](https://github.com/Selleo/mentingo/issues/917))

### Bug Fixes:

- Tabs hidden from unregistered user ([#927](https://github.com/Selleo/mentingo/issues/927))

- added missing compose file ([#959](https://github.com/Selleo/mentingo/issues/959))

- broken sending message to AI mentor with return key ([#945](https://github.com/Selleo/mentingo/issues/945))

- simplify navigation by removing back button ([#946](https://github.com/Selleo/mentingo/issues/946))

- release command to work as it should ([#947](https://github.com/Selleo/mentingo/issues/947))

- improve platform quality by fixing E2E test configuration ([#949](https://github.com/Selleo/mentingo/issues/949))

- users unable to skip onboarding ([#885](https://github.com/Selleo/mentingo/issues/885))

- sorting in course statistics shows incorrect results ([#881](https://github.com/Selleo/mentingo/issues/881))

- incorrect display of course description in continue learning section ([#892](https://github.com/Selleo/mentingo/issues/892))

### Chores:

- added datasets for ai mentor ([#905](https://github.com/Selleo/mentingo/issues/905))

- adjust deployment process to include staging step

### Code Refactoring:

- make Stripe an optional service ([#872](https://github.com/Selleo/mentingo/issues/872))

### Documentation:

- update changelog for version v3.21.0

<a name="v3.20.0"></a>

## [v3.20.0] - 12.11.2025

### Features:

- Made ai mentor user message have profile picture ([#904](https://github.com/Selleo/mentingo/issues/904))

- simplify navigating in course list for admin ([#850](https://github.com/Selleo/mentingo/issues/850))

- quiz results preview mode for admin ([#846](https://github.com/Selleo/mentingo/issues/846))

### Bug Fixes:

- newly created admin doesnt get notification about his own registration ([#906](https://github.com/Selleo/mentingo/issues/906))

- fixed translations ([#903](https://github.com/Selleo/mentingo/issues/903))

- users not being able to change settings, because of validation errors ([#902](https://github.com/Selleo/mentingo/issues/902))

- payment modal not opening on enroll click ([#894](https://github.com/Selleo/mentingo/issues/894))

- added translations to freemium lessons ([#889](https://github.com/Selleo/mentingo/issues/889))

- fixed openai provider retrieval in file attach ([#887](https://github.com/Selleo/mentingo/issues/887))

- move profile page route ([#863](https://github.com/Selleo/mentingo/issues/863))

### Chores:

- update pull request template for clarity ([#893](https://github.com/Selleo/mentingo/issues/893))

- simplify local setup by introducing MinIO service ([#879](https://github.com/Selleo/mentingo/issues/879))

- update workflow files for deployment consistency after sentry changes ([#868](https://github.com/Selleo/mentingo/issues/868))

### Code Refactoring:

- made ai mentor input resize based on content ([#895](https://github.com/Selleo/mentingo/issues/895))

- removed certificate options and made preview on click ([#890](https://github.com/Selleo/mentingo/issues/890))

### Documentation:

- update changelog for version v3.20.0

<a name="v3.19.1"></a>

## [v3.19.1] - 06.11.2025

### Features:

- course statistics about AI mentor lessons for admin ([#844](https://github.com/Selleo/mentingo/issues/844))

- add students quiz results table in admin course view ([#843](https://github.com/Selleo/mentingo/issues/843))

### Bug Fixes:

- bold styling mismatch in lesson editor and lesson view ([#860](https://github.com/Selleo/mentingo/issues/860))

### Chores:

- increase character limits for course titles and descriptions ([#853](https://github.com/Selleo/mentingo/issues/853))

### Documentation:

- update changelog for version v3.19.1

<a name="v3.19.0"></a>

## [v3.19.0] - 01.11.2025

### Features:

- add inline category creation form and update category selection in course settings and add course view ([#855](https://github.com/Selleo/mentingo/issues/855))

- added language toggle to certificates ([#849](https://github.com/Selleo/mentingo/issues/849))

- course statistics about students progress for admin ([#834](https://github.com/Selleo/mentingo/issues/834))

- set default interface language according to browser settings ([#814](https://github.com/Selleo/mentingo/issues/814))

### Bug Fixes:

- Empty sections in content creator profile are hidden ([#873](https://github.com/Selleo/mentingo/issues/873))

- separated langfuse compose to separate file ([#864](https://github.com/Selleo/mentingo/issues/864))

- invalidation on logout ([#857](https://github.com/Selleo/mentingo/issues/857))

- failing tests after user onboarding feature ([#856](https://github.com/Selleo/mentingo/issues/856))

- fixed flickering logo ([#847](https://github.com/Selleo/mentingo/issues/847))

- fixed lesson status on completion ([#845](https://github.com/Selleo/mentingo/issues/845))

- allow admin to see all statistics regardless of the course creator ([#796](https://github.com/Selleo/mentingo/issues/796))

- getting back from course preview to course edit via back button ([#781](https://github.com/Selleo/mentingo/issues/781))

- archiving users should block their access to the platform ([#741](https://github.com/Selleo/mentingo/issues/741))

- use companyShortName instead of companyName in global search ([#842](https://github.com/Selleo/mentingo/issues/842))

### Chores:

- translate statuses to polish on courses page ([#861](https://github.com/Selleo/mentingo/issues/861))

### Documentation:

- update changelog for version v3.19.0

- update api .env.example ([#848](https://github.com/Selleo/mentingo/issues/848))

<a name="v3.18.0"></a>

## [v3.18.0] - 01.11.2025

### Features:

- implemented various types of AI mentor conversation ([#801](https://github.com/Selleo/mentingo/issues/801))

### Bug Fixes:

- Empty sections in content creator profile are hidden

### Documentation:

- update changelog for version v3.18.0

### Tests:

- sentry config ([#862](https://github.com/Selleo/mentingo/issues/862))

<a name="v3.17.0"></a>

## [v3.17.0] - 27.10.2025

### Features:

- implement student onboarding guides ([#820](https://github.com/Selleo/mentingo/issues/820))

- add course statistics overview for admin ([#813](https://github.com/Selleo/mentingo/issues/813))

### Bug Fixes:

- allow author to preview private/draft courses ([#818](https://github.com/Selleo/mentingo/issues/818))

### Documentation:

- update changelog for version v3.17.0

<a name="v3.16.0"></a>

## [v3.16.0] - 26.10.2025

### Features:

- Added markdown to ai mentor ([#803](https://github.com/Selleo/mentingo/issues/803))

- add tabs in course view and certificate modal instead of displayed certificate ([#812](https://github.com/Selleo/mentingo/issues/812))

- Implemented system for ai mentor evaluation ([#788](https://github.com/Selleo/mentingo/issues/788))

- update logo in unregistered view ([#810](https://github.com/Selleo/mentingo/issues/810))

### Bug Fixes:

- users import failing when empty record provided ([#808](https://github.com/Selleo/mentingo/issues/808))

### Chores:

- separated langfuse docker instance ([#829](https://github.com/Selleo/mentingo/issues/829))

### Documentation:

- update changelog for version v3.16.0

- update deployment docs ([#823](https://github.com/Selleo/mentingo/issues/823))

<a name="v3.15.0"></a>

## [v3.15.0] - 19.10.2025

### Features:

- adjust fonts to figma designs ([#806](https://github.com/Selleo/mentingo/issues/806))

- add bulk archive users option ([#774](https://github.com/Selleo/mentingo/issues/774))

### Bug Fixes:

- adjust sidebar navigation breakpoints ([#782](https://github.com/Selleo/mentingo/issues/782))

### Documentation:

- update changelog for version v3.15.0

### Tests:

- add e2e tests for groups ([#791](https://github.com/Selleo/mentingo/issues/791))

- add e2e tests for certificates ([#786](https://github.com/Selleo/mentingo/issues/786))

<a name="v3.14.1"></a>

## [v3.14.1] - 16.10.2025

### Features:

- redirect user to desired path after login ([#785](https://github.com/Selleo/mentingo/issues/785))

- customize font contrast color ([#777](https://github.com/Selleo/mentingo/issues/777))

- display text when there are no new announcements ([#779](https://github.com/Selleo/mentingo/issues/779))

### Bug Fixes:

- users import failing when email is provided as a link ([#802](https://github.com/Selleo/mentingo/issues/802))

- generate missing migration for contrast color using drizzle ([#795](https://github.com/Selleo/mentingo/issues/795))

- install multer module so apps can be properly served ([#794](https://github.com/Selleo/mentingo/issues/794))

- fix flickering logo ([#778](https://github.com/Selleo/mentingo/issues/778))

### Chores:

- removed posthog keys from env manager ([#798](https://github.com/Selleo/mentingo/issues/798))

- update create user tokens to expire after a year ([#789](https://github.com/Selleo/mentingo/issues/789))

- extend iframe load time to 30 secs ([#792](https://github.com/Selleo/mentingo/issues/792))

### Code Refactoring:

- refactor profile avatars ([#750](https://github.com/Selleo/mentingo/issues/750))

### Documentation:

- update changelog for version v3.14.1

- update changelog for version v3.13.0

<a name="v3.14.0"></a>

## [v3.14.0] - 15.10.2025

### Features:

- add ability to crop your avatar

### Bug Fixes:

- fix vite config

- fix web e2e tests

- fix not being able to crop uploaded avatar if you dont already have one

- make avatar preview square

### Chores:

- remove leftover console logs

### Code Refactoring:

- refactor file validation in api and image crop resizing in app

### Documentation:

- update changelog for version v3.14.0

<a name="v3.13.0"></a>

## [v3.13.0] - 14.10.2025

### Chores:

- update create user tokens to expire after a year ([#789](https://github.com/Selleo/mentingo/issues/789))

- extend iframe load time to 30 secs ([#792](https://github.com/Selleo/mentingo/issues/792))

### Documentation:

- update changelog for version v3.13.0

<a name="v3.12.0"></a>

## [v3.12.0] - 13.10.2025

### Documentation:

- update changelog for version v3.12.0

### Styles:

- adjust sidebar design ([#766](https://github.com/Selleo/mentingo/issues/766))

<a name="v3.11.0"></a>

## [v3.11.0] - 13.10.2025

### Features:

- collect number of page views using posthog ([#752](https://github.com/Selleo/mentingo/issues/752))

### Bug Fixes:

- adjust font color ([#753](https://github.com/Selleo/mentingo/issues/753))

- implemented callback url config and replaced usages ([#768](https://github.com/Selleo/mentingo/issues/768))

- fixed tests, types and translation ([#770](https://github.com/Selleo/mentingo/issues/770))

### Documentation:

- update changelog for version v3.11.0

<a name="v3.10.0"></a>

## [v3.10.0] - 13.10.2025

### Features:

- login background upload ([#747](https://github.com/Selleo/mentingo/issues/747))

- add filtering students by group in enrolled tab ([#742](https://github.com/Selleo/mentingo/issues/742))

### Bug Fixes:

- fix input losing focus while typing ([#749](https://github.com/Selleo/mentingo/issues/749))

- set default filter in course list ([#740](https://github.com/Selleo/mentingo/issues/740))

### Chores:

- added frontend and backend tests for env manager ([#759](https://github.com/Selleo/mentingo/issues/759))

- implemented e2e tests for env manager ([#760](https://github.com/Selleo/mentingo/issues/760))

- adjust gap fills and fill in the blanks creation to be more intuitive ([#707](https://github.com/Selleo/mentingo/issues/707))

- update changelog groups order ([#751](https://github.com/Selleo/mentingo/issues/751))

- add e2e run on merge me label ([#765](https://github.com/Selleo/mentingo/issues/765))

### Documentation:

- update changelog for version v3.10.0

- update installation in readme ([#748](https://github.com/Selleo/mentingo/issues/748))

### Tests:

- add announcements controller in e2e tests ([#758](https://github.com/Selleo/mentingo/issues/758))

- add unit test for remaining api utils ([#738](https://github.com/Selleo/mentingo/issues/738))

<a name="v3.8.2"></a>

## [v3.8.2] - 09.10.2025

### Bug Fixes:

- google oauth on all instances and update slack envs to be editable ([#755](https://github.com/Selleo/mentingo/issues/755))

### Documentation:

- update changelog for version v3.8.2

<a name="v3.8.1"></a>

## [v3.8.1] - 07.10.2025

### Bug Fixes:

- learn deploy workflow missing env ([#739](https://github.com/Selleo/mentingo/issues/739))

### Documentation:

- update changelog for version v3.8.1

<a name="v3.9.0"></a>

## [v3.9.0] - 06.10.2025

### Features:

- added settings to allow invite only registration ([#714](https://github.com/Selleo/mentingo/issues/714))

- allow creating category from course level ([#726](https://github.com/Selleo/mentingo/issues/726))

- Implemented Env Config Page to edit env's via platform ([#708](https://github.com/Selleo/mentingo/issues/708))

- implement global search functionality ([#717](https://github.com/Selleo/mentingo/issues/717))

### Bug Fixes:

- e2e tests ([#737](https://github.com/Selleo/mentingo/issues/737))

- add checks if category already exists and return a meaningful error ([#729](https://github.com/Selleo/mentingo/issues/729))

- show course overview for unregistered user if global setting is enabled ([#727](https://github.com/Selleo/mentingo/issues/727))

- add redirect from auth page if user is logged in ([#712](https://github.com/Selleo/mentingo/issues/712))

- editor initial height ([#701](https://github.com/Selleo/mentingo/issues/701))

### Code Refactoring:

- day streak translations ([#734](https://github.com/Selleo/mentingo/issues/734))

### Documentation:

- update changelog for version v3.9.0

### Tests:

- add config validator unit tests ([#720](https://github.com/Selleo/mentingo/issues/720))

- verify quiz access rules for attempts and cooldown ([#716](https://github.com/Selleo/mentingo/issues/716))

<a name="v3.8.0"></a>

## [v3.8.0] - 03.10.2025

### Features:

- create embed lesson type ([#705](https://github.com/Selleo/mentingo/issues/705))

### Bug Fixes:

- sso redirect on login to use current url ([#706](https://github.com/Selleo/mentingo/issues/706))

### Documentation:

- update changelog for version v3.8.0

<a name="v3.7.0"></a>

## [v3.7.0] - 29.09.2025

### Features:

- improve inserting links in rich text editor ([#684](https://github.com/Selleo/mentingo/issues/684))

- change max letter value in input, create better ux for error ha… ([#466](https://github.com/Selleo/mentingo/issues/466))

- implement slack authentication ([#686](https://github.com/Selleo/mentingo/issues/686))

### Bug Fixes:

- fixed platform logo for certificates and unified background image rendering ([#681](https://github.com/Selleo/mentingo/issues/681))

- fixed redirect on course edit mode ([#682](https://github.com/Selleo/mentingo/issues/682))

- logout with mfa enabled triggering infinite loader ([#698](https://github.com/Selleo/mentingo/issues/698))

### Chores:

- add stripe to create course seeds ([#699](https://github.com/Selleo/mentingo/issues/699))

- update github workflows to fix version mismatch ([#697](https://github.com/Selleo/mentingo/issues/697))

### Documentation:

- update changelog for version v3.7.0

<a name="v3.6.0"></a>

## [v3.6.0] - 26.09.2025

### Bug Fixes:

- added path to cookie deletion ([#690](https://github.com/Selleo/mentingo/issues/690))

- login using providers on deployed apps ([#692](https://github.com/Selleo/mentingo/issues/692))

- version generation on deploy to client instances ([#691](https://github.com/Selleo/mentingo/issues/691))

### Documentation:

- update changelog for version v3.6.0

<a name="v3.5.0"></a>

## [v3.5.0] - 24.09.2025

### Features:

- allow admin to change currency of course price ([#659](https://github.com/Selleo/mentingo/issues/659))

- users import from excel files ([#650](https://github.com/Selleo/mentingo/issues/650))

- added rag infrastracture with variable document removal and integration with ai mentor ([#670](https://github.com/Selleo/mentingo/issues/670))

- enhance course description handling with rich text ([#671](https://github.com/Selleo/mentingo/issues/671))

- add promo codes ([#649](https://github.com/Selleo/mentingo/issues/649))

- implement platform logo upload functionality ([#578](https://github.com/Selleo/mentingo/issues/578))

- add workflows for demo ([#652](https://github.com/Selleo/mentingo/issues/652))

- add announcements ([#637](https://github.com/Selleo/mentingo/issues/637))

### Bug Fixes:

- first chapter opens on order change ([#665](https://github.com/Selleo/mentingo/issues/665))

- user being logged out after short period of time ([#676](https://github.com/Selleo/mentingo/issues/676))

- app crash on /courses url enter ([#666](https://github.com/Selleo/mentingo/issues/666))

- dnd item moving back when refetching current display order ([#657](https://github.com/Selleo/mentingo/issues/657))

- enrolling to course on successful payment ([#655](https://github.com/Selleo/mentingo/issues/655))

- Downloading certificates in PDF ([#653](https://github.com/Selleo/mentingo/issues/653))

- Incorrect behavior when combining SSO with MFA login ([#647](https://github.com/Selleo/mentingo/issues/647))

### Chores:

- delete no new announcement popup ([#662](https://github.com/Selleo/mentingo/issues/662))

- adjust makefile release for tag releases ([#642](https://github.com/Selleo/mentingo/issues/642))

### Documentation:

- update changelog for version v3.5.0

- update changelog for version learn-v2025.09.16

<a name="v3.4.0"></a>

## [v3.4.0] - 16.09.2025

### Features:

- implement admin notifications about finished course ([#630](https://github.com/Selleo/mentingo/issues/630))

### Bug Fixes:

- archiving user and change default filter to archived user ([#643](https://github.com/Selleo/mentingo/issues/643))

### Documentation:

- update changelog for version v3.4.0

<a name="v3.3.0"></a>

## [v3.3.0] - 16.09.2025

### Features:

- generate certificates ([#538](https://github.com/Selleo/mentingo/issues/538))

### Bug Fixes:

- failing api tests and api e2e tests

- mfa after sso login

- add fetch depth of 0 to deploy ([#645](https://github.com/Selleo/mentingo/issues/645))

- add fetching tags on deploy to save version in file ([#644](https://github.com/Selleo/mentingo/issues/644))

### Documentation:

- update changelog for version v3.3.0

- update changelog for version learn-v2025.09.12

<a name="v3.2.1"></a>

## [v3.2.1] - 12.09.2025

### Features:

- add beta badges to ai mentor lesson ([#631](https://github.com/Selleo/mentingo/issues/631))

### Bug Fixes:

- add no verify on tag push ([#641](https://github.com/Selleo/mentingo/issues/641))

- automatic changelog generation and version saving ([#640](https://github.com/Selleo/mentingo/issues/640))

- block 403 when the admin has finished video ([#617](https://github.com/Selleo/mentingo/issues/617))

- s3 config being prioritized over aws in storage setup ([#632](https://github.com/Selleo/mentingo/issues/632))

- cancel on global settings query when logging out ([#633](https://github.com/Selleo/mentingo/issues/633))

- invalidate data after successful log out ([#634](https://github.com/Selleo/mentingo/issues/634))

### Chores:

- Drop unused demo ([#628](https://github.com/Selleo/mentingo/issues/628))

### Documentation:

- update changelog for version v3.2.1

<a name="v3.2.0"></a>

## [v3.2.0] - 12.09.2025

### Features:

- automate changelog generation and display of app version ([#638](https://github.com/Selleo/mentingo/issues/638))

- implement mfa enforcement ([#607](https://github.com/Selleo/mentingo/issues/607))

- implement mfa ([#583](https://github.com/Selleo/mentingo/issues/583))

- deployment guide ([#635](https://github.com/Selleo/mentingo/issues/635))

- add breadcrumbs to all views ([#605](https://github.com/Selleo/mentingo/issues/605))

- Adjust Course View ([#574](https://github.com/Selleo/mentingo/issues/574))

- Front-end for Provider Information section ([#550](https://github.com/Selleo/mentingo/issues/550))

- Add validation for user deletion based on quiz attempts ([#576](https://github.com/Selleo/mentingo/issues/576))

- implement sso enforcement ([#568](https://github.com/Selleo/mentingo/issues/568))

- Add company information settings for admin users ([#547](https://github.com/Selleo/mentingo/issues/547))

- [BE] Ability to customize platform logo ([#566](https://github.com/Selleo/mentingo/issues/566))

- Add setting to allow unregistered access ([#553](https://github.com/Selleo/mentingo/issues/553))

- Added assigning users to groups ([#556](https://github.com/Selleo/mentingo/issues/556))

- Created AI Mentor Lesson Preview Mode ([#571](https://github.com/Selleo/mentingo/issues/571))

- Quiz passing threshold ([#548](https://github.com/Selleo/mentingo/issues/548))

- added e2e tests for editing data in profile page ([#567](https://github.com/Selleo/mentingo/issues/567))

- added ai mentor student interaction ([#542](https://github.com/Selleo/mentingo/issues/542))

- enhance user profile handling with profile picture URLs in every place ([#562](https://github.com/Selleo/mentingo/issues/562))

- implement microsoft sso ([#539](https://github.com/Selleo/mentingo/issues/539))

- Email Notifications About New Users ([#535](https://github.com/Selleo/mentingo/issues/535))

- implement google sso ([#532](https://github.com/Selleo/mentingo/issues/532))

- Enforce Strong Password Policy ([#520](https://github.com/Selleo/mentingo/issues/520))

- implement avatar change ([#522](https://github.com/Selleo/mentingo/issues/522))

- Limit account creation reminders to 3 ([#537](https://github.com/Selleo/mentingo/issues/537))

- Added create ai mentor lesson type ([#519](https://github.com/Selleo/mentingo/issues/519))

- added group characteristics and implemented new design ([#515](https://github.com/Selleo/mentingo/issues/515))

- add user profile update functionality ([#518](https://github.com/Selleo/mentingo/issues/518))

- Add breadcrumbs to each view ([#495](https://github.com/Selleo/mentingo/issues/495))

- implement ability to change UI language ([#497](https://github.com/Selleo/mentingo/issues/497))

- added msw handler for profile page tests ([#504](https://github.com/Selleo/mentingo/issues/504))

- information about default user accounts and naming conventions for branches, commits, and pull requests ([#475](https://github.com/Selleo/mentingo/issues/475))

- student groups ([#453](https://github.com/Selleo/mentingo/issues/453))

- [FE] view for enrolling students to a course by admin ([#449](https://github.com/Selleo/mentingo/issues/449))

- roles translations added to layout, teacher translation changed to content creator ([#448](https://github.com/Selleo/mentingo/issues/448))

- Demo1 ([#431](https://github.com/Selleo/mentingo/issues/431))

### Bug Fixes:

- translations in fill in the blanks ([#629](https://github.com/Selleo/mentingo/issues/629))

- fixed translation in e2e data ([#604](https://github.com/Selleo/mentingo/issues/604))

- fixed query invalidation on freemium status update ([#602](https://github.com/Selleo/mentingo/issues/602))

- seed-prod script so everything works on new instances ([#603](https://github.com/Selleo/mentingo/issues/603))

- added possibility to play chapter in freemium lessons without enrollment and fixed bugs ([#598](https://github.com/Selleo/mentingo/issues/598))

- flaky tests ([#588](https://github.com/Selleo/mentingo/issues/588))

- failing e2e tests ([#585](https://github.com/Selleo/mentingo/issues/585))

- student navigation through lessons e2e test fix ([#581](https://github.com/Selleo/mentingo/issues/581))

- Improve lesson view responsive design ([#570](https://github.com/Selleo/mentingo/issues/570))

- Fix unproper type on useUserSettings hook ([#564](https://github.com/Selleo/mentingo/issues/564))

- translation key in profile page ([#565](https://github.com/Selleo/mentingo/issues/565))

- fixed free text crash and translations ([#563](https://github.com/Selleo/mentingo/issues/563))

- update password creation button text and remove error display ([#555](https://github.com/Selleo/mentingo/issues/555))

- add missing translations in student course view ([#456](https://github.com/Selleo/mentingo/issues/456))

- fixed translations ([#545](https://github.com/Selleo/mentingo/issues/545))

- made lesson container scrollable ([#543](https://github.com/Selleo/mentingo/issues/543))

- Fixed translation for content creator role not displaying in users ([#511](https://github.com/Selleo/mentingo/issues/511))

- Add roles and verifications to course editing ([#521](https://github.com/Selleo/mentingo/issues/521))

- enrolling student by admin ([#536](https://github.com/Selleo/mentingo/issues/536))

- Add missing translations and improve pie chart and charttooltips ([#496](https://github.com/Selleo/mentingo/issues/496))

- now freemium toggle doesn't cause reopening ([#499](https://github.com/Selleo/mentingo/issues/499))

- fixed selection on filtering in all lists with checkboxes ([#507](https://github.com/Selleo/mentingo/issues/507))

- remove translation of trueOrFalseRequired, trueorFalseChoice because this is not in code ([#505](https://github.com/Selleo/mentingo/issues/505))

- Assignined students, course, user, course categories list - statuses and data are not refreshed [#487](https://github.com/Selleo/mentingo/issues/487) ([#503](https://github.com/Selleo/mentingo/issues/503))

- fixed secondary styling for share button ([#493](https://github.com/Selleo/mentingo/issues/493))

- Update Profile URL and Navigation Text ([#510](https://github.com/Selleo/mentingo/issues/510))

- Removed unnecessary sections in profile for student and fixed undefined in breadcrumbs ([#480](https://github.com/Selleo/mentingo/issues/480))

- Implement profile view permissions ([#491](https://github.com/Selleo/mentingo/issues/491))

- missing translation in course controller api ([#481](https://github.com/Selleo/mentingo/issues/481))

- add queryclient to mutation for nagivgating user correctly ([#485](https://github.com/Selleo/mentingo/issues/485))

- Fix missing lessons translation ([#479](https://github.com/Selleo/mentingo/issues/479))

- add missing colon to translation ([#439](https://github.com/Selleo/mentingo/issues/439))

- multiword fillers in quiz now count as valid ([#446](https://github.com/Selleo/mentingo/issues/446))

- improve translations for buyfor and freemium ([#447](https://github.com/Selleo/mentingo/issues/447))

- lesson is not refreshed when switching between lessons ([#444](https://github.com/Selleo/mentingo/issues/444))

- improve confusing translation in confirmation modal ([#433](https://github.com/Selleo/mentingo/issues/433))

### Chores:

- added e2e tests for enrolling students to freemium lessons ([#606](https://github.com/Selleo/mentingo/issues/606))

- E2E tests for admin student flow when assigning students to courses ([#595](https://github.com/Selleo/mentingo/issues/595))

- improved course deletion error message ([#599](https://github.com/Selleo/mentingo/issues/599))

- update staging workflow to use github secrets for SSO ([#587](https://github.com/Selleo/mentingo/issues/587))

- created e2e tests for language switching and group crud ([#582](https://github.com/Selleo/mentingo/issues/582))

- created tests for ai repository and fixed ai mentor lesson design ([#580](https://github.com/Selleo/mentingo/issues/580))

- fine-tuned hyperparameters and system prompt for ai mentor and ai judge ([#577](https://github.com/Selleo/mentingo/issues/577))

- added forcepathstyle and everything seems to work fine ([#561](https://github.com/Selleo/mentingo/issues/561))

- change optional stripe module logic ([#454](https://github.com/Selleo/mentingo/issues/454))

- update s3 config ([#443](https://github.com/Selleo/mentingo/issues/443))

- make stripe module optional ([#441](https://github.com/Selleo/mentingo/issues/441))

- update translation and description column in lessons ([#437](https://github.com/Selleo/mentingo/issues/437))

- add hyperlinks to text editor ([#435](https://github.com/Selleo/mentingo/issues/435))

- increase file size upload limit ([#432](https://github.com/Selleo/mentingo/issues/432))

### Code Refactoring:

- clean up student and content creator profile according to design ([#508](https://github.com/Selleo/mentingo/issues/508))

- change h-_ w-_ classes to size-\* when the element is square ([#498](https://github.com/Selleo/mentingo/issues/498))

- rename teacher to content creator and migrate roles in database ([#484](https://github.com/Selleo/mentingo/issues/484))

### Documentation:

- update README.md with current available accounts ([#494](https://github.com/Selleo/mentingo/issues/494))

- update readme with improved features description ([#434](https://github.com/Selleo/mentingo/issues/434))

###

Also add admin notification when setting password.

- feat(settings): add user settings integration and admin notification toggle

* Rename AdminSettings to UserSettings and make fields optional
* Add settings to user schema and ensure settings are included in user responses
* Implement admin notification toggle endpoint and service method
* Update tests and factories to include default settings

- refactor(settings): consolidate default settings and remove unused schemas

* Add DEFAULT_USER_SETTINGS and DEFAULT_USER_ADMIN_SETTINGS constants
* Remove unused settings schemas and types
* Update tests and factories to use default settings constants
* Remove redundant POST endpoint for settings creation
* Fix admin notification endpoint decorator order

- fix(migrations): fix unproper migrations order

- refactor: clean up code and improve settings handling

* Simplify object property shorthand in email service
* Remove empty constructor spacing in settings service
* Clean up route decorators in settings controller
* Add default settings insertion during user seeding
* Remove redundant ensureUserSettings method in auth service

- refactor(settings): change admin_new_user_notification to camelCase

- feat(admin): add notification preferences for new users

Add admin notification settings panel with toggle for new user notifications
Introduce Switch component from radix-ui for toggle functionality
Extend user settings type to include admin preferences
Add API endpoint and mutation for updating notification preferences

- feat(settings): add default settings seeding and migration

Add migration to seed default settings for existing users and use DEFAULT_USER_SETTINGS constant in auth service

- refactor(auth): move new user notification to settings service

Move the notifyAdminsAboutNewUser functionality from AuthService to SettingsService

- refactor(settings): restructure user settings handling and remove default values

* move adminNewUserNotification in UserSettings type
* update settings controller to return BaseResponse
* update frontend to use improved settings functionality
* clean up unused test files and migrations
  -fix the majority of issues based on mentor's suggestions

- test(helpers): extract cookie generation logic to helper function

Refactor test files to use new cookieFor helper instead of duplicate login requests

- feat(user): add event-based admin notifications for new users and password creation

implement UserRegisteredEvent and UserPasswordCreatedEvent to handle notifications
replace direct admin notification calls with event publishing in auth service
add NotifyAdminsHandler to process new user events and send emails
update modules to support new event handlers and exports

- feat(settings): refactor settings service and schema for role-based defaults

* split settings schema into admin and student specific types
* add default settings based on user role
* move admin notification logic to user service
* update settings creation to use role-based defaults

- fix(settings): make language and admin notification fields required by deleting optionals from settings.schema.ts

- fix(migrations): fix migrations after rebase

- feat(settings): improve settings handling and schema structure

* Add default settings entry for NULL user_id in migrations
* Remove debug console.log from web settings page
* Refactor settings schemas to separate admin and student settings
* Update settings service to use raw SQL for JSON operations
* Implement proper JSON handling in seed script

- fix(settings): fix e2e settings tests

- fix(settings): remove try-catch blocks in settings service and controller

- refactor(settings): change HTTP method from PATCH to PUT for settings update

Replace manual JSON stringification with settingsToJsonBuildObject utility
Update tests and swagger schema to reflect the HTTP method change

- fix: fix after rebase

- fix(user): handle UserPasswordCreatedEvent in notify-admins handler

Extend NotifyAdminsHandler to support both UserRegisteredEvent and UserPasswordCreatedEvent for admin notifications

- refactor(settings): restructure settings types and update related code

* Split UserSettings into base and admin-specific types
* Update schema and tests to use new AllSettings type

- refactor(settings): extract default settings to constants for better maintainability

<a name="v3.1.0"></a>

## [v3.1.0] - 10.03.2025

### Features:

- Fix deploy ([#423](https://github.com/Selleo/mentingo/issues/423))

- lc 604 sentry integration ([#420](https://github.com/Selleo/mentingo/issues/420))

- add missing validation in text lesson ([#404](https://github.com/Selleo/mentingo/issues/404))

- Add sentry ([#421](https://github.com/Selleo/mentingo/issues/421))

- Deploy Learning HUB ([#417](https://github.com/Selleo/mentingo/issues/417))

- pnpm udpdate ([#412](https://github.com/Selleo/mentingo/issues/412))

- update pnpm ([#409](https://github.com/Selleo/mentingo/issues/409))

### Bug Fixes:

- add max length validation for description field with user feedback in NewLesson form ([#427](https://github.com/Selleo/mentingo/issues/427))

- enhance token refresh handling and add auth service ([#426](https://github.com/Selleo/mentingo/issues/426))

- reset password ([#419](https://github.com/Selleo/mentingo/issues/419))

- known app issues ([#418](https://github.com/Selleo/mentingo/issues/418))

- mailhog connection ([#408](https://github.com/Selleo/mentingo/issues/408))

### Chores:

- deploy update pnpm version ([#411](https://github.com/Selleo/mentingo/issues/411))

<a name="v3.0.6"></a>

## [v3.0.6] - 31.01.2025

### Features:

- test course endpoints ([#401](https://github.com/Selleo/mentingo/issues/401))

- add dev:test scripts for API, web, and reverse proxy, update E2E tests for better navigation and category verification ([#402](https://github.com/Selleo/mentingo/issues/402))

- add checklist support in RichText editor and viewer components ([#399](https://github.com/Selleo/mentingo/issues/399))

- student course workflow ([#398](https://github.com/Selleo/mentingo/issues/398))

- add test for admin settings and teacher edit chapter ([#400](https://github.com/Selleo/mentingo/issues/400))

- e2e course creation ([#396](https://github.com/Selleo/mentingo/issues/396))

- add test for adding questions ([#390](https://github.com/Selleo/mentingo/issues/390))

### Bug Fixes:

- update course e2e tests to rely on status messages ([#395](https://github.com/Selleo/mentingo/issues/395))

- remove photo question temporary ([#393](https://github.com/Selleo/mentingo/issues/393))

- e2e course creation ([#392](https://github.com/Selleo/mentingo/issues/392))

- remove fill in the blank from e2e temporary ([#391](https://github.com/Selleo/mentingo/issues/391))

### Code Refactoring:

- Course Preview + fixes ([#403](https://github.com/Selleo/mentingo/issues/403))

### Tests:

- course settings e2e test ([#394](https://github.com/Selleo/mentingo/issues/394))

<a name="v3.0.5"></a>

## [v3.0.5] - 17.01.2025

### Features:

- course creation e2e ([#386](https://github.com/Selleo/mentingo/issues/386))

- refactor next button disabled state ([#388](https://github.com/Selleo/mentingo/issues/388))

- add missing thumbnail, refactor course responses and missing user details ([#387](https://github.com/Selleo/mentingo/issues/387))

- batch of improvements after change db structure ([#380](https://github.com/Selleo/mentingo/issues/380))

### Bug Fixes:

- problem with dnd and order ([#374](https://github.com/Selleo/mentingo/issues/374))

- double progress bar ([#385](https://github.com/Selleo/mentingo/issues/385))

- Drag and drop reordering logic ([#376](https://github.com/Selleo/mentingo/issues/376))

- simplify file formats in upload components for consistency and clarity ([#384](https://github.com/Selleo/mentingo/issues/384))

- adjust CourseProgress for admin roles in sidebar ([#383](https://github.com/Selleo/mentingo/issues/383))

- lc-566 paid course price input ([#382](https://github.com/Selleo/mentingo/issues/382))

- improve ESLint rules and clean up unused imports in various components ([#381](https://github.com/Selleo/mentingo/issues/381))

- add validation and styles consistent ([#377](https://github.com/Selleo/mentingo/issues/377))

- local e2e config ([#378](https://github.com/Selleo/mentingo/issues/378))

### Chores:

- prettier config update ([#389](https://github.com/Selleo/mentingo/issues/389))

<a name="v3.0.4"></a>

## [v3.0.4] - 14.01.2025

### Chores:

- remove seed from production ([#375](https://github.com/Selleo/mentingo/issues/375))

<a name="v3.0.3"></a>

## [v3.0.3] - 14.01.2025

### Features:

- Validation for Quiz ([#373](https://github.com/Selleo/mentingo/issues/373))

- next chapter interaction ([#371](https://github.com/Selleo/mentingo/issues/371))

- refactor enroll to course ([#364](https://github.com/Selleo/mentingo/issues/364))

- i18n ([#360](https://github.com/Selleo/mentingo/issues/360))

- quiz evaluation improvements ([#357](https://github.com/Selleo/mentingo/issues/357))

- i18n ([#346](https://github.com/Selleo/mentingo/issues/346))

### Bug Fixes:

- restore previous checkbox version ([#372](https://github.com/Selleo/mentingo/issues/372))

- accordion problem ([#370](https://github.com/Selleo/mentingo/issues/370))

- visual fixes ([#369](https://github.com/Selleo/mentingo/issues/369))

- change chapter title ([#368](https://github.com/Selleo/mentingo/issues/368))

- update locales configuration for i18n ([#367](https://github.com/Selleo/mentingo/issues/367))

- image reupload

- course creation bug batch ([#362](https://github.com/Selleo/mentingo/issues/362))

- revert

- i18n ([#356](https://github.com/Selleo/mentingo/issues/356))

- update lesson sidebar to use lessonId and fetch course data dynamically ([#353](https://github.com/Selleo/mentingo/issues/353))

### Chores:

- add seed for production ([#354](https://github.com/Selleo/mentingo/issues/354))

### Code Refactoring:

- Batch of fixes ([#363](https://github.com/Selleo/mentingo/issues/363))

- Batch of fixes related to chapter view ([#361](https://github.com/Selleo/mentingo/issues/361))

- fix appearance of dropdown questions ([#355](https://github.com/Selleo/mentingo/issues/355))

### Documentation:

- update README ([#365](https://github.com/Selleo/mentingo/issues/365))

<a name="v3.0.2"></a>

## [v3.0.2] - 09.01.2025

### Features:

- update secrets for seed on production ([#352](https://github.com/Selleo/mentingo/issues/352))

<a name="v3.0.1"></a>

## [v3.0.1] - 09.01.2025

### Features:

- add seed for production ([#351](https://github.com/Selleo/mentingo/issues/351))

<a name="v3.0.0"></a>

## [v3.0.0] - 09.01.2025

### Features:

- update seed setup ([#349](https://github.com/Selleo/mentingo/issues/349))

- update seed and remove nextLessonChapterId ([#344](https://github.com/Selleo/mentingo/issues/344))

- improve student progress ([#337](https://github.com/Selleo/mentingo/issues/337))

- question answering improvements ([#333](https://github.com/Selleo/mentingo/issues/333))

- add isExternalUrl prop to Presentation component for handling external presentations ([#332](https://github.com/Selleo/mentingo/issues/332))

- Quiz lesson ([#329](https://github.com/Selleo/mentingo/issues/329))

- add isExternal flag to file lesson schema and related components for external content handling ([#328](https://github.com/Selleo/mentingo/issues/328))

- update lesson sidebar links to handle completed and not started statuses ([#325](https://github.com/Selleo/mentingo/issues/325))

- change lesson content navigation ([#324](https://github.com/Selleo/mentingo/issues/324))

- update statistics module ([#323](https://github.com/Selleo/mentingo/issues/323))

- answering on quiz ([#318](https://github.com/Selleo/mentingo/issues/318))

- update lesson navigation to handle first and last lesson states in Course ([#322](https://github.com/Selleo/mentingo/issues/322))

- add question scale type ([#321](https://github.com/Selleo/mentingo/issues/321))

- update CourseChapterLesson to use div instead of Link ([#320](https://github.com/Selleo/mentingo/issues/320))

- implement navigation to first not started lesson in CourseProgress component ([#319](https://github.com/Selleo/mentingo/issues/319))

- remove play button from CourseChapter component ([#317](https://github.com/Selleo/mentingo/issues/317))

- 519 question match words ([#316](https://github.com/Selleo/mentingo/issues/316))

- 517 secure form ([#315](https://github.com/Selleo/mentingo/issues/315))

- presentation lesson ([#313](https://github.com/Selleo/mentingo/issues/313))

- video lesson ([#311](https://github.com/Selleo/mentingo/issues/311))

- Lesson layout and lesson view ([#314](https://github.com/Selleo/mentingo/issues/314))

- 485 drag and drop ([#312](https://github.com/Selleo/mentingo/issues/312))

- lesson details and lesson progress ([#310](https://github.com/Selleo/mentingo/issues/310))

- integrate Chapter and Lesson modules into SCORM processing ([#302](https://github.com/Selleo/mentingo/issues/302))

- New Courses View ([#288](https://github.com/Selleo/mentingo/issues/288))

- adjustment user and auth module to new structure ([#301](https://github.com/Selleo/mentingo/issues/301))

- add confirmation modal ([#299](https://github.com/Selleo/mentingo/issues/299))

- automatically open chapter after adding a new one ([#295](https://github.com/Selleo/mentingo/issues/295))

- 445 quiz creation ([#291](https://github.com/Selleo/mentingo/issues/291))

- update seed, remove lorem ipsum elements on staging ([#293](https://github.com/Selleo/mentingo/issues/293))

- add SCORM course support with metadata retrieval and content serving ([#292](https://github.com/Selleo/mentingo/issues/292))

- connect create scorm form with be ([#289](https://github.com/Selleo/mentingo/issues/289))

- LC-430 scorm components ([#284](https://github.com/Selleo/mentingo/issues/284))

- add delete option for chapter and lesson ([#286](https://github.com/Selleo/mentingo/issues/286))

- remove unused hooks and pages ([#285](https://github.com/Selleo/mentingo/issues/285))

- update db structure ([#283](https://github.com/Selleo/mentingo/issues/283))

- implement SCORM upload and content serving functionality ([#281](https://github.com/Selleo/mentingo/issues/281))

- add chapter management ([#279](https://github.com/Selleo/mentingo/issues/279))

- add caching for api ([#277](https://github.com/Selleo/mentingo/issues/277))

- add model items count from table columns ([#278](https://github.com/Selleo/mentingo/issues/278))

- Enrollment Chart ([#273](https://github.com/Selleo/mentingo/issues/273))

- average score across all quizzes chart ([#272](https://github.com/Selleo/mentingo/issues/272))

- conversions after freemium lesson chart ([#269](https://github.com/Selleo/mentingo/issues/269))

- update seed, add teacher stats ([#271](https://github.com/Selleo/mentingo/issues/271))

- course completion percentage chart ([#267](https://github.com/Selleo/mentingo/issues/267))

- Five Most Popular Courses Chart ([#266](https://github.com/Selleo/mentingo/issues/266))

- batch of teacher statistics ([#265](https://github.com/Selleo/mentingo/issues/265))

- Layout for teacher dashboard ([#254](https://github.com/Selleo/mentingo/issues/254))

- new Dashboard Navigation ([#263](https://github.com/Selleo/mentingo/issues/263))

- courses completion for teacher statistics ([#258](https://github.com/Selleo/mentingo/issues/258))

- add most popular courses statistics ([#257](https://github.com/Selleo/mentingo/issues/257))

### Bug Fixes:

- repair test on web deployment ([#350](https://github.com/Selleo/mentingo/issues/350))

- course major fixes ([#348](https://github.com/Selleo/mentingo/issues/348))

- update AddCourse form to use fileUrl and thumbnailS3Key instead of imageUrl ([#342](https://github.com/Selleo/mentingo/issues/342))

- webserwer debug ([#340](https://github.com/Selleo/mentingo/issues/340))

- enable server reuse - enable debug ([#338](https://github.com/Selleo/mentingo/issues/338))

- bug batch

- problem with accordion and remove unused select ([#327](https://github.com/Selleo/mentingo/issues/327))

- thumbnail display ([#308](https://github.com/Selleo/mentingo/issues/308))

- splash screen ([#307](https://github.com/Selleo/mentingo/issues/307))

- caddy proxy update ([#306](https://github.com/Selleo/mentingo/issues/306))

- 490 curriculum styles ([#304](https://github.com/Selleo/mentingo/issues/304))

- get-student-courses endpoint ([#305](https://github.com/Selleo/mentingo/issues/305))

- chapter display order ([#303](https://github.com/Selleo/mentingo/issues/303))

- problem with options array ([#298](https://github.com/Selleo/mentingo/issues/298))

- add missing icon ([#296](https://github.com/Selleo/mentingo/issues/296))

- deployment ([#294](https://github.com/Selleo/mentingo/issues/294))

- filter course list for teacher ([#276](https://github.com/Selleo/mentingo/issues/276))

- update logout button selector ([#270](https://github.com/Selleo/mentingo/issues/270))

- remove sidebar from splashscreen ([#264](https://github.com/Selleo/mentingo/issues/264))

### Chores:

- enable next lesson ([#326](https://github.com/Selleo/mentingo/issues/326))

### Code Refactoring:

- Batch of Fill In The Blanks dnd improvements and bug fixes ([#347](https://github.com/Selleo/mentingo/issues/347))

- Merge navigation menus ([#343](https://github.com/Selleo/mentingo/issues/343))

- replace custom logic with react-hook-form ([#345](https://github.com/Selleo/mentingo/issues/345))

- update API client and playwright config for testing mode ([#339](https://github.com/Selleo/mentingo/issues/339))

- quiz Improvements and bug fixes ([#336](https://github.com/Selleo/mentingo/issues/336))

- unified e2e test on local and CI env ([#335](https://github.com/Selleo/mentingo/issues/335))

- remove unused files ([#331](https://github.com/Selleo/mentingo/issues/331))

- update API response types; remove deprecated question option queries and related mutations ([#330](https://github.com/Selleo/mentingo/issues/330))

- Apply QA feedback related to courses page ([#309](https://github.com/Selleo/mentingo/issues/309))

- update SCORM schemas and improve metadata handling in API responses ([#300](https://github.com/Selleo/mentingo/issues/300))

- add missing exports to svgs ([#297](https://github.com/Selleo/mentingo/issues/297))

- course creation flow adjustments ([#290](https://github.com/Selleo/mentingo/issues/290))

- Resolve bugs related to teacher page ([#287](https://github.com/Selleo/mentingo/issues/287))

- Batch of bugfixes ([#280](https://github.com/Selleo/mentingo/issues/280))

- change updateLessonItemCompletion function logic ([#274](https://github.com/Selleo/mentingo/issues/274))

- add profile tab to navigation and rename tutor components to teacher ([#275](https://github.com/Selleo/mentingo/issues/275))

<a name="v2.2.3"></a>

## [v2.2.3] - 28.11.2024

### Chores:

- update deploy API workflow to trigger on completion of web app deployment instead of on push events ([#262](https://github.com/Selleo/mentingo/issues/262))

<a name="v2.2.2"></a>

## [v2.2.2] - 28.11.2024

### Bug Fixes:

- refine conditional for Playwright tests workflow execution based on event type ([#260](https://github.com/Selleo/mentingo/issues/260))

### Chores:

- replace Playwright tests workflow reference and add production version ([#261](https://github.com/Selleo/mentingo/issues/261))

<a name="v2.2.1"></a>

## [v2.2.1] - 28.11.2024

### Bug Fixes:

- refine conditional for Playwright tests workflow execution based on event type

<a name="v2.2.0"></a>

## [v2.2.0] - 28.11.2024

### Features:

- add pricing and status view ([#253](https://github.com/Selleo/mentingo/issues/253))

- apply pr fedback, change string to constants ([#247](https://github.com/Selleo/mentingo/issues/247))

- Student Statistics Dashboard ([#234](https://github.com/Selleo/mentingo/issues/234))

- integrate Sentry for error tracking and performance monitoring in web app ([#245](https://github.com/Selleo/mentingo/issues/245))

- 321 completed lesson improvements ([#238](https://github.com/Selleo/mentingo/issues/238))

- implement LoginFixture for streamlined login/logout in e2e tests ([#236](https://github.com/Selleo/mentingo/issues/236))

- optimize video player import to use lazy loading in Video component ([#235](https://github.com/Selleo/mentingo/issues/235))

- backend logic to track statistics ([#233](https://github.com/Selleo/mentingo/issues/233))

- 361 allow to mark lessons in course as free ([#232](https://github.com/Selleo/mentingo/issues/232))

- add hints to every option in toolbar ([#229](https://github.com/Selleo/mentingo/issues/229))

- update teachers bio ([#227](https://github.com/Selleo/mentingo/issues/227))

- LC-330 limited admin panel for tutor ([#220](https://github.com/Selleo/mentingo/issues/220))

- check roles guard on endpoints ([#226](https://github.com/Selleo/mentingo/issues/226))

- tutor page ([#224](https://github.com/Selleo/mentingo/issues/224))

- lc-332 tutor courses endpoint ([#222](https://github.com/Selleo/mentingo/issues/222))

### Bug Fixes:

- set PLAYWRIGHT_BROWSERS_PATH for Playwright tests in workflow ([#259](https://github.com/Selleo/mentingo/issues/259))

- enable manual triggering for Playwright tests workflow ([#255](https://github.com/Selleo/mentingo/issues/255))

- playwright workflow ([#252](https://github.com/Selleo/mentingo/issues/252))

- Pages Layout and Dnd Blank and Word appearance ([#250](https://github.com/Selleo/mentingo/issues/250))

- Statistics page ([#251](https://github.com/Selleo/mentingo/issues/251))

- playwright workflow ([#249](https://github.com/Selleo/mentingo/issues/249))

- course test refactor ([#244](https://github.com/Selleo/mentingo/issues/244))

- simplify layout in Statistics components ([#246](https://github.com/Selleo/mentingo/issues/246))

- update condition for lesson answer ([#243](https://github.com/Selleo/mentingo/issues/243))

- test course ([#242](https://github.com/Selleo/mentingo/issues/242))

- add payment success check after completing purchase in course e2e tests ([#241](https://github.com/Selleo/mentingo/issues/241))

- course unenroll in test ([#240](https://github.com/Selleo/mentingo/issues/240))

- enhance quiz answer checks in e2e tests to verify input state and visibility of missing answers ([#239](https://github.com/Selleo/mentingo/issues/239))

- LC-345 create without image ([#231](https://github.com/Selleo/mentingo/issues/231))

- LC-346 course/lesson image display ([#230](https://github.com/Selleo/mentingo/issues/230))

- missing courseId in method ([#228](https://github.com/Selleo/mentingo/issues/228))

### Chores:

- run e2e tests during deployment ([#186](https://github.com/Selleo/mentingo/issues/186))

- update readme ([#215](https://github.com/Selleo/mentingo/issues/215))

### Tests:

- add E2E quiz lesson seed and update test implementations for course enrollment and payment validation ([#237](https://github.com/Selleo/mentingo/issues/237))

- LC-280 stripe tests ([#180](https://github.com/Selleo/mentingo/issues/180))

<a name="v2.1.2"></a>

## [v2.1.2] - 08.11.2024

### Features:

- add user details endpoint ([#216](https://github.com/Selleo/mentingo/issues/216))

### Bug Fixes:

- saving options for the question ([#225](https://github.com/Selleo/mentingo/issues/225))

### Chores:

- udpate deploy production config ([#221](https://github.com/Selleo/mentingo/issues/221))

### Code Refactoring:

- Quiz and dashboard appearance adjustments ([#223](https://github.com/Selleo/mentingo/issues/223))

<a name="v2.1.1"></a>

## [v2.1.1] - 08.11.2024

### Chores:

- add seed for production ([#219](https://github.com/Selleo/mentingo/issues/219))

<a name="v2.1.0"></a>

## [v2.1.0] - 07.11.2024

### Features:

- proper types for seeds ([#212](https://github.com/Selleo/mentingo/issues/212))

- implement Gravatar component for user avatars ([#214](https://github.com/Selleo/mentingo/issues/214))

- Show correct answer as a full text with bold keywords ([#210](https://github.com/Selleo/mentingo/issues/210))

- add fill in the blanks word template option to EditorToolbar.tsx ([#213](https://github.com/Selleo/mentingo/issues/213))

- disable dnd on completed quiz ([#209](https://github.com/Selleo/mentingo/issues/209))

### Chores:

- revert refactor seed directory ([#218](https://github.com/Selleo/mentingo/issues/218))

- add missing seed path ([#217](https://github.com/Selleo/mentingo/issues/217))

- prettier setup with code style fixes ([#211](https://github.com/Selleo/mentingo/issues/211))

### Code Refactoring:

- simplify error handling in queryClient retry function ([#208](https://github.com/Selleo/mentingo/issues/208))

### Styles:

- improve visibility and update conditional classes for TextBlank component ([#207](https://github.com/Selleo/mentingo/issues/207))

<a name="v2.0.0"></a>

## [v2.0.0] - 04.11.2024

### Features:

- update ses config ([#206](https://github.com/Selleo/mentingo/issues/206))

- blocking editing of lessons and questions with answers ([#203](https://github.com/Selleo/mentingo/issues/203))

- change condition in question answers for multimedia lesson ([#204](https://github.com/Selleo/mentingo/issues/204))

- evaluation fill in the blank questions ([#192](https://github.com/Selleo/mentingo/issues/192))

- richtext edior ([#198](https://github.com/Selleo/mentingo/issues/198))

- LC-290 resource filtering ([#194](https://github.com/Selleo/mentingo/issues/194))

### Bug Fixes:

- LC-313 logout fix ([#205](https://github.com/Selleo/mentingo/issues/205))

- admin bugs ([#201](https://github.com/Selleo/mentingo/issues/201))

### Code Refactoring:

- Use full page forms instead of modals ([#202](https://github.com/Selleo/mentingo/issues/202))

- Update seeds related to quiz and fill in the blanks ([#200](https://github.com/Selleo/mentingo/issues/200))

<a name="v1.1.1"></a>

## [v1.1.1] - 28.10.2024

### Chores:

- update deploy production path ([#197](https://github.com/Selleo/mentingo/issues/197))

- change deploy production trigger ([#196](https://github.com/Selleo/mentingo/issues/196))

<a name="v1.1.0"></a>

## [v1.1.0] - 28.10.2024

### Features:

- question item options ([#189](https://github.com/Selleo/mentingo/issues/189))

- Fill In The Blanks - dnd ([#187](https://github.com/Selleo/mentingo/issues/187))

- Batch of improvements ([#188](https://github.com/Selleo/mentingo/issues/188))

- new Fill In The Blanks question type ([#183](https://github.com/Selleo/mentingo/issues/183))

- Quiz lesson view ([#182](https://github.com/Selleo/mentingo/issues/182))

- implement role-based access control ([#181](https://github.com/Selleo/mentingo/issues/181))

- new admin - part 1 ([#179](https://github.com/Selleo/mentingo/issues/179))

### Bug Fixes:

- lesson summary styles ([#185](https://github.com/Selleo/mentingo/issues/185))

### Chores:

- remove adminjs ([#195](https://github.com/Selleo/mentingo/issues/195))

<a name="v1.0.0"></a>

## v1.0.0 - 15.10.2024

### Features:

- Responsive layout for student views ([#175](https://github.com/Selleo/mentingo/issues/175))

- Add currency ([#173](https://github.com/Selleo/mentingo/issues/173))

- update menu icon adminjs ([#174](https://github.com/Selleo/mentingo/issues/174))

- Lesson assignment drag and drop ([#169](https://github.com/Selleo/mentingo/issues/169))

- free courses without stripe form ([#168](https://github.com/Selleo/mentingo/issues/168))

- LC-263 stripe setup ([#165](https://github.com/Selleo/mentingo/issues/165))

- LC-273 course list ([#167](https://github.com/Selleo/mentingo/issues/167))

- Split Courses view into Available Courses and Your Courses ([#163](https://github.com/Selleo/mentingo/issues/163))

- Consistent progress for admin account ([#160](https://github.com/Selleo/mentingo/issues/160))

- Custom scrollbars ([#161](https://github.com/Selleo/mentingo/issues/161))

- Course card appearance adjustment ([#156](https://github.com/Selleo/mentingo/issues/156))

- develop firstName and lastName fields ([#157](https://github.com/Selleo/mentingo/issues/157))

- add tailwind-scrollbar package ([#158](https://github.com/Selleo/mentingo/issues/158))

- assign lesson item to lesson ([#159](https://github.com/Selleo/mentingo/issues/159))

- LC-239 course progress ([#152](https://github.com/Selleo/mentingo/issues/152))

- LC-228 lesson progress front ([#145](https://github.com/Selleo/mentingo/issues/145))

- display course preview based on assignment options ([#139](https://github.com/Selleo/mentingo/issues/139))

- add lesson_id to to completed lesson items ([#140](https://github.com/Selleo/mentingo/issues/140))

- add lessons component to course show ([#141](https://github.com/Selleo/mentingo/issues/141))

- improve lesson item completion handling ([#136](https://github.com/Selleo/mentingo/issues/136))

- LC-229 show user answers ([#133](https://github.com/Selleo/mentingo/issues/133))

- add Dashboard component for admin panel ([#138](https://github.com/Selleo/mentingo/issues/138))

- add desription to course list endpoint ([#121](https://github.com/Selleo/mentingo/issues/121))

- prepare api to return answers on questions ([#134](https://github.com/Selleo/mentingo/issues/134))

- prepare api to mark lesson items as done ([#131](https://github.com/Selleo/mentingo/issues/131))

- allow add file on create resource ([#130](https://github.com/Selleo/mentingo/issues/130))

- add answer on question endpoint ([#126](https://github.com/Selleo/mentingo/issues/126))

- improve dynamic file path determination in PhotoPreview component ([#123](https://github.com/Selleo/mentingo/issues/123))

- LC-224 add open question type ([#124](https://github.com/Selleo/mentingo/issues/124))

- add better seed for real looking course ([#116](https://github.com/Selleo/mentingo/issues/116))

- LC-204 add video preview ([#117](https://github.com/Selleo/mentingo/issues/117))

- LC-203 add presentation preview ([#114](https://github.com/Selleo/mentingo/issues/114))

- LC-129 enroll action ([#111](https://github.com/Selleo/mentingo/issues/111))

- LC-125 add lesson items layout ([#108](https://github.com/Selleo/mentingo/issues/108))

- LC-155 add course filtering ([#106](https://github.com/Selleo/mentingo/issues/106))

- LC-170 connect course view with api ([#105](https://github.com/Selleo/mentingo/issues/105))

- add enroll course endpoint ([#103](https://github.com/Selleo/mentingo/issues/103))

- add lesson detail endpoint ([#102](https://github.com/Selleo/mentingo/issues/102))

- add course endpoint ([#98](https://github.com/Selleo/mentingo/issues/98))

- LC-158 disallow tutors to create and update a user ([#99](https://github.com/Selleo/mentingo/issues/99))

- LC-169 course overview page ([#96](https://github.com/Selleo/mentingo/issues/96))

- update seed ([#92](https://github.com/Selleo/mentingo/issues/92))

- add relation course to lesson ([#91](https://github.com/Selleo/mentingo/issues/91))

- connect backend to course listing ([#90](https://github.com/Selleo/mentingo/issues/90))

- LC-178 add video formatts to files uplaod ([#93](https://github.com/Selleo/mentingo/issues/93))

- add courses list endpoint ([#83](https://github.com/Selleo/mentingo/issues/83))

- LC-171 add body text counter ([#86](https://github.com/Selleo/mentingo/issues/86))

- refactor admin resource config ([#75](https://github.com/Selleo/mentingo/issues/75))

- lesson form to create and update ([#70](https://github.com/Selleo/mentingo/issues/70))

- LC-96 add create and update user form validation ([#72](https://github.com/Selleo/mentingo/issues/72))

- add adminjs/relations plgin ([#69](https://github.com/Selleo/mentingo/issues/69))

- Create user form adjustments ([#46](https://github.com/Selleo/mentingo/issues/46))

- add created_at and updated_at properties ([#62](https://github.com/Selleo/mentingo/issues/62))

- add navigation and parent options ([#61](https://github.com/Selleo/mentingo/issues/61))

- update rootPath and session cookie options in AdminApp ([#56](https://github.com/Selleo/mentingo/issues/56))

- Deployment workflows ([#20](https://github.com/Selleo/mentingo/issues/20))

- LC-119 add validation to edit a category ([#45](https://github.com/Selleo/mentingo/issues/45))

- lc 62 add query for all categories for admins ([#10](https://github.com/Selleo/mentingo/issues/10))

- implement useCreateNewPassword hook

- implement userRecoverPassword hook

- update .gitignore

- add test and refactor recovery password

- LC-86 add password recovery endpoints

- login form forgot password label

- PasswordRecovery.page.tsx

- CreateNewPassword.page.tsx

- update .gitignore

- add courses

- LC-150 add custom validation and error in new category action

- add tables for lesson text blocks and notifications

- add tables for conversation messages, lesson questions, and notifications

- add tables for question answers and files

- add initial database schema

- adminjs add custom archive action to categories

- adminjs-fixes after rebase

- adminjs-self review

- adminjs-hide delete categories action

- adminjs-refactor files and add filtering categories

- adminjs add filtering by status

- add init categories filtering and status column

- add archived categories migration

- make category title unique

- adjust LC-62 and LC-64 to adminjs

- add test and refactor recovery password

- LC-86 add password recovery endpoints

- add user archivisation

- handle remember me option in backend

- add remember me option to login form

- [@radix](https://github.com/radix)-ui/react-checkbox dependency and checkbox component

- add first and last name to topbar

- add dotenv and faker packages

- add healthcheck endpoint to AdminApp class in app.ts ([#26](https://github.com/Selleo/mentingo/issues/26))

- add basic adminjs config

- add toaster as deleted table item info

- add "Kebab" case ro route

- added error page

- added carousel into dataTable.tsx

- Added an alert dropdown to confirm the deletion of a table item.

- Added the option to add video and text lessons.

- added routing for new text and new video lesson

- added ability to upload video from the Internet

- added modal for UploadVideo

- Added a working form for editing lessons.

- created LessonItems with preview and delete option

- Push Video

- add healthcheck endpoint ([#22](https://github.com/Selleo/mentingo/issues/22))

- add user name fields and faker for seed data

- extend user with first name and last name

- add firstName and lastName to user schema

- create basic app layout

- LC-61 pagination - wip

- LC-61 self review

- LC-61 add totalItems to response

- LC-61 add sorting filtering and pagination to query

- LC-61 add get all categories endpoint

- add gpush script for git push without verification

- add closeTestDatabase function to createUnitTest script

- configure HUSKY environment variable in workflows

- update test script and add CI workflow

- add admin role to user seed data

### Bug Fixes:

- migrations ([#178](https://github.com/Selleo/mentingo/issues/178))

- migrations order ([#177](https://github.com/Selleo/mentingo/issues/177))

- LC-272 course styling issue ([#172](https://github.com/Selleo/mentingo/issues/172))

- lesson path ([#171](https://github.com/Selleo/mentingo/issues/171))

- FE deploy ([#170](https://github.com/Selleo/mentingo/issues/170))

- lesson card in course view ([#166](https://github.com/Selleo/mentingo/issues/166))

- Correct totalItem count in course and category services ([#155](https://github.com/Selleo/mentingo/issues/155))

- LC-248 fix overview in smaller screens ([#153](https://github.com/Selleo/mentingo/issues/153))

- update markLessonItemAsCompleted to accept an object parameter ([#150](https://github.com/Selleo/mentingo/issues/150))

- correct course lesson count and admin file preview ([#148](https://github.com/Selleo/mentingo/issues/148))

- aws file display ([#143](https://github.com/Selleo/mentingo/issues/143))

- LC-195 fix after create user hook ([#144](https://github.com/Selleo/mentingo/issues/144))

- LC-237 add description do dashboard course card ([#142](https://github.com/Selleo/mentingo/issues/142))

- display favicon ([#122](https://github.com/Selleo/mentingo/issues/122))

- refresh token login ([#120](https://github.com/Selleo/mentingo/issues/120))

- missing refresh token ([#107](https://github.com/Selleo/mentingo/issues/107))

- course category select ([#112](https://github.com/Selleo/mentingo/issues/112))

- LC-196 and LC-197 remove author id from payload ([#101](https://github.com/Selleo/mentingo/issues/101))

- categories test bug ([#88](https://github.com/Selleo/mentingo/issues/88))

- LC-172 add proper text block validation msg ([#87](https://github.com/Selleo/mentingo/issues/87))

- LC-96 extract before hook to common folder ([#73](https://github.com/Selleo/mentingo/issues/73))

- remove non existing ArchiveFiter component ([#64](https://github.com/Selleo/mentingo/issues/64))

- archived type

- adminjs apply feedback

- fixed wrong password validation in login form

- Add babel dep ([#30](https://github.com/Selleo/mentingo/issues/30))

- LC-61 move pagination.ts to common folder

- LC-61 apply feedback

- LC-61 self review

- LC-61 add generic pagination

- update eslint-config-turbo version to 2.0.12

- LC-85 apply feedback

- LC-60 apply feedback

- LC-85 resolve migration conflicts

### Chores:

- rename directory ([#78](https://github.com/Selleo/mentingo/issues/78))

- updated selects with options across admin ([#63](https://github.com/Selleo/mentingo/issues/63))

- added readme for adminjs ([#53](https://github.com/Selleo/mentingo/issues/53))

- drizzle schema feedback ([#47](https://github.com/Selleo/mentingo/issues/47))

- update pull request template with guidelines and checklist

- update API endpoints and set global prefix

- rebase with main

- add TODO for swapping handleDelete with useDeleteLessonItem

- add TODO comments for database connection in multiple files

- remove [@vidstack](https://github.com/vidstack)/react

- change db url to env in drizzle config ([#23](https://github.com/Selleo/mentingo/issues/23))

- update .gitignore to include /test-results

- update database schema and migrations for first_name and last_name

- clean up Landing page

- remove unused code and files

- update test script for vitest command in package.json

- update ignore pattern for "ui/" directory

- update eslint configuration for ignoring UI files

- update ignore pattern for "ui" subdirectories

- update eslint ignore list and no-unused-vars rule

- update package.json, .husky/pre-push, pnpm-lock.yaml, and .github/workflows/ci.yml

- update lockfile

- fix eslint issues in web app

- LC-73 Update with boilerplate

- LC-73 Update with boilerplate

### Code Refactoring:

- remove navigation from settings view ([#164](https://github.com/Selleo/mentingo/issues/164))

- CourseLessonsShow component appearance adjustment ([#154](https://github.com/Selleo/mentingo/issues/154))

- change Breadcrumb component position to static ([#149](https://github.com/Selleo/mentingo/issues/149))

- Production seeds adjustment ([#147](https://github.com/Selleo/mentingo/issues/147))

- validation adjustment ([#109](https://github.com/Selleo/mentingo/issues/109))

- update package.json dependencies and devDependencies ([#55](https://github.com/Selleo/mentingo/issues/55))

- apply review feedback

- apply review feedback

- Moved links to wrap the entire dropdown in LessonItemsButton.tsx.

- improve module closure in unit test creation

- update eslint ignore patterns for ui directories

### Documentation:

- Legal notice ([#132](https://github.com/Selleo/mentingo/issues/132))

### Styles:

- Added icons to the table and

- move "New" button in DataTable

- added border radius into getPreview function

- added RWD into edit form

- added button into Dialog

### Tests:

- add tests for dashboard page ([#162](https://github.com/Selleo/mentingo/issues/162))

- add afterAll hook for cleaning up test context

[Unreleased]: https://github.com/Selleo/mentingo/compare/v4.41.0...HEAD
[v4.41.0]: https://github.com/Selleo/mentingo/compare/v4.40.0...v4.41.0
[v4.40.0]: https://github.com/Selleo/mentingo/compare/v4.39.0...v4.40.0
[v4.39.0]: https://github.com/Selleo/mentingo/compare/v4.38.1...v4.39.0
[v4.38.1]: https://github.com/Selleo/mentingo/compare/v4.38.0...v4.38.1
[v4.38.0]: https://github.com/Selleo/mentingo/compare/v4.37.0...v4.38.0
[v4.37.0]: https://github.com/Selleo/mentingo/compare/v4.36.0...v4.37.0
[v4.36.0]: https://github.com/Selleo/mentingo/compare/v4.35.0...v4.36.0
[v4.35.0]: https://github.com/Selleo/mentingo/compare/v4.34.0...v4.35.0
[v4.34.0]: https://github.com/Selleo/mentingo/compare/v4.33.0...v4.34.0
[v4.33.0]: https://github.com/Selleo/mentingo/compare/v4.32.0...v4.33.0
[v4.32.0]: https://github.com/Selleo/mentingo/compare/v4.31.1...v4.32.0
[v4.31.1]: https://github.com/Selleo/mentingo/compare/v4.31.0...v4.31.1
[v4.31.0]: https://github.com/Selleo/mentingo/compare/v4.30.0...v4.31.0
[v4.30.0]: https://github.com/Selleo/mentingo/compare/v4.29.0...v4.30.0
[v4.29.0]: https://github.com/Selleo/mentingo/compare/v4.28.0...v4.29.0
[v4.28.0]: https://github.com/Selleo/mentingo/compare/v4.27.0...v4.28.0
[v4.27.0]: https://github.com/Selleo/mentingo/compare/v4.26.0...v4.27.0
[v4.26.0]: https://github.com/Selleo/mentingo/compare/v4.25.0...v4.26.0
[v4.25.0]: https://github.com/Selleo/mentingo/compare/v4.24.0...v4.25.0
[v4.24.0]: https://github.com/Selleo/mentingo/compare/v4.23.0...v4.24.0
[v4.23.0]: https://github.com/Selleo/mentingo/compare/v4.22.0...v4.23.0
[v4.22.0]: https://github.com/Selleo/mentingo/compare/v4.21.0...v4.22.0
[v4.21.0]: https://github.com/Selleo/mentingo/compare/v4.20.1...v4.21.0
[v4.20.1]: https://github.com/Selleo/mentingo/compare/v4.20.0...v4.20.1
[v4.20.0]: https://github.com/Selleo/mentingo/compare/v4.19.1...v4.20.0
[v4.19.1]: https://github.com/Selleo/mentingo/compare/v4.19.0...v4.19.1
[v4.19.0]: https://github.com/Selleo/mentingo/compare/v4.18.0...v4.19.0
[v4.18.0]: https://github.com/Selleo/mentingo/compare/v4.17.1...v4.18.0
[v4.17.1]: https://github.com/Selleo/mentingo/compare/v4.17.0...v4.17.1
[v4.17.0]: https://github.com/Selleo/mentingo/compare/v4.16.0...v4.17.0
[v4.16.0]: https://github.com/Selleo/mentingo/compare/v4.15.0...v4.16.0
[v4.15.0]: https://github.com/Selleo/mentingo/compare/v4.14.1...v4.15.0
[v4.14.1]: https://github.com/Selleo/mentingo/compare/v4.14.0...v4.14.1
[v4.14.0]: https://github.com/Selleo/mentingo/compare/v4.13.0...v4.14.0
[v4.13.0]: https://github.com/Selleo/mentingo/compare/v4.12.1...v4.13.0
[v4.12.1]: https://github.com/Selleo/mentingo/compare/v4.12.0...v4.12.1
[v4.12.0]: https://github.com/Selleo/mentingo/compare/v4.11.0...v4.12.0
[v4.11.0]: https://github.com/Selleo/mentingo/compare/v4.10.0...v4.11.0
[v4.10.0]: https://github.com/Selleo/mentingo/compare/v4.9.0...v4.10.0
[v4.9.0]: https://github.com/Selleo/mentingo/compare/v4.8.0...v4.9.0
[v4.8.0]: https://github.com/Selleo/mentingo/compare/v4.7.0...v4.8.0
[v4.7.0]: https://github.com/Selleo/mentingo/compare/v4.6.1...v4.7.0
[v4.6.1]: https://github.com/Selleo/mentingo/compare/v4.6.0...v4.6.1
[v4.6.0]: https://github.com/Selleo/mentingo/compare/v4.5.1...v4.6.0
[v4.5.1]: https://github.com/Selleo/mentingo/compare/v4.5.0...v4.5.1
[v4.5.0]: https://github.com/Selleo/mentingo/compare/v4.4.0...v4.5.0
[v4.4.0]: https://github.com/Selleo/mentingo/compare/v4.3.0...v4.4.0
[v4.3.0]: https://github.com/Selleo/mentingo/compare/v4.2.0...v4.3.0
[v4.2.0]: https://github.com/Selleo/mentingo/compare/v4.1.0...v4.2.0
[v4.1.0]: https://github.com/Selleo/mentingo/compare/v4.0.0...v4.1.0
[v4.0.0]: https://github.com/Selleo/mentingo/compare/v3.26.0...v4.0.0
[v3.26.0]: https://github.com/Selleo/mentingo/compare/v3.25.0...v3.26.0
[v3.25.0]: https://github.com/Selleo/mentingo/compare/v3.24.0...v3.25.0
[v3.24.0]: https://github.com/Selleo/mentingo/compare/v3.23.0...v3.24.0
[v3.23.0]: https://github.com/Selleo/mentingo/compare/v3.22.0...v3.23.0
[v3.22.0]: https://github.com/Selleo/mentingo/compare/v3.21.0...v3.22.0
[v3.21.0]: https://github.com/Selleo/mentingo/compare/v3.20.0...v3.21.0
[v3.20.0]: https://github.com/Selleo/mentingo/compare/v3.19.1...v3.20.0
[v3.19.1]: https://github.com/Selleo/mentingo/compare/v3.19.0...v3.19.1
[v3.19.0]: https://github.com/Selleo/mentingo/compare/v3.18.0...v3.19.0
[v3.18.0]: https://github.com/Selleo/mentingo/compare/v3.17.0...v3.18.0
[v3.17.0]: https://github.com/Selleo/mentingo/compare/v3.16.0...v3.17.0
[v3.16.0]: https://github.com/Selleo/mentingo/compare/v3.15.0...v3.16.0
[v3.15.0]: https://github.com/Selleo/mentingo/compare/v3.14.1...v3.15.0
[v3.14.1]: https://github.com/Selleo/mentingo/compare/v3.14.0...v3.14.1
[v3.14.0]: https://github.com/Selleo/mentingo/compare/v3.13.0...v3.14.0
[v3.13.0]: https://github.com/Selleo/mentingo/compare/v3.12.0...v3.13.0
[v3.12.0]: https://github.com/Selleo/mentingo/compare/v3.11.0...v3.12.0
[v3.11.0]: https://github.com/Selleo/mentingo/compare/v3.10.0...v3.11.0
[v3.10.0]: https://github.com/Selleo/mentingo/compare/v3.8.2...v3.10.0
[v3.8.2]: https://github.com/Selleo/mentingo/compare/v3.8.1...v3.8.2
[v3.8.1]: https://github.com/Selleo/mentingo/compare/v3.9.0...v3.8.1
[v3.9.0]: https://github.com/Selleo/mentingo/compare/v3.8.0...v3.9.0
[v3.8.0]: https://github.com/Selleo/mentingo/compare/v3.7.0...v3.8.0
[v3.7.0]: https://github.com/Selleo/mentingo/compare/v3.6.0...v3.7.0
[v3.6.0]: https://github.com/Selleo/mentingo/compare/v3.5.0...v3.6.0
[v3.5.0]: https://github.com/Selleo/mentingo/compare/v3.4.0...v3.5.0
[v3.4.0]: https://github.com/Selleo/mentingo/compare/v3.3.0...v3.4.0
[v3.3.0]: https://github.com/Selleo/mentingo/compare/v3.2.1...v3.3.0
[v3.2.1]: https://github.com/Selleo/mentingo/compare/v3.2.0...v3.2.1
[v3.2.0]: https://github.com/Selleo/mentingo/compare/v3.1.0...v3.2.0
[v3.1.0]: https://github.com/Selleo/mentingo/compare/v3.0.6...v3.1.0
[v3.0.6]: https://github.com/Selleo/mentingo/compare/v3.0.5...v3.0.6
[v3.0.5]: https://github.com/Selleo/mentingo/compare/v3.0.4...v3.0.5
[v3.0.4]: https://github.com/Selleo/mentingo/compare/v3.0.3...v3.0.4
[v3.0.3]: https://github.com/Selleo/mentingo/compare/v3.0.2...v3.0.3
[v3.0.2]: https://github.com/Selleo/mentingo/compare/v3.0.1...v3.0.2
[v3.0.1]: https://github.com/Selleo/mentingo/compare/v3.0.0...v3.0.1
[v3.0.0]: https://github.com/Selleo/mentingo/compare/v2.2.3...v3.0.0
[v2.2.3]: https://github.com/Selleo/mentingo/compare/v2.2.2...v2.2.3
[v2.2.2]: https://github.com/Selleo/mentingo/compare/v2.2.1...v2.2.2
[v2.2.1]: https://github.com/Selleo/mentingo/compare/v2.2.0...v2.2.1
[v2.2.0]: https://github.com/Selleo/mentingo/compare/v2.1.2...v2.2.0
[v2.1.2]: https://github.com/Selleo/mentingo/compare/v2.1.1...v2.1.2
[v2.1.1]: https://github.com/Selleo/mentingo/compare/v2.1.0...v2.1.1
[v2.1.0]: https://github.com/Selleo/mentingo/compare/v2.0.0...v2.1.0
[v2.0.0]: https://github.com/Selleo/mentingo/compare/v1.1.1...v2.0.0
[v1.1.1]: https://github.com/Selleo/mentingo/compare/v1.1.0...v1.1.1
[v1.1.0]: https://github.com/Selleo/mentingo/compare/v1.0.0...v1.1.0
