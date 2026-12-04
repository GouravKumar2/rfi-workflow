import { describe, it, expect } from "vitest";
import { transition } from "../../src/domain/stateMachine.js";

describe("RFI state machine", () => {
  it("allows contractor to submit a draft", () => {
    expect(
      transition("DRAFT", "submit", "CONTRACTOR")
    ).toBe("SUBMITTED");
  });

  it("allows engineer to schedule a submitted RFI", () => {
    expect(
      transition("SUBMITTED", "schedule", "ENGINEER")
    ).toBe("SCHEDULED");
  });

  it("allows engineer to inspect a scheduled RFI", () => {
    expect(
      transition("SCHEDULED", "inspect", "ENGINEER")
    ).toBe("INSPECTED");
  });

  it("allows engineer to approve an inspected RFI", () => {
    expect(
      transition("INSPECTED", "approve", "ENGINEER")
    ).toBe("APPROVED");
  });

  it("allows engineer to reject an inspected RFI", () => {
    expect(
      transition("INSPECTED", "reject", "ENGINEER")
    ).toBe("REJECTED");
  });

  it("allows engineer to partially approve an inspected RFI", () => {
    expect(
      transition("INSPECTED", "partiallyApprove", "ENGINEER")
    ).toBe("PARTLY_APPROVED");
  });

  it("allows contractor to resubmit a rejected RFI", () => {
    expect(
      transition("REJECTED", "resubmit", "CONTRACTOR")
    ).toBe("SUBMITTED");
  });

  it("rejects contractor attempting to approve", () => {
    expect(() =>
      transition("INSPECTED", "approve", "CONTRACTOR")
    ).toThrow("Required role: 'ENGINEER'");
  });

  it("rejects engineer attempting to submit", () => {
    expect(() =>
      transition("DRAFT", "submit", "ENGINEER")
    ).toThrow("Required role: 'CONTRACTOR'");
  });

  it("rejects invalid status transitions", () => {
    expect(() =>
      transition("DRAFT", "approve", "ENGINEER")
    ).toThrow("not allowed");
  });

  it("does not allow modification after approval", () => {
    expect(() =>
      transition("APPROVED", "reject", "ENGINEER")
    ).toThrow("not allowed");
  });

  it("does not allow modification after partial approval", () => {
    expect(() =>
      transition("PARTLY_APPROVED", "approve", "ENGINEER")
    ).toThrow("not allowed");
  });

  it("rejects an unknown status", () => {
    expect(() =>
      transition("UNKNOWN", "submit", "CONTRACTOR")
    ).toThrow("Unknown RFI status");
  });

  it("returns HTTP 403 status for role violations", () => {
    try {
      transition("DRAFT", "submit", "ENGINEER");
    } catch (error) {
      expect(error.statusCode).toBe(403);
    }
  });

  it("returns HTTP 409 status for invalid transitions", () => {
    try {
      transition("DRAFT", "approve", "ENGINEER");
    } catch (error) {
      expect(error.statusCode).toBe(409);
    }
  });
});