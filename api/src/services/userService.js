import { randomBytes, scryptSync } from "node:crypto";
import { prisma } from "../lib/prisma.js";

function createPasswordHash(password) {
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(password, salt, 64).toString("hex");
  return `scrypt$${salt}$${hash}`;
}

function createError(message, statusCode) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

export async function createUser(input, actor) {
  const packageIds = [...new Set(input.packageIds)];

  return prisma.$transaction(async (tx) => {
    if (packageIds.length > 0) {
      const packages = await tx.roadPackage.findMany({
        where: {
          id: { in: packageIds },
          active: true,
        },
        select: { id: true },
      });

      if (packages.length !== packageIds.length) {
        throw createError("One or more selected packages do not exist or are inactive.", 422);
      }
    }

    const existing = await tx.user.findUnique({
      where: { email: input.email },
      select: { id: true },
    });

    if (existing) {
      throw createError("A user with this email address already exists.", 409);
    }

    const user = await tx.user.create({
      data: {
        name: input.name,
        email: input.email,
        passwordHash: createPasswordHash(input.password),
        role: input.role,
        packageAssignments: {
          create: packageIds.map((packageId) => ({ packageId })),
        },
      },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        active: true,
        createdAt: true,
        packageAssignments: {
          select: {
            package: {
              select: {
                id: true,
                code: true,
                name: true,
              },
            },
          },
        },
      },
    });

    await tx.auditLog.create({
      data: {
        actorId: actor.id,
        entityType: "USER",
        entityId: user.id,
        action: "CREATE_USER",
        oldValue: null,
        newValue: {
          name: user.name,
          email: user.email,
          role: user.role,
          packageIds,
        },
      },
    });

    return user;
  });
}