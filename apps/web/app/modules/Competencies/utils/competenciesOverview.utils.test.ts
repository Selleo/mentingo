import { describe, expect, it } from "vitest";

import {
  MATRIX_STATUSES,
  getDefaultMatrixTrackId,
  getMatrixReadiness,
  getMatrixStatus,
} from "./competenciesOverview.utils";

describe("competenciesOverview.utils", () => {
  it("opens the matrix on the profile with the most people", () => {
    expect(
      getDefaultMatrixTrackId([
        { id: "carpenter", assignedPeopleCount: 1 },
        { id: "seller", assignedPeopleCount: 11 },
        { id: "cashier", assignedPeopleCount: 11 },
      ]),
    ).toBe("seller");
    expect(getDefaultMatrixTrackId([])).toBe("");
  });

  it("treats a requirement without a result as missing", () => {
    expect(getMatrixStatus(undefined)).toBe(MATRIX_STATUSES.MISSING);
    expect(getMatrixStatus({ met: false, expiring: false })).toBe(MATRIX_STATUSES.MISSING);
    expect(getMatrixStatus({ met: true, expiring: false })).toBe(MATRIX_STATUSES.MET);
    expect(getMatrixStatus({ met: true, expiring: true })).toBe(MATRIX_STATUSES.EXPIRING);
  });

  it("rounds readiness and handles a profile without requirements", () => {
    expect(getMatrixReadiness([{ met: true }, { met: true }, { met: false }])).toBe(67);
    expect(getMatrixReadiness([])).toBe(0);
  });
});
