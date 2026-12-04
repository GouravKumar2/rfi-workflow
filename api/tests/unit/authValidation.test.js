import { describe, it, expect } from "vitest";
import { loginSchema } from "../../src/validators/auth.js";

describe("Login request validation", () => {
  it("accepts a valid login request", () => {
    const result = loginSchema.safeParse({
      email: "admin@rfi.local",
      password: "Admin@123"
    });

    expect(result.success).toBe(true);
  });

  it("normalizes email to lowercase", () => {
    const result = loginSchema.parse({
      email: "ADMIN@RFI.LOCAL",
      password: "Admin@123"
    });

    expect(result.email).toBe("admin@rfi.local");
  });

  it("rejects invalid email addresses", () => {
    expect(
      loginSchema.safeParse({
        email: "not-an-email",
        password: "Admin@123"
      }).success
    ).toBe(false);
  });

  it("rejects missing passwords", () => {
    expect(
      loginSchema.safeParse({
        email: "admin@rfi.local",
        password: ""
      }).success
    ).toBe(false);
  });

  it("rejects unexpected request fields", () => {
    expect(
      loginSchema.safeParse({
        email: "admin@rfi.local",
        password: "Admin@123",
        role: "ADMIN"
      }).success
    ).toBe(false);
  });
});