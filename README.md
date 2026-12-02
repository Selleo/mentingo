<a name="readme-top"></a>

<p align="center">
  <img src="docs/assets/mentingo-banner.jpg" alt="Mentingo - open-source AI-native LMS with AI Mentor role-play" />
</p>

<p align="center">
  <strong>Self-hosted alternative to Moodle &amp; Docebo with an AI Mentor, voice role-play and AI course generation.</strong><br/>
  Turn company knowledge into training. Let employees practise real conversations with AI. Score every attempt automatically.
</p>

<p align="center">
  <a href="https://github.com/Selleo/mentingo/blob/main/LICENSE"><img alt="License: MIT" src="https://img.shields.io/badge/License-MIT-green.svg" /></a>
  <a href="https://github.com/Selleo/mentingo/releases"><img alt="Latest release" src="https://img.shields.io/github/v/release/Selleo/mentingo" /></a>
  <a href="https://github.com/Selleo/mentingo/stargazers"><img alt="Stars" src="https://img.shields.io/github/stars/Selleo/mentingo?style=flat" /></a>
  <a href="https://github.com/Selleo/mentingo/actions"><img alt="CI" src="https://img.shields.io/github/actions/workflow/status/Selleo/mentingo/e2e.yml?label=CI" /></a>
  <a href="https://github.com/Selleo/mentingo/discussions"><img alt="Discussions" src="https://img.shields.io/github/discussions/Selleo/mentingo" /></a>
  <a href="https://aws.amazon.com/marketplace/pp/prodview-dgkpxqyvmyxbw"><img alt="Available on AWS Marketplace" src="https://img.shields.io/badge/AWS%20Marketplace-one--click%20deploy-FF9900?logo=amazonaws&logoColor=white" /></a>
</p>

<p align="center">
  <a href="https://demo.mentingo.com"><strong>Live demo</strong></a> ·
  <a href="#quick-start">Quick start</a> ·
  <a href="#deploy-on-aws">Deploy on AWS</a> ·
  <a href="docs/">Docs</a> ·
  <a href="#features">Features</a> ·
  <a href="#how-mentingo-compares">Compare</a> ·
  <a href="#commercial-support">Commercial support</a>
</p>

<br />

## See it in action

<!-- Replace with a 20-30 second GIF of a full voice role-play: start, conversation, end, score and feedback. -->
<p align="center">
  <img src="docs/assets/feature-ai-mentor.png" alt="Mentingo AI Mentor running a role-play conversation with a learner" />
</p>

## Practise a difficult conversation with AI. Get scored. Improve. Repeat.

1. **Pick a scenario.** A content creator describes the situation, the persona the AI should play and what a good outcome looks like.
2. **Talk it through.** The learner speaks (or types) with the AI Mentor in real time - it stays in character and pushes back like a real counterpart.
3. **Get scored.** When the conversation ends, an AI judge scores the attempt against the creator's criteria.
4. **Improve and retry.** The learner gets concrete feedback on what went well and what to change, then practises again.

Scenarios teams build with it:

- **Sales negotiation** - handle a price objection from a sceptical buyer.
- **Performance review** - give difficult feedback to an underperforming employee.
- **Compliance inspection** - answer an auditor's questions under pressure.
- **Customer complaint** - calm an angry customer and resolve the issue.

<br />

## Why Mentingo

<table>
  <tr>
    <td width="220"><img src="docs/assets/icons/sparkles.svg" width="18" height="18" align="absmiddle" alt="" />&nbsp;&nbsp;<strong>AI&nbsp;at&nbsp;the&nbsp;core</strong></td>
    <td>AI Mentor, voice role-play, automatic grading and AI course generation work together as one training loop - not bolted onto a classic LMS.</td>
  </tr>
  <tr>
    <td width="220"><img src="docs/assets/icons/server.svg" width="18" height="18" align="absmiddle" alt="" />&nbsp;&nbsp;<strong>Your&nbsp;infrastructure</strong></td>
    <td>Self-host it, or deploy it in your own AWS account from the Marketplace. Learner records never leave your organisation.</td>
  </tr>
  <tr>
    <td width="220"><img src="docs/assets/icons/key-round.svg" width="18" height="18" align="absmiddle" alt="" />&nbsp;&nbsp;<strong>Bring&nbsp;your&nbsp;own&nbsp;AI</strong></td>
    <td>Your OpenAI-compatible key or a self-hosted/local LLM - no vendor lock-in for prompts or learner data.</td>
  </tr>
  <tr>
    <td width="220"><img src="docs/assets/icons/scale.svg" width="18" height="18" align="absmiddle" alt="" />&nbsp;&nbsp;<strong>MIT&nbsp;licence</strong></td>
    <td>Modify, white-label and resell it without a copyleft obligation or a per-seat fee.</td>
  </tr>
  <tr>
    <td width="220"><img src="docs/assets/icons/layers.svg" width="18" height="18" align="absmiddle" alt="" />&nbsp;&nbsp;<strong>Many&nbsp;organisations</strong></td>
    <td>Multi-tenancy enforced with PostgreSQL Row-Level Security, with per-tenant domains and branding.</td>
  </tr>
  <tr>
    <td width="220"><img src="docs/assets/icons/graduation-cap.svg" width="18" height="18" align="absmiddle" alt="" />&nbsp;&nbsp;<strong>Complete&nbsp;LMS</strong></td>
    <td>SCORM import/export, learning paths, recertification, SSO, gamification, analytics and live training sessions.</td>
  </tr>
</table>

<br />

## Who is it for

<table>
  <tr>
    <td width="33%" align="center" valign="top">
      <br />
      <img src="docs/assets/icons/building-2.svg" width="32" height="32" alt="" />
      <h3>Enterprise L&amp;D and HR</h3>
      <p>Onboarding, product and mandatory training for hundreds or thousands of employees - one platform instead of ten tools, with proof on demand of who was trained and when.</p>
    </td>
    <td width="33%" align="center" valign="top">
      <br />
      <img src="docs/assets/icons/shield-check.svg" width="32" height="32" alt="" />
      <h3>Compliance and risk</h3>
      <p>Recurring, evidenced training (cyber security, safety, regulatory) with learner data kept in a jurisdiction and an infrastructure you control.</p>
    </td>
    <td width="33%" align="center" valign="top">
      <br />
      <img src="docs/assets/icons/code-xml.svg" width="32" height="32" alt="" />
      <h3>Product and engineering</h3>
      <p>Building an EdTech or HRTech product, or embedding training into your platform. MIT licence, typed OpenAPI client, multi-tenancy and white-labelling are in the box.</p>
    </td>
  </tr>
</table>

<br />

## Product tour

<table>
  <tr>
    <td width="50%" valign="middle">

### <img src="docs/assets/icons/layout-dashboard.svg" width="20" height="20" align="absmiddle" alt="" /> Admin dashboard

Deadlines at risk, upcoming live training, a to-do list and AI Mentor practice - everything an L&amp;D admin needs on one screen.

</td>
    <td width="50%" valign="middle">
      <img src="docs/assets/feature-admin.png" alt="Admin dashboard with calendar, deadline risks and AI Mentor practice" />
    </td>

  </tr>
  <tr>
    <td width="50%" valign="middle">
      <img src="docs/assets/feature-course-catalog.png" alt="Course catalog with continue-learning and top courses" />
    </td>
    <td width="50%" valign="middle">

### <img src="docs/assets/icons/library.svg" width="20" height="20" align="absmiddle" alt="" /> Course catalog

Continue learning, top courses and one click into any course - a catalog people open voluntarily.

</td>

  </tr>
  <tr>
    <td width="50%" valign="middle">

### <img src="docs/assets/icons/book-open.svg" width="20" height="20" align="absmiddle" alt="" /> Lesson view

Distraction-free lessons with video, rich content and a clear outline of what comes next.

</td>
    <td width="50%" valign="middle">
      <img src="docs/assets/feature-lesson.png" alt="Lesson view with video content" />
    </td>

  </tr>
  <tr>
    <td width="50%" valign="middle">
      <img src="docs/assets/feature-quiz.png" alt="Scenario-based quiz question" />
    </td>
    <td width="50%" valign="middle">

### <img src="docs/assets/icons/list-checks.svg" width="20" height="20" align="absmiddle" alt="" /> Assessment engine

Scenario-based questions, matching, fill-in-the-blanks and timed quizzes - testing judgement, not just recall.

</td>

  </tr>
  <tr>
    <td width="50%" valign="middle">

### <img src="docs/assets/icons/award.svg" width="20" height="20" align="absmiddle" alt="" /> Recertification

Certificates with signatures and validity periods, so mandatory training renews itself on schedule.

</td>
    <td width="50%" valign="middle">
      <img src="docs/assets/feature-certificate.png" alt="Certificate settings with signature and validity period" />
    </td>

  </tr>
</table>

<br />

## Quick start

Runs locally on macOS, Linux or Windows. Full guide: [docs/development-setup.md](docs/development-setup.md). Environment variable reference: [docs/configuration.md](docs/configuration.md).

**Prerequisites:** Node.js >= 24.22 (see `.tool-versions`), pnpm 10, Docker + Docker Compose, [Caddy](https://caddyserver.com/) 2.8.4.

```bash
git clone https://github.com/Selleo/mentingo.git
cd mentingo
pnpm setup:unix    # Windows: pnpm setup:win
pnpm dev
```

`setup` verifies tooling, configures HTTPS via Caddy, installs dependencies, writes `.env` files, starts the Docker services (PostgreSQL + pgvector, Redis, MinIO, Mailhog), runs migrations and seeds a three-tenant demo environment.

Then open **https://tenant1.lms.localhost** and sign in:

| Role            | Email                                | Password   |
| --------------- | ------------------------------------ | ---------- |
| Admin           | `admin+tenant1@example.com`          | `password` |
| Content creator | `contentcreator+tenant1@example.com` | `password` |
| Learner         | `student+tenant1@example.com`        | `password` |

API and Swagger docs: `https://tenant1.lms.localhost/api` · Mail catcher: `https://mailbox.lms.localhost`

Deploying to a server: [docs/deployment.md](docs/deployment.md) (worked example on Hetzner Cloud + AWS Route 53/ECR).

### Deploy on AWS

Do not want to build anything? Mentingo is listed on the [AWS Marketplace](https://aws.amazon.com/marketplace/pp/prodview-dgkpxqyvmyxbw) as a container image with a CloudFormation template that provisions ECS, RDS and ElastiCache for you.

- **No software charge.** The listing is free with no end date - you pay only for the AWS resources the stack creates.
- **Runs in your own AWS account**, in the region you choose. Learner data never leaves it.
- Subscribe, launch the stack, point a domain at it.

<!-- ETAP 5: listing na Marketplace stoi na v4.9.0, repo jest na v4.18.0 - zaktualizować obraz kontenera przed promowaniem tego linku -->

---

## At a glance

|                      |                                                                                                                                                                                                                                       |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Licence**          | MIT - modify, white-label and resell, no copyleft obligation                                                                                                                                                                          |
| **Hosting**          | Self-hosted on your own infrastructure, one-click CloudFormation deployment from [AWS Marketplace](https://aws.amazon.com/marketplace/pp/prodview-dgkpxqyvmyxbw), or managed by [Selleo](https://selleo.com/lms-software-development) |
| **Cost model**       | Self-hosted: no licence fee, you pay only for infrastructure. Managed: flat tiered subscription, not per-seat metering                                                                                                                |
| **Backend**          | NestJS 10 · TypeScript · Drizzle ORM · PostgreSQL 16 + pgvector · Redis · BullMQ · Socket.IO                                                                                                                                          |
| **Frontend**         | Remix (Vite SPA) · React · Radix UI · TanStack Query/Table · Recharts                                                                                                                                                                 |
| **AI**               | Vercel AI SDK + OpenAI · LangChain · pgvector retrieval · LiveKit real-time voice · Langfuse tracing                                                                                                                                  |
| **Authentication**   | Microsoft 365, Google Workspace and Slack OAuth 2.0 SSO · email/password · TOTP two-factor                                                                                                                                            |
| **Multi-tenancy**    | PostgreSQL Row-Level Security with a least-privilege runtime role, per-tenant domains                                                                                                                                                 |
| **Interoperability** | SCORM 1.2 import and export · OpenAPI/Swagger with a generated typed client · CSV and XLSX bulk import/export · native cross-tenant course export/import                                                                              |
| **Storage & media**  | Any S3-compatible object storage (MinIO, AWS S3, Hetzner) · Bunny Stream video with signed URLs                                                                                                                                       |
| **Payments**         | Stripe (optional - for selling courses)                                                                                                                                                                                               |
| **UI languages**     | English, Polish, German, Spanish, French, Czech                                                                                                                                                                                       |
| **Runtime**          | Node.js >= 24.22, pnpm 10                                                                                                                                                                                                             |
| **Latest release**   | see [CHANGELOG.md](CHANGELOG.md) and [Releases](https://github.com/Selleo/mentingo/releases)                                                                                                                                          |

---

## Features

### AI-powered training

- **Practise conversations instead of watching slides.** A voice and chat AI mentor runs real-time role-play for sales, compliance and customer-support scenarios, and scores the attempt automatically.
- **Turn the documents you already have into a course.** AI Course Autopilot converts knowledge bases, policies and internal documentation into structured, interactive courses in minutes, with a reviewable draft before anything goes live.
- **Grade open-ended answers without an L&D queue - but keep a human in the loop.** Behavioural and problem-solving tasks are scored automatically; a dedicated reviewer role can check or override any AI-graded open answer before it counts.
- **An AI assistant built into the platform.** A permission-aware assistant with persistent conversations and hybrid search finds answers across courses, articles and uploaded documents - scoped to what the asking user is actually allowed to see.
- **Not locked into one AI vendor.** Bring your own OpenAI-compatible key, or point Mentingo at a self-hosted/local LLM provider - keep prompts and learner data off third-party AI infrastructure entirely if your policy requires it.
- **Keep the AI accountable.** Every model call - mentor, course generation and MCP tool calls alike - is traced with Langfuse, so you can inspect cost, latency and what the mentor actually said.

### Use Mentingo tools from your AI assistant

Connect Claude Code, Codex CLI, or another compatible MCP client to Mentingo. Standard connections use `account:access` with explicit consent and your account's current permissions. Clients can omit scopes; Mentingo presents account access for approval. Use granular scopes below only when you want to cap a connection deliberately.

```sh
claude mcp add --transport http mentingo https://<tenant-host>/api/mcp
codex mcp add mentingo --url https://<tenant-host>/api/mcp
```

In Claude Code, run `/mcp` and select Mentingo. For Codex, run `codex mcp login mentingo`. Sign in and approve access; no manual scope selection is needed for a standard connection. `account:access` and `student:read` are exclusive and cannot be mixed with granular caps.

| Workflow                                             | Example scopes                                           |
| ---------------------------------------------------- | -------------------------------------------------------- |
| Course authoring with existing categories and search | `courses:read courses:write categories:read search:read` |
| Knowledge article authoring                          | `articles:read articles:write`                           |
| News authoring                                       | `news:read news:write`                                   |
| Learner assistant                                    | `student:read`                                           |

Add `files:write` when authoring needs uploads, and request other domain scopes only when needed. Write scopes do not automatically grant read access. Management read scopes can expose drafts and authoring details; `student:read` instead exposes limited learner search and list/get tools and cannot be combined with other scopes.

Existing `authoring` and `search` grants retain their current access until reconnect, subject to normal expiry, revocation and account permissions. Changing scopes requires fresh consent. Follow the [MCP guide](docs/mcp.md#connection-access-and-optional-scope-caps) for the full scope list, client setup and learner restrictions.

### Enterprise and white-label readiness

- **Ship it as your own product.** Custom domains, logos, colours and styles - no Mentingo branding required anywhere in the learner experience.
- **One deployment, many organisations.** Multi-tenancy is enforced in PostgreSQL with Row-Level Security, not only in application code - fit for holding structures, group companies and B2B training vendors.
- **Turn infrastructure on without a developer.** A central admin hub enables corporate SSO (Microsoft 365, Google Workspace, Slack) and your AI provider key from the UI.

### Corporate L&D and engagement

- **Mirror the org chart you actually have.** Departments, branches and teams as groups, with course access inherited automatically.
- **Mandatory training that renews itself.** Set expiry intervals for compliance, safety or cyber-security courses; re-enrolment and reminder schedules run on their own.
- **An interface people open voluntarily.** A clean, consumer-grade UI built for completion rates, not for admin convenience.
- **Assess more than recall.** Behavioural scenarios, short and long-form text analysis, dynamic quizzes, matching and fill-in-the-blank questions, timed assessments and daily streaks.
- **Make completion a game, not a chore.** Points, levels, achievements and leaderboards are built in and configurable by admins - not a bolted-on plugin.
- **Train people to spot a real attack.** Built-in phishing and social-engineering simulation scenarios, scored like any other course.
- **See what training is doing.** Engagement, consistency and outcome analytics per learner, group and course, with dedicated reports, charts and Excel export.

### Structured learning programs

- **Blend self-paced and instructor-led training.** Schedule live/virtual training sessions with calendar booking alongside your e-learning, in the same platform.
- **Group courses into real programs.** Learning paths turn separate courses into a structured onboarding track, role curriculum or certification programme.
- **Track skills, not just course completions.** A competency and job-profile module maps what each role requires against what each person has actually demonstrated.

### Knowledge management and internal comms

- **One place for the material that is not a course.** Central repository for documentation, playbooks and assets.
- **Keep hybrid teams aligned.** Built-in company blog, announcements and an internal FAQ.
- **A real community, not just comments.** Course and platform-wide discussion forums with threads, reactions, @mentions and email digests - so questions get answered instead of lost in a chat window.

### Running it as a platform, not just an instance

- **Discover training across the organisation.** A content marketplace lets teams browse and preview courses - chapters, lessons and learning outcomes - before enrolling or reusing them.
- **Share one course across many tenants.** Native course export/import and cross-tenant sync, so a group company or training vendor can author once and distribute everywhere.
- **Manage many client organisations from one seat.** A super-admin support mode lets your platform team administer and - with the access it implies, used for support only - impersonate users across tenants without juggling separate logins.

---

## How Mentingo compares

|                                             | **Mentingo**                                                                      | Moodle                              | Open edX                                    | Docebo                  | TalentLMS               |
| ------------------------------------------- | --------------------------------------------------------------------------------- | ----------------------------------- | ------------------------------------------- | ----------------------- | ----------------------- |
| Licence                                     | **MIT** - permissive                                                              | GPL v3 - copyleft                   | AGPL v3 - network copyleft                  | Proprietary             | Proprietary             |
| Self-hosting                                | Yes                                                                               | Yes                                 | Yes                                         | No                      | No                      |
| One-click cloud deployment                  | Yes - AWS Marketplace (CloudFormation: ECS, RDS, ElastiCache), no software charge | Partner hosting                     | Third-party providers                       | Vendor SaaS only        | Vendor SaaS only        |
| White-label and resell                      | Yes, no obligation to publish your changes                                        | Yes, derivatives stay GPL           | Yes, but a hosted fork must disclose source | Branding only, per plan | Branding only, per plan |
| Cost model                                  | Self-host: infrastructure only. Managed: flat tiers                               | Free licence, paid hosting/partners | Free licence, significant DevOps cost       | Per-user subscription   | Per-user subscription   |
| Built-in AI mentor (voice + chat role-play) | Yes                                                                               | Via third-party plugins             | Via extensions                              | Yes, vendor-controlled  | Limited                 |
| AI provider                                 | Bring your own key                                                                | n/a                                 | n/a                                         | Vendor-controlled       | Vendor-controlled       |
| Multi-tenancy                               | Yes - PostgreSQL Row-Level Security                                               | Separate instances or plugins       | Yes, operationally complex                  | Vendor-managed          | Vendor-managed          |
| Corporate SSO                               | Microsoft 365, Google Workspace, Slack                                            | Plugins                             | Yes                                         | Yes                     | Yes                     |
| Stack                                       | TypeScript (NestJS + React/Remix)                                                 | PHP                                 | Python/Django                               | n/a                     | n/a                     |
| Time to a running instance                  | One setup script locally, or a CloudFormation stack from AWS Marketplace          | Moderate                            | High (Tutor + DevOps)                       | n/a                     | n/a                     |

Licences verified from each project's `LICENSE` file in September 2026. Commercial pricing and feature tiers change - check the vendors' current pricing pages before making a decision.

**Choose Mentingo if** you want a modern, AI-first LMS you can host yourself, brand as your own and extend in TypeScript, without a per-seat licence and without a copyleft obligation.

**Choose something else if** you need a decades-old plugin ecosystem for academic teaching (Moodle), MOOC-scale public course delivery (Open edX), or a fully managed enterprise suite and you are comfortable with per-user pricing (Docebo, TalentLMS).

---

## Architecture

Component diagram, multi-tenancy model and how the AI mentor pipeline fits together: [docs/architecture.md](docs/architecture.md). Environment variable reference: [docs/configuration.md](docs/configuration.md).

<!-- ETAP 3: diagram (Mermaid) - web/API/worker, Postgres+pgvector, Redis, S3, provider AI, LiveKit -->

**Apps**

| App                  | What it is                                                                              |
| -------------------- | --------------------------------------------------------------------------------------- |
| `apps/api`           | NestJS API - domain logic, auth, AI orchestration, background jobs (BullMQ), WebSockets |
| `apps/web`           | Remix single-page app (Vite) - learner, content-creator and admin interfaces            |
| `apps/reverse-proxy` | Caddy config providing local domains and HTTPS in development                           |

**Packages**

| Package                                          | What it is                                               |
| ------------------------------------------------ | -------------------------------------------------------- |
| `@repo/shared`                                   | Types and helpers shared by API and web                  |
| `@repo/prompts`                                  | Versioned AI prompt sources and generation               |
| `@repo/scorm-export-generator`                   | Node-side SCORM 1.2 export package generator             |
| `@repo/scorm-export-runtime`                     | Standalone browser runtime for exported SCORM packages   |
| `@repo/email-templates`                          | Transactional email templates                            |
| `@mentingo/performance-tests`                    | k6 suite - load, stress, spike, soak and mixed scenarios |
| `@repo/eslint-config`, `@repo/typescript-config` | Shared tooling configuration                             |

**What it costs to run**

<!-- ETAP 3 (DevOps): podać realny footprint zmierzony k6, np. "500 aktywnych użytkowników = 4 vCPU / 8 GB RAM / 50 GB SSD, ~40 EUR/mies. na Hetznerze".
     To jest liczba, której nie podaje żaden konkurencyjny projekt open source - warto ją mieć. -->

The repository ships a k6 performance suite (`pnpm perf:load`, `perf:stress`, `perf:spike`, `perf:soak`) so you can size your own deployment before committing to it.

---

## Security & compliance

Mentingo is built for training that has to be evidenced to an auditor, not only delivered.

**Tenant and data isolation**

- Multi-tenancy enforced at the database level with PostgreSQL Row-Level Security.
- The application connects with a least-privilege runtime role; schema migrations use a separate administrative role.
- Each tenant is served on its own origin, with CORS restricted per tenant.

**Authentication and access**

- Corporate SSO over OAuth 2.0: Microsoft 365 (incl. Microsoft Graph), Google Workspace, Slack.
- Email and password with bcrypt hashing, JWT access and refresh tokens.
- Time-based one-time password (TOTP) two-factor authentication.
- Role-based access: admin, content creator, learner; group-based course access inheritance.
- API rate limiting and request throttling.

**Data handling**

- Self-hosted: learner data stays in your database, your object storage and your region. You choose the cloud and the jurisdiction - an EU-only deployment is a configuration choice, not a paid tier.
- Files are served through pre-signed, expiring URLs; video through Bunny Stream signed tokens.
- An application master key is required to run the platform and is used to protect sensitive stored values.
- **AI: bring your own key, or your own model.** You configure the AI provider and its API key - including a self-hosted/local LLM provider. No prompt or learner content is routed through Selleo infrastructure in a self-hosted deployment.

**Evidence and observability**

- Recurring recertification with expiry dates, automated re-enrolment and notification schedules.
- Per-learner completion and engagement records, exportable to CSV/XLSX, with dedicated reports and charts on course activity and popularity.
- A reviewer role can check or override AI-graded open answers, so sensitive assessments keep a documented human sign-off.
- Signed, downloadable certificates with an ID for verification and optional LinkedIn export - evidence the learner can show, and you can audit.
- Application monitoring with Sentry and OpenTelemetry; every AI call and MCP tool call traced in Langfuse.

**Interoperability**

- SCORM 1.2 import and export, so content can move both into and out of Mentingo without re-authoring - and your organisation is never locked in.
- Native course export/import and cross-tenant sync, for groups running more than one Mentingo-backed brand or instance.

<!-- ETAP 3 - do potwierdzenia przez zespół, NIE publikować bez weryfikacji:
     ISO 27001 (certyfikat Selleo czy tylko zgodność procesów?), WCAG 2.1 AA (audyt dostępności),
     wzór DPA/RODO, pentest, xAPI/LTI, mapowanie na NIS-2 / art. 8e KSC, retencja i usuwanie danych. -->

Found a vulnerability? Please read [SECURITY.md](SECURITY.md) - do not open a public issue.

---

## Extending and integrating

- **Typed API client.** The API is documented with OpenAPI/Swagger at `/api`; `pnpm generate:client` regenerates the typed client used by the web app - and by anything else you build.
- **Bulk operations.** Import and export users and results as CSV or XLSX.
- **Integration origins.** A dedicated CORS allow-list (`INTEGRATION_CORS_ORIGINS`) for embedding Mentingo endpoints in your own products.
- **Your own AI provider.** Model and key are configuration, not a fork - a self-hosted/local LLM included.
- **Content portability across instances.** Native course export/import and cross-tenant sync, so a course built in one tenant can be rolled out to others without rebuilding it.
- **White-label.** Domains, logo, colours and styles per tenant.
- **Localisation.** Six UI languages shipped; translations live in `apps/web/app/locales/<lang>/translation.json` - adding one is a pull request, not a licence upgrade.

Contributions welcome - see [CONTRIBUTING.md](CONTRIBUTING.md) and the [Discussions](https://github.com/Selleo/mentingo/discussions) board.

---

## FAQ

### What is Mentingo?

Mentingo is an open-source, self-hosted learning management system (LMS) with a built-in AI mentor. It is built for corporate learning and development - employee onboarding, product and sales enablement, and mandatory compliance training - rather than for academic course delivery.

### Is Mentingo really free?

The software is free under the MIT licence. You can run it, modify it, rebrand it and even resell it without paying a licence fee. What you pay for is the infrastructure you run it on, and optionally a managed hosting or implementation contract with Selleo.

### Can I self-host Mentingo?

Yes - self-hosting is the default. You need Node.js 24.22 or newer, PostgreSQL 16 with the pgvector extension, Redis and any S3-compatible object storage. [docs/deployment.md](docs/deployment.md) walks through a production deployment on Hetzner Cloud with AWS for DNS and container registry, but nothing ties the platform to those providers.

### Can I run Mentingo without setting up servers myself?

Yes, in two ways. Mentingo is listed on the [AWS Marketplace](https://aws.amazon.com/marketplace/pp/prodview-dgkpxqyvmyxbw) as a container image with a CloudFormation template that provisions ECS, RDS and ElastiCache in your own AWS account - the listing itself is free of charge, you pay only for the AWS resources, and it lands on your existing AWS bill instead of going through a new vendor procurement cycle. Alternatively, Selleo will host and operate Mentingo for you on a flat tiered subscription.

### How is Mentingo different from Moodle?

Moodle is a mature, plugin-driven platform designed for education, licensed under GPL v3 and written in PHP. Mentingo is a TypeScript platform designed for corporate L&D, licensed under MIT, with an AI mentor, multi-tenancy and white-labelling in the core rather than in plugins. If you need a large academic plugin ecosystem, choose Moodle. If you need a modern, brandable corporate training platform you can extend yourself, choose Mentingo.

### Is Mentingo a free alternative to Docebo?

It covers the same job - corporate training, compliance and analytics with AI support - without a per-user subscription and without giving up control of your data. The trade-off is that you operate it yourself, or pay someone to operate it for you. Docebo is a managed suite with a longer feature list and a matching bill.

### Does Mentingo support SCORM?

Yes, both ways. Mentingo can import existing SCORM 1.2 packages as courses, and export courses it built as SCORM 1.2 packages for another LMS - so migrating in or out is never a rewrite.

### Which AI provider does Mentingo use, and where does my data go?

You configure the provider and supply your own API key - OpenAI is supported out of the box through the Vercel AI SDK, and a self-hosted/local LLM provider is also supported if you need to keep inference entirely off third-party infrastructure. In a self-hosted deployment, prompts and learner content go from your server to the provider you chose and nowhere else; nothing is routed through Selleo. Every model call is traced locally with Langfuse, so you can audit what the mentor said, what it cost and how long it took.

### Can I use Mentingo for compliance and mandatory training?

Yes. Courses can be given expiry intervals with automated re-enrolment and reminder schedules, completion records are kept per learner and exportable, and each tenant's data is isolated at the database level with PostgreSQL Row-Level Security. Built-in phishing and social-engineering simulation scenarios cover the security-awareness side specifically. Whether this satisfies a specific regulation is a question for your compliance team and your deployment, not for the software alone.

### Does Mentingo support single sign-on?

Yes - OAuth 2.0 with Microsoft 365 (including Microsoft Entra), Google Workspace and Slack, plus email and password with TOTP two-factor authentication.

### Can one installation serve several companies or brands?

Yes. Multi-tenancy is built in and enforced in PostgreSQL with Row-Level Security, with per-tenant domains and branding. Native course export/import and cross-tenant sync let a holding company, group of brands or B2B training vendor author a course once and roll it out to every tenant instead of rebuilding it per instance.

### Can I run instructor-led or blended training, not just e-learning?

Yes. Live training sessions can be scheduled with calendar booking alongside self-paced courses, and learning paths group related courses into a structured onboarding track or role curriculum - so a programme isn't limited to one course at a time.

### Does Mentingo track skills and competencies, not just course completions?

Yes, through an optional competencies module that maps the skills a job profile requires against what each person has actually demonstrated - useful for skills-gap analysis and role-based development plans, beyond a simple list of finished courses.

### Does Mentingo have gamification?

Yes. Points, levels, achievements and leaderboards are built into the core and configurable by admins - not a third-party plugin - alongside daily streaks and course badges.

### How much does it cost to run?

<!-- ETAP 3, decyzja 6: wstawić realny footprint zmierzony pakietem k6, np.:
"A 500-active-user deployment fits comfortably on a 4 vCPU / 8 GB server with 50 GB of storage - around EUR 40 per month on Hetzner, plus object storage, video CDN and your AI provider usage."
Bez tej liczby zostaw akapit poniżej. -->

That depends on the number of active learners, how much video you serve and how heavily you use AI. The repository ships a k6 performance suite (`pnpm perf:load`, `perf:stress`, `perf:spike`, `perf:soak`) so you can size a deployment against your own numbers before committing to it.

### Can I white-label Mentingo and resell it?

Yes. The MIT licence permits commercial use, modification and redistribution, and does not require you to publish your changes. Domains, logo, colours and styles are configurable per tenant.

### What languages does the interface support?

English, Polish, German, Spanish, French and Czech. Translations live in `apps/web/app/locales/<lang>/translation.json` - adding a language is a pull request.

### Who builds and maintains Mentingo?

[Selleo](https://selleo.com), a product engineering company. Mentingo is a real product with a managed offering, not an abandoned demo repository - see [CHANGELOG.md](CHANGELOG.md) for the release history.

---

## Roadmap and releases

- Shipped changes: [CHANGELOG.md](CHANGELOG.md) · [GitHub Releases](https://github.com/Selleo/mentingo/releases)
- Planned work: [Issues](https://github.com/Selleo/mentingo/issues) <!-- ETAP 5: publiczna roadmapa (GitHub Projects) i link tutaj -->

---

## Commercial support

Mentingo is free to self-host under the MIT licence, and it is maintained by [Selleo](https://selleo.com) - a product engineering team that has been building learning platforms since 2005.

|                              |                                                                                                                                                                                                                                                                       |
| ---------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Managed hosting**          | We run Mentingo for you - infrastructure, updates, backups, monitoring. Flat tiered pricing, no per-seat metering. [Pricing](https://mentingo.com/pricing)                                                                                                            |
| **Go live in 7 days**        | Branded, configured and populated production instance in a week, using pre-built modules instead of a months-long implementation project.                                                                                                                             |
| **Custom build on top**      | Integrations with your HRIS, SSO or internal systems; new modules; a full product built on the Mentingo core.                                                                                                                                                         |
| **Two-week trial sprint**    | Work with our team for two weeks before committing to anything longer.                                                                                                                                                                                                |
| **One-click AWS deployment** | Subscribe on [AWS Marketplace](https://aws.amazon.com/marketplace/pp/prodview-dgkpxqyvmyxbw) and launch a CloudFormation stack - ECS, RDS and ElastiCache - inside your own AWS account. No software charge, no procurement cycle: it goes on your existing AWS bill. |

**[Talk to us →](https://selleo.com/lms-software-development)**

---

## Community and contributing

- [Discussions](https://github.com/Selleo/mentingo/discussions) - questions, ideas, show and tell
- [Issues](https://github.com/Selleo/mentingo/issues) - bugs and feature requests
- [CONTRIBUTING.md](CONTRIBUTING.md) - branch, commit and pull request conventions
- [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md)

If Mentingo is useful to you, a ⭐ helps other L&D and engineering teams find it.

## Licence

MIT - see [LICENSE](LICENSE). You may run, modify, white-label and resell Mentingo, including commercially, without a copyleft obligation to publish your changes.

---

<div align="center">
  <img src="https://raw.githubusercontent.com/Selleo/selleo-resources/master/public/github_footer.png" alt="Selleo" />
  <p>Built and maintained by <a href="https://selleo.com/lms-software-development">Selleo</a>.</p>
</div>
