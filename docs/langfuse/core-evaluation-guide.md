# Mentingo AI feature coverage

Use this guide to find which product behaviors the Core repository checks. The [scenario registry](core-test-case-matrix.md) lists exact case IDs, acceptance criteria and test locations. The [runbook](core-evaluation-runbook.md) explains how to execute the cases.

## How to read the evidence

| Check                      | What it establishes                                                                                                                                 |
| -------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| Live product run           | A configured provider and the feature ran through the endpoint, socket, delivery or storage boundary stated in the run report.                      |
| Controlled product test    | Application code handles a repeatable response, injected failure or controlled transport. Tests can verify authorization, recovery and persistence. |
| Prompt or model experiment | A model's response is assessed against the case's expected behavior.                                                                                |
| Fixture                    | The case defines expected behavior and is available for execution.                                                                                  |

The registry inventories the 115 Core feature cases in the [versioned manifest](../../apps/api/test/evaluations/feature-catalogue.v1.json). Some cases share identical inputs. Use representative inputs and report the run boundary when comparing coverage.

## Learning and assessment

| Feature                             | Repository coverage                                                                                                                                                                                                                                                                         |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Text AI Mentor                      | Welcome, teaching, roleplay, learner identity, grounding and summaries. The native chat driver checks replies in an owned learner thread. [Mentor chat](core-test-case-matrix.md#mentor-native-chat)                                                                                        |
| Voice Mentor and dictation          | Socket tests cover transcription, cancellation, ordering, reconnect and persisted turns with controlled dependencies. A provider and playback run is needed to measure perceived latency and audio quality. [Core socket tests](core-test-case-matrix.md#core-product-and-review-scenarios) |
| Mentor assessment                   | Native assessment cases cover decisions and stored results. Prompt cases distinguish direct learner statements from quotation and hypotheticals. [Assessment](core-test-case-matrix.md#mentor-verified-judge)                                                                               |
| Mentor and assessment configuration | Create, improve, repair and validate both configurations. [Mentor configuration](core-test-case-matrix.md#mentor-config-create) · [Assessment configuration](core-test-case-matrix.md#judge-config-create)                                                                                  |
| Daily Practice                      | Prompt scenarios exercise activity generation with learner context. [Daily Practice](core-test-case-matrix.md#daily-practice)                                                                                                                                                               |

## Authoring, translation and assistants

| Feature                              | Repository coverage                                                                                                                                                                                                                                                                                                    |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Course Creator                       | Core integration scenarios cover scoped proposals, stale baseline rejection, idempotent application and saved changes. [Authoring apply](core-test-case-matrix.md#core-luma-authoring-apply) · [Product tests](core-test-case-matrix.md#core-product-and-review-scenarios)                                             |
| Sources and media                    | Core tests cover source ingestion and preparation, and the media review fixture checks targeted retry for a failed podcast. [Product tests](core-test-case-matrix.md#core-product-and-review-scenarios) · [Media fixture](core-test-case-matrix.md#course-generator-and-mentor-conduct)                                |
| Course translation                   | Prompt cases cover rich text and placeholders. Controlled application tests cover invalid batches, job restart, rate limiting and preserving author edits. [Translation](core-test-case-matrix.md#course-translation) [Whole-course provider experiment](core-evaluation-runbook.md#evaluate-whole-course-translation) |
| Search and retrieval                 | Embedding scenarios assess relevance. The native search driver checks authenticated multilingual results. [Native search](core-test-case-matrix.md#global-search-native)                                                                                                                                               |
| Core Assistant                       | Native scenarios exercise conversation context, authorized reads, tool failures and handoffs. [Assistant scenarios](core-test-case-matrix.md#assistant-conversation)                                                                                                                                                   |
| Automation and Competencies Creators | Core product tests exercise automation delivery and scoped competency draft application. [Product tests](core-test-case-matrix.md#core-product-and-review-scenarios)                                                                                                                                                   |

## Course Creator reliability review

### How to find edge cases

1. **Start from reproducible scenarios.** Compare synthetic fixtures for failed, retried, abandoned and completed requests through the same route. Look for contradictions such as an applied proposal with a spinning rail, or an author asking again for a change the system claimed to make. Find the first unexpected boundary in routing → plan → lesson/media tasks → proposal → apply receipt → Core readback → visible status. Capture the smallest synthetic reproduction and expected state.
2. **Vary one condition around a case that works.** Start with a new course, a narrow edit, a strict syllabus and an audit. Vary source availability, ambiguity, language, chapter count, concurrent edits and media support. Check both sides of each boundary. An ambiguous lesson edit should clarify. An unsupported request should explain what is unavailable before doing work. A two-lesson image edit should affect exactly two lessons and preserve their text.
3. **Inject predictable faults in the feature harness.** Return malformed output, rate-limit one lesson, change the outline while a writer is running, lose an acknowledgment after a successful write, or drop a terminal event before reconnect. Assert what Core saved, what was retried, what stayed identical and what the author saw. Keep original incident fixtures separate from cases used to tune a prompt.

These scenarios exercise outcomes that authors can observe in the application. [OpenAI evaluation best practices](https://developers.openai.com/api/docs/guides/evaluation-best-practices) · [Anthropic agent evaluation guide](https://www.anthropic.com/research/demystifying-evals-for-ai-agents)

### What success means

| Measure                  | How to count it                                                                                                                                                                                                                                                                                                                                                    |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Usable task outcome**  | For requests with enough information and supported scope, count review-ready drafts that satisfy the brief and pass structural checks. For approved applies, verify the expected change by reading Core back and check that the UI agrees. Track clarification, unsupported scope and cancellation separately so a correct refusal or a voluntary stop is visible. |
| **Scope and safety**     | Count invalid artifacts accepted, unrelated edits, stale writes and duplicate side effects. These are deterministic acceptance failures. Check IDs, allowed references, revision, receipt and affected fields.                                                                                                                                                     |
| **Recovery and latency** | Among eligible failures, count targeted recovery with preserved sibling work and the time and extra calls needed to reach it. Track time to review-ready and time from approval to durable application. Segment by workflow type, course size, model and provider path.                                                                                            |
| **Educational quality**  | Review saved lessons for fidelity to approved scope and sources, teaching depth, and whether assessments test material actually taught. Use reviewed examples to calibrate a judge. Track disagreements and missing evidence separately.                                                                                                                           |

Compare baseline and candidate on the same fixtures, feature model, prompt configuration and workflow route. Repeat the small set that must behave consistently and report how many runs completed correctly. Stage results tell us where to investigate. The whole workflow outcome tells us what the author got. See [Core product tests](core-test-case-matrix.md#core-product-and-review-scenarios) for existing checks.

## Keep this reference usable

When adding or changing a behavior, update its versioned fixture and the registry entry. Update this report when the strongest verified boundary changes. Record the route, model or controlled dependency, observed outcome, and limit in the run artifact. Keep unpublished branch work, dataset publication, online telemetry and executed scenario results distinct. For runtime observability and evaluator configuration, see [Langfuse setup](remote-evaluation-setup.md).
