
import { prisma } from "../lib/prisma.js";
import { transition } from "../domain/stateMachine.js";
import {
  OPEN_OR_APPROVED_STATUSES,
  findMissingCoverage,
  formatMissingCoverage,
  findOverlappingRfis,
} from "../domain/layerRules.js";
import { isValidRfiLength } from "../variants/minLength.js";

function createError(message, statusCode) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

function assertPackageRange(packageRecord, from, to) {
  if (from < packageRecord.startChainage || to > packageRecord.endChainage) {
    throw createError(
      "RFI chainage must be within the package boundaries.",
      422,
    );
  }
}

async function acquirePackageLock(tx, packageId) {
  const result = await tx.roadPackage.updateMany({
    where: {
      id: packageId,
      active: true,
    },
    data: {
      active: true,
    },
  });

  if (result.count !== 1) {
    throw createError("Package not found or inactive.", 404);
  }
}

export async function createRfi(input, actor) {
  return prisma.$transaction(async (tx) => {
    const packageRecord = await tx.roadPackage.findUnique({
      where: { id: input.packageId },
    });

    if (!packageRecord || !packageRecord.active) {
      throw createError("Package not found or inactive.", 404);
    }

    const layer = await tx.layer.findUnique({
      where: { id: input.layerId },
    });

    if (!layer || !layer.active) {
      throw createError("Layer not found or inactive.", 404);
    }

    assertPackageRange(packageRecord, input.fromChainage, input.toChainage);

    const assignment = await tx.userPackage.findUnique({
      where: {
        userId_packageId: {
          userId: actor.id,
          packageId: packageRecord.id,
        },
      },
    });

    if (!assignment) {
      throw createError("You are not assigned to this road package.", 403);
    }

    await acquirePackageLock(tx, packageRecord.id);

    const count = await tx.rfi.count({
      where: {
        packageId: packageRecord.id,
        layerId: layer.id,
        parentRfiId: null,
      },
    });

    const number = `${packageRecord.code}/${layer.code}/${String(
      count + 1,
    ).padStart(4, "0")}`;

    const rfi = await tx.rfi.create({
      data: {
        number,
        packageId: packageRecord.id,
        layerId: layer.id,
        fromChainage: input.fromChainage,
        toChainage: input.toChainage,
        description: input.description,
        createdById: actor.id,
        status: "DRAFT",
      },
      include: {
        package: true,
        layer: true,
      },
    });

    await tx.auditLog.create({
      data: {
        actorId: actor.id,
        entityType: "RFI",
        entityId: rfi.id,
        action: "CREATE",
        oldValue: null,
        newValue: {
          number: rfi.number,
          status: rfi.status,
          packageId: rfi.packageId,
          layerId: rfi.layerId,
          fromChainage: rfi.fromChainage,
          toChainage: rfi.toChainage,
          description: rfi.description,
        },
      },
    });

    return rfi;
  });
}

async function validateLayerDependency(tx, rfi) {
  const layer = await tx.layer.findUnique({
    where: { id: rfi.layerId },
  });

  if (!layer) {
    throw createError("RFI layer no longer exists.", 404);
  }

  if (layer.order === 1) {
    return;
  }

  const previousLayer = await tx.layer.findFirst({
    where: {
      order: layer.order - 1,
      active: true,
    },
  });

  if (!previousLayer) {
    throw createError(
      `Previous layer for ${layer.name} is not configured.`,
      500,
    );
  }

  const approvedRfis = await tx.rfi.findMany({
    where: {
      packageId: rfi.packageId,
      layerId: previousLayer.id,
      status: "APPROVED",
    },
    select: {
      fromChainage: true,
      toChainage: true,
    },
  });

  const approvedIntervals = approvedRfis.map((item) => ({
    from: item.fromChainage,
    to: item.toChainage,
  }));

  const missing = findMissingCoverage(
    {
      from: rfi.fromChainage,
      to: rfi.toChainage,
    },
    approvedIntervals,
  );

  if (missing.length > 0) {
    throw createError(formatMissingCoverage(previousLayer.name, missing), 422);
  }
}

async function validateNoOverlap(tx, rfi) {
  const existing = await tx.rfi.findMany({
    where: {
      packageId: rfi.packageId,
      layerId: rfi.layerId,
      status: {
        in: OPEN_OR_APPROVED_STATUSES,
      },
    },
    select: {
      id: true,
      number: true,
      fromChainage: true,
      toChainage: true,
      status: true,
    },
  });

  const conflicts = findOverlappingRfis(
    {
      from: rfi.fromChainage,
      to: rfi.toChainage,
    },
    existing,
    rfi.id,
  );

  if (conflicts.length > 0) {
    throw createError(
      `RFI overlaps existing ${conflicts[0].status} RFI ${conflicts[0].number}.`,
      409,
    );
  }
}

async function validateMinimumLength(tx, rfi) {
  const approvedRfis = await tx.rfi.findMany({
    where: {
      packageId: rfi.packageId,
      layerId: rfi.layerId,
      status: "APPROVED",
    },
    select: {
      fromChainage: true,
      toChainage: true,
    },
  });

  const approvedIntervals = approvedRfis.map((item) => ({
    from: item.fromChainage,
    to: item.toChainage,
  }));

  const valid = isValidRfiLength(
    {
      from: rfi.fromChainage,
      to: rfi.toChainage,
    },
    approvedIntervals,
  );

  if (!valid) {
    throw createError(
      "RFI length must be at least 100 metres unless it exactly fills a gap shorter than 100 metres between approved stretches.",
      422,
    );
  }
}

export async function submitRfi(rfiId, actor) {
  return prisma.$transaction(async (tx) => {
    const initial = await tx.rfi.findUnique({
      where: { id: rfiId },
    });

    if (!initial) {
      throw createError("RFI not found.", 404);
    }

    await acquirePackageLock(tx, initial.packageId);

    const rfi = await tx.rfi.findUnique({
      where: { id: rfiId },
    });

    if (!rfi) {
      throw createError("RFI not found.", 404);
    }

    if (rfi.createdById !== actor.id) {
      throw createError(
        "You can only submit RFIs created by your account.",
        403,
      );
    }

    const nextStatus = transition(rfi.status, "submit", actor.role);

    await validateLayerDependency(tx, rfi);
    await validateNoOverlap(tx, rfi);
    await validateMinimumLength(tx, rfi);

    const updated = await tx.rfi.update({
      where: { id: rfi.id },
      data: {
        status: nextStatus,
        submittedAt: new Date(),
        version: {
          increment: 1,
        },
      },
      include: {
        package: true,
        layer: true,
      },
    });

    await tx.auditLog.create({
      data: {
        actorId: actor.id,
        entityType: "RFI",
        entityId: rfi.id,
        action: "SUBMIT",
        oldValue: {
          status: rfi.status,
          version: rfi.version,
        },
        newValue: {
          status: updated.status,
          version: updated.version,
          submittedAt: updated.submittedAt,
        },
      },
    });

    return updated;
  });
}
