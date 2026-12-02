import type { UUIDType } from "src/common";

type UnregisteredUserCoursesAccessDisabledData = {
  settingsId: UUIDType;
};

export class UnregisteredUserCoursesAccessDisabledEvent {
  constructor(public readonly accessDisabledData: UnregisteredUserCoursesAccessDisabledData) {}
}
