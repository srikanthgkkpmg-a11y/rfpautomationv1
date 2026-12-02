import { describe, it, expect } from "vitest";
import { parseCrmRequest, nextHygiene } from "./crm-parse";

describe("parseCrmRequest", () => {
  it("extracts close date and note for the named client", () => {
    const r = parseCrmRequest("Update Apex's target close date to December 15 and note that Mercer approved the TDF lineup", "meridian");
    expect(r[0]).toMatchObject({ clientId: "apex", field: "Target Close Date", value: "December 15" });
    expect(r[1]).toMatchObject({ field: "Note", value: "Mercer approved the TDF lineup" });
  });
  it("falls back to current client", () => {
    expect(parseCrmRequest("CFO is warming up", "meridian")[0].clientId).toBe("meridian");
  });
});

describe("nextHygiene", () => {
  it("adds one point and caps at 100", () => {
    expect(nextHygiene(91)).toBe(92);
    expect(nextHygiene(100)).toBe(100);
  });
});
