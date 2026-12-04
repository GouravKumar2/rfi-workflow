import { describe, it, expect, beforeEach } from "vitest";
import { scryptSync } from "node:crypto";

import {
  verifyPassword,
  createAccessToken,
  verifyAccessToken
} from "../../src/services/authService.js";

describe("Authentication service", () => {
  const password = "Admin@123";
  const salt = "0123456789abcdef0123456789abcdef";

  const storedHash = `scrypt$${salt}$${scryptSync(
    password,
    salt,
    64
  ).toString("hex")}`;

  beforeEach(() => {
    process.env.JWT_SECRET =
      "test_secret_that_is_long_enough_for_jwt_testing";
    process.env.JWT_EXPIRES_IN = "8h";
  });

  it("verifies the correct password", () => {
    expect(
      verifyPassword(password, storedHash)
    ).toBe(true);
  });

  it("rejects an incorrect password", () => {
    expect(
      verifyPassword("WrongPassword", storedHash)
    ).toBe(false);
  });

  it("rejects malformed password hashes", () => {
    expect(
      verifyPassword(password, "invalid$hash")
    ).toBe(false);
  });

  it("creates a JWT containing the user identity", () => {
    const token = createAccessToken({
      id: "test-user-id",
      role: "ENGINEER"
    });

    const payload = verifyAccessToken(token);

    expect(payload.sub).toBe("test-user-id");
    expect(payload.role).toBe("ENGINEER");
  });

  it("rejects tokens signed with a different secret", () => {
    const token = createAccessToken({
      id: "test-user-id",
      role: "ENGINEER"
    });

    process.env.JWT_SECRET = "different_test_secret_that_is_long_enough";

    expect(() => verifyAccessToken(token)).toThrow();
  });

  it("rejects JWT generation with a short secret", () => {
    process.env.JWT_SECRET = "short";

    expect(() =>
      createAccessToken({
        id: "test-user-id",
        role: "ENGINEER"
      })
    ).toThrow("at least 32 characters");
  });
});