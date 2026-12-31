import type { LumaService } from "./luma.service";

export type Subscriber = NonNullable<Awaited<ReturnType<LumaService["subscriber"]>>>;
export type Connection = { controller: AbortController; heartbeat: number; members: Subscriber[] };
