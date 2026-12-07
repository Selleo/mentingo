import { ForbiddenException, Injectable, ServiceUnavailableException } from "@nestjs/common";
import {
  hasAnyPermission,
  PERMISSIONS,
  ASSISTANT_OUTCOME_KINDS,
  ASSISTANT_RUN_ACTIVITIES,
  ASSISTANT_RUN_STATUSES,
  ASSISTANT_RUN_ERROR_CODES,
  ASSISTANT_OUTCOME_VALIDATION_CODES,
  type AssistantCreatorAction,
  type AssistantRunActivity,
} from "@repo/shared";

import {
  AiPersonReferencesService,
  personTokens,
  personTokenPattern,
} from "src/ai/person-references/ai-person-references.service";
import { AiRuntimeService } from "src/ai/services/ai-runtime.service";
import { PromptService } from "src/ai/services/prompt.service";
import { TenantBoundLanguageModel } from "src/ai/utils/tenant-bound-language-model";
import { isTenantAccessActive } from "src/common/utils/tenantAccess";
import { McpHttpService } from "src/mcp/mcp-http.service";
import { isMcpNativeFeatureCapabilities } from "src/mcp/mcp-native-read.types";
import { MCP_HELPDESK_TOOL_NAMES } from "src/mcp/mcp-self-onboarding.constants";
import { PermissionsService } from "src/permissions/permissions.service";
import { TenantDbRunnerService } from "src/storage/db/tenant-db-runner.service";

import { AssistantCreatorAccessService } from "./assistant-creator-access.service";
import {
  collectAssistantSources,
  groundAssistantText,
  selectAssistantSources,
  hasAssistantReadableContent,
} from "./assistant-links";
import {
  isOwnProfileTool,
  isSelectedPersonTool,
  projectAssistantResult,
  scopedAssistantTool,
  selectedPersonArgument,
} from "./assistant-person-tools";
import { getAssistantReadActivity } from "./assistant-progress";
import { AssistantRealtimeService } from "./assistant-realtime.service";
import { AssistantRepository } from "./assistant.repository";
import { assistantProductTutorialSearchSchema } from "./schemas/assistant-product-tutorial.schema";
import { validateAssistantOutcome } from "./workflow/assistant-outcome";

import type { AssistantRunIdentity, AssistantRunUpdate, AssistantSource } from "./assistant.types";
import type { AssistantOutcome } from "./workflow/assistant-outcome.types";
import type { LanguageModelV4 } from "@ai-sdk/provider";

@Injectable()
export class AssistantExecutionService {
  constructor(
    private readonly assistantRepository: AssistantRepository,
    private readonly mcpHttpService: McpHttpService,
    private readonly tenantDbRunnerService: TenantDbRunnerService,
    private readonly aiRuntimeService: AiRuntimeService,
    private readonly promptService: PromptService,
    private readonly assistantRealtimeService: AssistantRealtimeService,
    private readonly creatorAccess: AssistantCreatorAccessService,
    private readonly people: AiPersonReferencesService,
    private readonly permissions: PermissionsService,
  ) {}

  /** Broadcasts only checkpoints that the committed update actually wrote. */
  private async updateRun(input: AssistantRunIdentity, update: AssistantRunUpdate) {
    const { run, message } = await this.assistantRepository.updateRun(input, update);
    if (message) this.assistantRealtimeService.publish(run, message);
    return run;
  }

  private async requireActive(input: AssistantRunIdentity) {
    const run = await this.assistantRepository.getRun(input);
    if (
      run.status !== ASSISTANT_RUN_STATUSES.PENDING &&
      run.status !== ASSISTANT_RUN_STATUSES.RUNNING
    )
      throw new ForbiddenException("assistant.errors.responseInactive");
    const tenant = await this.assistantRepository.findTenantState(input.tenantId);
    if (!tenant || !isTenantAccessActive(tenant)) {
      // Background steps bypass HTTP tenant resolution. Suspension is terminal for this run,
      // so reactivation cannot resume a previously authorized generation or overwrite its result.
      await this.updateRun(input, {
        status: ASSISTANT_RUN_STATUSES.FAILED,
        errorCode: tenant
          ? ASSISTANT_RUN_ERROR_CODES.TENANT_INACTIVE
          : ASSISTANT_RUN_ERROR_CODES.TENANT_NOT_FOUND,
      });
      throw new ForbiddenException("common.toast.noAccess");
    }
    const account = await this.assistantRepository.isAccountActive({
      tenantId: input.tenantId,
      userId: run.userId,
    });
    if (!account) throw new ForbiddenException("common.toast.noAccess");
    return run;
  }

  async loadContext(input: AssistantRunIdentity) {
    return this.tenantDbRunnerService.runWithTenant(input.tenantId, async () => {
      const run = await this.requireActive(input);
      await this.updateRun(input, { status: ASSISTANT_RUN_STATUSES.RUNNING });
      // Resolve module availability before the model can classify a reply as conversation.
      // This metadata handshake is not evidence for factual content answers.
      const capabilityResult = await this.mcpHttpService.executeNativeReadTool(
        run.userId,
        input.tenantId,
        run.origin,
        "get_my_capabilities",
        {},
      );
      const capabilityPayload = capabilityResult.structuredContent;
      const capabilities =
        capabilityPayload && typeof capabilityPayload === "object"
          ? Reflect.get(capabilityPayload, "features")
          : undefined;
      if (capabilityResult.isError || !isMcpNativeFeatureCapabilities(capabilities))
        throw new ServiceUnavailableException("assistant.errors.unavailable");
      const [history, tools, creatorDomains] = await Promise.all([
        this.assistantRepository.getHistory(input),
        this.mcpHttpService.listNativeReadTools(run.userId, input.tenantId, run.origin),
        this.creatorAccess.available(run.userId),
      ]);

      // Resolve managed text inside a durable step; workflow replay keeps this snapshot.
      // Availability and schemas still come exclusively from authenticated tool discovery.
      const [instructions, assistantTools] = await Promise.all([
        this.promptService.loadPrompt("coreAssistantPrompt", {
          interfaceLanguage: run.language,
          moduleCapabilities: JSON.stringify(capabilities),
        }),
        Promise.all(
          tools.flatMap(scopedAssistantTool).map(async (definition) => {
            if (definition.name === MCP_HELPDESK_TOOL_NAMES.SEARCH)
              return {
                ...definition,
                inputSchema: JSON.parse(JSON.stringify(assistantProductTutorialSearchSchema)),
                description: await this.promptService.loadPrompt(
                  "coreAssistantTutorialSearchTool",
                  {},
                ),
              };
            if (definition.name === MCP_HELPDESK_TOOL_NAMES.TUTORIAL)
              return {
                ...definition,
                description: await this.promptService.loadPrompt(
                  "coreAssistantTutorialReadTool",
                  {},
                ),
              };
            return definition;
          }),
        ),
      ]);
      await this.updateRun(input, {
        capabilitySnapshot: { tools: assistantTools.map((tool) => tool.name), creatorDomains },
      });
      const messages = history.map((message) => ({ role: message.role, content: message.text }));
      const mentioned = new Set(messages.flatMap((message) => personTokens(message.content)));
      let personRefs: string[] = [];
      if (mentioned.size) {
        const actor = await this.personActor(input, run.userId);
        personRefs = (await this.people.list(actor, "assistant", run.threadId))
          .map(({ ref }) => ref)
          .filter((ref) => mentioned.has(ref));
        const available = new Set(personRefs);
        for (const message of messages)
          message.content = message.content.replace(personTokenPattern, (ref) =>
            available.has(ref) ? ref : "[unavailable person]",
          );
      }
      return {
        personRefs,
        capabilities,
        instructions: [
          instructions,
          ...(creatorDomains.includes("competencies")
            ? [
                "The competencies creator can configure who verifies a competency or level. For a request to designate a verifier or validator, call propose_creator for competencies and carry the selected @person_N into the brief. If the target is missing, let the creator clarify it. Awarding a competency to a learner remains outside this operation.",
              ]
            : []),
          "Only a person explicitly selected in this conversation may be referenced. Keep their exact @person_N token in tool arguments, replies and creator handoffs. In user-facing prose, write the reference as plain text without backticks or code formatting. Ask the user to select a person when missing. Do not look up, resolve or invent names, emails, logins or account IDs.",
        ].join("\n\n"),
        messages,
        tools: assistantTools,
        creatorDomains,
      };
    });
  }

  private async personActor(input: Pick<AssistantRunIdentity, "tenantId">, userId: string) {
    const { permissions } = await this.permissions.getUserAccess(userId);
    return { tenantId: input.tenantId, userId, permissions };
  }

  private async validReferences(
    run: Awaited<ReturnType<AssistantRepository["getRun"]>>,
    text: string,
  ) {
    if (!personTokens(text).length) return true;
    const actor = await this.personActor(run, run.userId);
    try {
      await this.people.validateText(actor, "assistant", run.threadId, text);
      return true;
    } catch {
      return false;
    }
  }

  async getModel(input: AssistantRunIdentity): Promise<LanguageModelV4> {
    return this.tenantDbRunnerService.runWithTenant(input.tenantId, async () => {
      await this.requireActive(input);
      await this.updateRun(input, {
        activity: ASSISTANT_RUN_ACTIVITIES.THINKING,
      });
      const model = await this.aiRuntimeService.getAssistantLanguageModel();
      return new TenantBoundLanguageModel(model, input.tenantId, this.tenantDbRunnerService);
    });
  }

  async executeTool(input: AssistantRunIdentity, name: string, args: Record<string, unknown>) {
    return this.tenantDbRunnerService.runWithTenant(input.tenantId, async () => {
      const run = await this.requireActive(input);
      if (name === "list_users") throw new ForbiddenException("aiPerson.referenceUnavailable");
      let nativeArgs = args;
      let personRef: string | undefined;
      if (isSelectedPersonTool(name)) {
        personRef = selectedPersonArgument(args);
        const actor = await this.personActor(input, run.userId);
        nativeArgs = {
          userId: await this.people.resolve(actor, "assistant", run.threadId, personRef),
        };
      }
      const raw = await this.mcpHttpService.executeNativeReadTool(
        run.userId,
        input.tenantId,
        run.origin,
        name,
        nativeArgs,
        async () => {
          const activity = getAssistantReadActivity(name);
          if (activity) await this.setActivity(input, activity);
        },
      );
      const profileRead = isSelectedPersonTool(name) || isOwnProfileTool(name);
      const canViewExtendedProfile =
        profileRead &&
        hasAnyPermission((await this.permissions.getUserAccess(run.userId)).permissions, [
          PERMISSIONS.COURSE_UPDATE,
          PERMISSIONS.COURSE_UPDATE_OWN,
        ]);
      const result = projectAssistantResult(name, raw, personRef, canViewExtendedProfile);
      if (!result.isError) {
        const sources = collectAssistantSources(result.structuredContent, run.origin, name);
        const latest = await this.assistantRepository.getRun(input);
        const all = [
          ...new Map(
            [...latest.sources, ...sources].map((source) => [source.url, source]),
          ).values(),
        ].slice(0, 100);
        await this.updateRun(input, {
          sources: all,
          recordTool: { readable: hasAssistantReadableContent(name, result.structuredContent) },
        });
      }
      return result;
    });
  }

  async setActivity(input: AssistantRunIdentity, activity: AssistantRunActivity): Promise<void> {
    await this.tenantDbRunnerService.runWithTenant(input.tenantId, async () => {
      await this.requireActive(input);
      await this.updateRun(input, { activity });
    });
  }

  async validateOutcome(input: AssistantRunIdentity, outcome: AssistantOutcome) {
    return this.tenantDbRunnerService.runWithTenant(input.tenantId, async () => {
      const run = await this.requireActive(input);
      return this.validateProposedOutcome(outcome, run);
    });
  }

  private async validateProposedOutcome(
    outcome: AssistantOutcome,
    run: Awaited<ReturnType<AssistantRepository["getRun"]>>,
  ) {
    if (!(await this.validReferences(run, [outcome.text, outcome.creatorAction?.brief].join(" "))))
      return {
        accepted: false as const,
        code: ASSISTANT_OUTCOME_VALIDATION_CODES.PERSON_UNAVAILABLE,
        feedback:
          "Ask the user to select the person. Use only a reference already selected in this conversation.",
      };
    if (
      outcome.creatorAction &&
      !(await this.creatorAccess.available(run.userId)).includes(outcome.creatorAction.domain)
    )
      return {
        accepted: false as const,
        code: ASSISTANT_OUTCOME_VALIDATION_CODES.CREATOR_UNAVAILABLE,
        feedback: "The creator is unavailable for this account. Respond without a handoff.",
      };
    return validateAssistantOutcome(outcome, run);
  }

  async checkpoint(
    input: AssistantRunIdentity,
    text: string,
    _sources?: AssistantSource[],
    kind: AssistantOutcome["kind"] = ASSISTANT_OUTCOME_KINDS.ANSWER,
    requiresReadableContent = false,
  ) {
    return this.tenantDbRunnerService.runWithTenant(input.tenantId, async () => {
      const run = await this.requireActive(input);
      if (
        !validateAssistantOutcome({ kind, text, requiresReadableContent }, run).accepted ||
        !(await this.validReferences(run, text))
      )
        return;
      const grounded = groundAssistantText(text, run.sources);
      await this.updateRun(input, {
        status: ASSISTANT_RUN_STATUSES.RUNNING,
        text: grounded,
        messageSources: selectAssistantSources(grounded, run.sources),
      });
    });
  }

  async complete(
    input: AssistantRunIdentity,
    text: string,
    _sources?: AssistantSource[],
    kind: AssistantOutcome["kind"] = ASSISTANT_OUTCOME_KINDS.ANSWER,
    requiresReadableContent = false,
    creatorAction?: AssistantCreatorAction,
  ) {
    return this.tenantDbRunnerService.runWithTenant(input.tenantId, async () => {
      const run = await this.requireActive(input);
      const validation = await this.validateProposedOutcome(
        { kind, text, requiresReadableContent, ...(creatorAction && { creatorAction }) },
        run,
      );
      if (!validation.accepted) return validation;
      const grounded = groundAssistantText(text, run.sources);
      await this.updateRun(input, {
        status: ASSISTANT_RUN_STATUSES.COMPLETED,
        text: grounded,
        ...(creatorAction && { creatorAction }),
        messageSources: selectAssistantSources(grounded, run.sources),
      });
      return validation;
    });
  }

  async fail(input: AssistantRunIdentity, errorCode: string) {
    await this.tenantDbRunnerService.runWithTenant(input.tenantId, () =>
      this.updateRun(input, {
        status: ASSISTANT_RUN_STATUSES.FAILED,
        errorCode: /^[A-Z_]{1,80}$/.test(errorCode)
          ? errorCode
          : ASSISTANT_RUN_ERROR_CODES.GENERATION_FAILED,
      }),
    );
  }
}
