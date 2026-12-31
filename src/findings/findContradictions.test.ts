import { describe, expect, it } from "vitest";
import { findContradictions, type BuildingRecord, type Observed } from "./findContradictions";

const observed = <T,>(value: T, asOf = "2026-01-01"): Observed<T> => ({ value, source: "demo", asOf });

function record(overrides: Partial<BuildingRecord> = {}): BuildingRecord {
  return {
    buildingId: "demo-1",
    isDemo: true,
    footprintM2: 500,
    onSlope: false,
    heightDerivedFromFloors: false,
    registeredFloors: observed(5),
    measuredHeightM: observed(16),
    billedAreaM2: observed(2000),
    billedClass: observed("residential"),
    activeBusinesses: observed(0),
    ...overrides,
  };
}

describe("findContradictions", () => {
  it("returns nothing for a consistent record", () => {
    expect(findContradictions(record())).toHaveLength(0);
  });

  it("flags floors vs height beyond one floor", () => {
    const findings = findContradictions(record({ measuredHeightM: observed(20) }));
    expect(findings).toHaveLength(1);
    expect(findings[0]).toMatchObject({ rule: "floors-vs-height", confidence: "high", isDemo: true });
    expect(findings[0].gap).toBeCloseTo(4, 5);
  });

  it.each([[5, 19.2], [3, 12.8], [7, 25.6]])("accepts a gap of exactly one floor (%i floors, %f m)", (floors, metres) => {
    const billedAreaM2 = observed(500 * floors * 0.8);
    expect(findContradictions(record({ registeredFloors: observed(floors), measuredHeightM: observed(metres), billedAreaM2 }))).toHaveLength(0);
  });

  it("skips the floors rule when the height was derived from the floors", () => {
    expect(findContradictions(record({ heightDerivedFromFloors: true, measuredHeightM: observed(30) }))).toHaveLength(0);
  });

  it("never reports on missing data", () => {
    expect(findContradictions(record({ registeredFloors: null, measuredHeightM: null, billedAreaM2: null }))).toHaveLength(0);
  });

  it("drops confidence for a slope, for old data, and twice for both", () => {
    const old = observed(20, "2019-01-01");
    expect(findContradictions(record({ onSlope: true, measuredHeightM: observed(20) }))[0].confidence).toBe("medium");
    expect(findContradictions(record({ measuredHeightM: old }))[0].confidence).toBe("medium");
    expect(findContradictions(record({ onSlope: true, measuredHeightM: old }))[0].confidence).toBe("low");
  });

  it("does not report an area gap of exactly 25 percent", () => {
    expect(findContradictions(record({ billedAreaM2: observed(2500) }))).toHaveLength(0);
    expect(findContradictions(record({ billedAreaM2: observed(1500) }))).toHaveLength(0);
  });

  it("reports an area gap above 25 percent", () => {
    const findings = findContradictions(record({ billedAreaM2: observed(2600) }));
    expect(findings).toHaveLength(1);
    expect(findings[0]).toMatchObject({ rule: "area-vs-billing", right: { value: 2000 } });
    expect(findings[0].gap).toBeCloseTo(30, 5);
  });

  it("flags an active business only when the bill says residential", () => {
    expect(findContradictions(record({ activeBusinesses: observed(3) })).map((finding) => finding.rule)).toEqual(["business-in-residential"]);
    expect(findContradictions(record({ activeBusinesses: observed(3), billedClass: observed("business") }))).toHaveLength(0);
  });

  it("keeps rule order when several rules fire", () => {
    const findings = findContradictions(record({ measuredHeightM: observed(20), billedAreaM2: observed(2600), activeBusinesses: observed(2) }));
    expect(findings.map((finding) => finding.rule)).toEqual(["floors-vs-height", "area-vs-billing", "business-in-residential"]);
  });
});
