type TenantDates = { accessEndsAt: string | null; userLimitEnforcedFrom: string | null };

export function withIsoDates<Tenant extends TenantDates>(tenant: Tenant): Tenant {
  return {
    ...tenant,
    accessEndsAt: toIso(tenant.accessEndsAt),
    userLimitEnforcedFrom: toIso(tenant.userLimitEnforcedFrom),
  };
}

const toIso = (instant: string | null) => instant && new Date(instant).toISOString();
