import { scryptSync, timingSafeEqual } from "node:crypto";
import jwt from "jsonwebtoken";
import { prisma } from "../lib/prisma.js";

function getJwtSecret() {
  const secret = process.env.JWT_SECRET;

  if (!secret || secret.length < 32) {
    throw new Error("JWT_SECRET must contain at least 32 characters");
  }

  return secret;
}

export function verifyPassword(password, storedHash) {
  if (typeof password !== "string" || typeof storedHash !== "string") {
    return false;
  }

  const [algorithm, salt, hash] = storedHash.split("$");

  if (
    algorithm !== "scrypt" ||
    !salt ||
    !hash ||
    !/^[a-f0-9]{32}$/i.test(salt) ||
    !/^[a-f0-9]{128}$/i.test(hash)
  ) {
    return false;
  }

  const expected = Buffer.from(hash, "hex");
  const actual = scryptSync(password, salt, 64);

  return timingSafeEqual(actual, expected);
}

export function createAccessToken(user) {
  return jwt.sign(
    { role: user.role },
    getJwtSecret(),
    {
      subject: user.id,
      expiresIn: process.env.JWT_EXPIRES_IN || "8h",
      algorithm: "HS256"
    }
  );
}

export function verifyAccessToken(token) {
  return jwt.verify(token, getJwtSecret(), {
    algorithms: ["HS256"]
  });
}

export async function authenticateUser(email, password) {
  const user = await prisma.user.findUnique({
    where: { email }
  });

  if (!user || !user.active || !verifyPassword(password, user.passwordHash)) {
    return null;
  }

  const token = createAccessToken(user);

  return {
    token,
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role
    }
  };
}