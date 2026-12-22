import { NotFoundException } from "@nestjs/common";
import { PERMISSIONS } from "@repo/shared";

import { hasPermission } from "src/common/permissions/permission.utils";

import type { IntegrationRepository } from "../integration.repository";
import type { IntegrationKeyTenantContext } from "../integration.types";
import type { CurrentUserType } from "src/common/types/current-user.type";

export function assertCanManageTenants(
  actor: CurrentUserType,
  keyTenant: IntegrationKeyTenantContext,
) {
  if (!hasPermission(actor.permissions, PERMISSIONS.TENANT_MANAGE)) {
    throw new NotFoundException("auth.error.missingPermission");
  }

  if (!keyTenant.isManaging) {
    throw new NotFoundException("superAdminTenants.error.managingTenantRequired");
  }
}

// Discovery is advisory. Recheck the installation and the requested tenant on every operation.
export async function canPairStandalone(
  integrationRepository: IntegrationRepository,
  actor: CurrentUserType,
  keyTenant: IntegrationKeyTenantContext,
) {
  return (
    !keyTenant.isManaging &&
    actor.tenantId === keyTenant.tenantId &&
    hasPermission(actor.permissions, PERMISSIONS.TENANT_MANAGE) &&
    (await integrationRepository.isOnlyTenant(keyTenant.tenantId))
  );
}

export async function assertCanPairTenant(
  integrationRepository: IntegrationRepository,
  actor: CurrentUserType,
  keyTenant: IntegrationKeyTenantContext,
  targetTenantId: string,
) {
  if (
    targetTenantId === keyTenant.tenantId &&
    (await canPairStandalone(integrationRepository, actor, keyTenant))
  ) {
    return;
  }
  assertCanManageTenants(actor, keyTenant);
}
