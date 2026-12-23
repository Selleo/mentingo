import type { ActorUserType } from "src/common/types/actor-user.type";

/** Safe-to-log snapshots of the changed values: secrets are reduced to whether they are set. */
export type UpdateEnvActivityDetails = {
  previousValues: Record<string, string>;
  updatedValues: Record<string, string>;
  context?: Record<string, string>;
};

/** Activity details are optional because events published before they existed lack them. */
type UpdateEnvData = {
  actor: ActorUserType;
  updatedEnvKeys: string[];
} & Partial<UpdateEnvActivityDetails>;

export class UpdateEnvEvent {
  constructor(public readonly updateEnvData: UpdateEnvData) {}
}
