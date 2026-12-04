import { prisma } from "../lib/prisma.js";

export async function listRfis(actor, filters = {}) {
  const where = {};

  if (filters.packageId) {
    where.packageId = filters.packageId;
  }

  if (filters.status) {
    where.status = filters.status;
  }

  if (actor.role === "CONTRACTOR") {
    where.createdById = actor.id;
  } else if (actor.role !== "ADMIN") {
    where.package = {
      assignments: {
        some: { userId: actor.id },
      },
    };
  }

  const rfis = await prisma.rfi.findMany({
    where,
    include: {
      package: {
        select: { id: true, code: true, name: true },
      },
      layer: {
        select: { id: true, code: true, name: true, order: true },
      },
      createdBy: {
        select: { id: true, name: true, email: true },
      },
      engineer: {
        select: { id: true, name: true, email: true },
      },
      revisions: {
        select: {
          id: true,
          number: true,
          status: true,
          fromChainage: true,
          toChainage: true,
          revisionNumber: true,
        },
        orderBy: { revisionNumber: "asc" },
      },
    },
    orderBy: [
      { updatedAt: "desc" },
      { createdAt: "desc" },
    ],
    take: 250,
  });

  return rfis;
}

export async function getWorkspaceMetadata(actor) {
  const packageWhere = actor.role === "ADMIN"
    ? { active: true }
    : {
        active: true,
        assignments: {
          some: { userId: actor.id },
        },
      };

  const [packages, layers] = await Promise.all([
    prisma.roadPackage.findMany({
      where: packageWhere,
      select: {
        id: true,
        code: true,
        name: true,
        startChainage: true,
        endChainage: true,
      },
      orderBy: { code: "asc" },
    }),
    prisma.layer.findMany({
      where: { active: true },
      select: {
        id: true,
        code: true,
        name: true,
        order: true,
      },
      orderBy: { order: "asc" },
    }),
  ]);

  return { packages, layers };
}

export async function listUsers() {
  return prisma.user.findMany({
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
            select: { id: true, code: true, name: true },
          },
        },
      },
    },
    orderBy: { createdAt: "desc" },
    take: 250,
  });
}