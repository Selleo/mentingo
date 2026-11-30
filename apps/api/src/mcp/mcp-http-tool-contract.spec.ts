import { AsyncLocalStorage } from "node:async_hooks";

import { match } from "ts-pattern";

import contract from "./fixtures/mcp-http-tool-contract.json";
import {
  CONNECTION_KINDS,
  CONNECTION_PROFILES,
  HANDLER_PROFILE_NAMES,
  MANAGEMENT_PROFILE_NAME,
  UPLOAD_TARGET_TYPES,
  UPLOAD_TOOLS_WITH_TARGET_PERMISSIONS,
  type ConnectionProfile,
  type ConnectionProfileName,
} from "./mcp-http-tool-contract.scenarios";
import { McpHttpService } from "./mcp-http.service";

import type { BoundToolActor } from "./mcp-native-read.types";
import type { McpCallContext } from "./mcp.types";

type ToolCallback = (input: unknown, extra: unknown) => Promise<unknown>;

type RegisteredTool = { name: string; callback: ToolCallback; enabled: boolean };

type PermissionCheck = { permissions: string[]; view?: string };

const TENANT_ID = "aa22c376-2adf-4236-a9c0-6361b6aec3c0";
const USER_ID = "bb22c376-2adf-4236-a9c0-6361b6aec3c0";
const EMAIL = "fixture@example.com";

const findProfile = (profileName: ConnectionProfileName) => {
  const profile = CONNECTION_PROFILES.find((candidate) => candidate.profileName === profileName);
  if (!profile) throw new Error(`Unknown connection profile ${profileName}`);
  return profile;
};

const createActor = (profile: ConnectionProfile): BoundToolActor =>
  match(profile.connection)
    .with(CONNECTION_KINDS.OAUTH, () => ({
      email: EMAIL,
      grant: {
        userId: USER_ID,
        tenantId: TENANT_ID,
        clientId: "fixture-oauth",
        resource: "https://tenant.example/api/mcp",
        scopes: [...profile.scopes],
        expiresAt: Date.now() + 600000,
      },
    }))
    .with(CONNECTION_KINDS.NATIVE_ASSISTANT, () => ({
      native: {
        userId: USER_ID,
        tenantId: TENANT_ID,
        email: EMAIL,
        resource: "https://tenant.example",
      },
    }))
    .exhaustive();

function registerToolsFor(profileName: ConnectionProfileName) {
  const profile = findProfile(profileName);
  const permissionChecks: PermissionCheck[] = [];
  const tools = new Map<string, RegisteredTool>();
  const service = Object.create(McpHttpService.prototype) as McpHttpService;
  Object.assign(service, {
    callContext: new AsyncLocalStorage<McpCallContext>(),
    run: async (_actor: unknown, permissions: string[], _operation: unknown, view?: string) => {
      permissionChecks.push({ permissions: [...permissions].sort(), view });
      return { content: [] };
    },
  });
  const toolCollector = {
    registerTool: (name: string, _config: unknown, callback: ToolCallback) => {
      const tool = { name, callback, enabled: true };
      tools.set(name, tool);
      return {
        disable: () => {
          tool.enabled = false;
        },
      };
    },
  };
  Reflect.apply(Reflect.get(service, "createServer"), service, [
    createActor(profile),
    profile.permissions,
    profile.settings,
    toolCollector,
  ]);

  const recordPermissionCheck = async (name: string, input: Record<string, unknown> = {}) => {
    const tool = tools.get(name);
    if (!tool) throw new Error(`Tool ${name} is not registered`);
    permissionChecks.length = 0;
    await tool.callback(input, {});
    expect({ name, checkCount: permissionChecks.length }).toEqual({ name, checkCount: 1 });
    return permissionChecks[0];
  };

  const sortedTools = [...tools.values()].sort((left, right) =>
    left.name.localeCompare(right.name),
  );
  const enabledTools = sortedTools.filter(({ enabled }) => enabled);

  return { sortedTools, enabledTools, recordPermissionCheck };
}

describe("MCP HTTP tool contract", () => {
  it.each(CONNECTION_PROFILES)(
    "registers the full tool catalogue for $profileName",
    ({ profileName }) => {
      const learnerOnlyRegistrations: Partial<Record<string, string[]>> =
        contract.learnerOnlyRegistrations;
      const { sortedTools } = registerToolsFor(profileName);

      expect(sortedTools.map(({ name }) => name)).toEqual(
        [...contract.registeredTools, ...(learnerOnlyRegistrations[profileName] ?? [])].sort(),
      );
    },
  );

  it.each(CONNECTION_PROFILES)(
    "enables only the expected tools for $profileName",
    ({ profileName }) => {
      const { enabledTools } = registerToolsFor(profileName);

      expect(enabledTools.map(({ name }) => name)).toEqual(contract.enabledTools[profileName]);
    },
  );

  it.each(HANDLER_PROFILE_NAMES)(
    "checks the same permissions once in every enabled tool for %s",
    async (profileName) => {
      const { enabledTools, recordPermissionCheck } = registerToolsFor(profileName);
      const permissionsByTool: Record<string, string[]> = {};
      const readViewByTool: Record<string, string> = {};
      for (const { name } of enabledTools) {
        const { permissions, view } = await recordPermissionCheck(name);
        permissionsByTool[name] = permissions;
        if (view) readViewByTool[name] = view;
      }

      expect(permissionsByTool).toEqual(contract.permissionChecks[profileName]);
      expect(readViewByTool).toEqual(contract.readViews[profileName]);
    },
  );

  it.each(UPLOAD_TOOLS_WITH_TARGET_PERMISSIONS)(
    "checks upload permissions by target type for %s",
    async (toolName) => {
      const { recordPermissionCheck } = registerToolsFor(MANAGEMENT_PROFILE_NAME);
      const permissionsByTarget: Record<string, string[]> = {};
      for (const targetType of UPLOAD_TARGET_TYPES)
        permissionsByTarget[targetType] = (
          await recordPermissionCheck(toolName, { targetType })
        ).permissions;

      expect(permissionsByTarget).toEqual(contract.uploadPermissionsByTarget);
    },
  );
});
