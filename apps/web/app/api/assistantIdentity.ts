import { useSyncExternalStore } from "react";

import { useCurrentUser } from "~/api/queries/useCurrentUser";
import { queryClient } from "~/api/queryClient";
import { useAuthStore } from "~/modules/Auth/authStore";
import { useCurrentUserStore } from "~/modules/common/store/useCurrentUserStore";

import type { CurrentUserResponse } from "~/api/generated-api";

type AssistantActor = Pick<CurrentUserResponse["data"], "id" | "supportContext">;
export type AssistantScope = readonly ["assistant", string, string, string];

export function assistantScope(actor: AssistantActor, origin: string): AssistantScope {
  return ["assistant", origin, actor.supportContext?.targetTenantId ?? origin, actor.id];
}

const origin = () => (typeof window === "undefined" ? "" : window.location.origin);
export function currentAssistantScope(): AssistantScope | undefined {
  const actor = queryClient.getQueryData<CurrentUserResponse | null>(["currentUser"])?.data;
  if (revoked || !actor) return;
  return assistantScope(actor, origin());
}

let generation = 0;
let revoked = false;
let currentUserFetchGeneration: number | undefined;
const listeners = new Set<() => void>();
const advance = () => {
  generation += 1;
  listeners.forEach((listener) => listener());
};
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

export function useAssistantSessionGeneration() {
  return useSyncExternalStore(
    subscribe,
    () => generation,
    () => 0,
  );
}

/** A validated cookie session is authoritative even if the persisted UI login flag is false. */
export function useAssistantScope() {
  const { data: actor } = useCurrentUser();
  useAssistantSessionGeneration();
  return actor ? currentAssistantScope() : undefined;
}

useAuthStore.subscribe((state) => {
  // Explicit logout also matters when the persisted flag was already false.
  if (!state.isLoggedIn) {
    revoked = true;
    advance();
  }
  // Synchronizing the UI login flag must not invalidate an in-flight cookie check.
  // Only a validated current-user response can restore a revoked Assistant session.
});
useCurrentUserStore.subscribe((state, previous) => {
  // First mirroring the already validated query actor into Zustand is not an identity change.
  if (!previous.currentUser && state.currentUser && !revoked) {
    const incoming = assistantScope(state.currentUser, origin());
    const current = currentAssistantScope();
    if (current && incoming.every((value, index) => value === current[index])) return;
  }
  if (
    state.currentUser?.id !== previous.currentUser?.id ||
    state.currentUser?.supportContext?.targetTenantId !==
      previous.currentUser?.supportContext?.targetTenantId
  ) {
    if (!state.currentUser) revoked = true;
    advance();
  }
});
let lastIdentity = JSON.stringify(currentAssistantScope());
queryClient.getQueryCache().subscribe((event) => {
  // Observer notifications precede the success event and must not invalidate its epoch.
  if (event.type !== "updated" && event.type !== "removed") return;
  if (event.query.queryKey.length !== 1 || event.query.queryKey[0] !== "currentUser") return;
  if (event.type === "updated") {
    if (event.action.type === "success") {
      const actor = (event.query.state.data as CurrentUserResponse | null)?.data;
      const validated =
        Boolean(actor) && (event.action.manual || currentUserFetchGeneration === generation);
      // A pre-logout current-user request cannot resurrect the old authenticated epoch.
      const nextRevoked = !validated;
      if (revoked !== nextRevoked) {
        revoked = nextRevoked;
        advance();
      }
    }
  }
  const identity = JSON.stringify(currentAssistantScope());
  if (identity !== lastIdentity) {
    lastIdentity = identity;
    advance();
  }
  // Reconcile any revoked identity before recording this request's epoch.
  if (event.type === "updated" && event.action.type === "fetch")
    currentUserFetchGeneration = generation;
});

export class AssistantSessionChangedError extends Error {
  constructor() {
    super("Assistant session changed");
    this.name = "AssistantSessionChangedError";
  }
}

/** A logout/login cycle invalidates pending work even when the same account signs in again. */
export function captureAssistantSession(scope: AssistantScope | undefined) {
  if (!scope) throw new AssistantSessionChangedError();
  const started = generation;
  const assertCurrent = () => {
    if (
      started !== generation ||
      JSON.stringify(scope) !== JSON.stringify(currentAssistantScope())
    ) {
      throw new AssistantSessionChangedError();
    }
  };
  assertCurrent();
  return { scope, assertCurrent };
}

export async function inAssistantSession<T>(
  scope: AssistantScope | undefined,
  operation: () => Promise<T>,
): Promise<T> {
  const session = captureAssistantSession(scope);
  try {
    const result = await operation();
    session.assertCurrent();
    return result;
  } catch (error) {
    session.assertCurrent();
    throw error;
  }
}
