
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
    throw createError("RFI chainage must be within the package boundaries.", 422);
  }
}

async function acquirePackageLock(tx, packageId) {
  const result = await tx.roadPackage.updateMany({
    where: { id: packageId, active: true },
    data: { active: true },
  });

  if (result.count !== 1) {
    throw createError("Package not found or inactive.", 404);
  }
}

async function getLockedRfi(tx, rfiId) {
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

  return rfi;
}

async function updateRfiWithVersion(tx, rfi, expectedVersion, data) {
  if (!Number.isInteger(expectedVersion) || expectedVersion < 0) {
    throw createError("A valid expectedVersion is required.", 422);
  }

  const result = await tx.rfi.updateMany({
    where: {
      id: rfi.id,
      version: expectedVersion,
    },
    data: {
      ...data,
      version: { increment: 1 },
    },
  });

  if (result.count !== 1) {
    throw createError(
      "This RFI was modified by another request. Refresh and try again.",
      409,
    );
  }

  return tx.rfi.findUnique({
    where: { id: rfi.id },
    include: { package: true, layer: true },
  });
}

function auditSnapshot(rfi) {
  return {
    number: rfi.number,
    status: rfi.status,
    fromChainage: rfi.fromChainage,
    toChainage: rfi.toChainage,
    engineerId: rfi.engineerId,
    scheduledFor: rfi.scheduledFor,
    submittedAt: rfi.submittedAt,
    scheduledAt: rfi.scheduledAt,
    inspectedAt: rfi.inspectedAt,
    approvedAt: rfi.approvedAt,
    rejectedAt: rfi.rejectedAt,
    inspectionNotes: rfi.inspectionNotes,
    rejectionReason: rfi.rejectionReason,
    version: rfi.version,
  };
}

async function writeAudit(tx, actorId, rfi, action, oldValue, newValue) {
  await tx.auditLog.create({
    data: {
      actorId,
      entityType: "RFI",
      entityId: rfi.id,
      action,
      oldValue,
      newValue,
    },
  });
}

async function validateLayerDependency(tx, rfi) {
  const layer = await tx.layer.findUnique({
    where: { id: rfi.layerId },
  });

  if (!layer) {
    throw createError("RFI layer no longer exists.", 404);
  }

  if (layer.order === 1) return;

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

  const missing = findMissingCoverage(
    { from: rfi.fromChainage, to: rfi.toChainage },
    approvedRfis.map((item) => ({
      from: item.fromChainage,
      to: item.toChainage,
    })),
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
      status: { in: OPEN_OR_APPROVED_STATUSES },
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
    { from: rfi.fromChainage, to: rfi.toChainage },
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

  const valid = isValidRfiLength(
    { from: rfi.fromChainage, to: rfi.toChainage },
    approvedRfis.map((item) => ({
      from: item.fromChainage,
      to: item.toChainage,
    })),
  );

  if (!valid) {
    throw createError(
      "RFI length must be at least 100 metres unless it exactly fills a gap shorter than 100 metres between approved stretches.",
      422,
    );
  }
}

async function getRootRfi(tx, rfi) {
  let current = rfi;

  while (current.parentRfiId) {
    const parent = await tx.rfi.findUnique({
      where: { id: current.parentRfiId },
    });

    if (!parent) {
      throw createError("RFI revision history is inconsistent.", 500);
    }

    current = parent;
  }

  return current;
}

async function getNextRevisionNumber(tx, root) {
  const existingRevisions = await tx.rfi.findMany({
    where: { parentRfiId: root.id },
    select: { revisionNumber: true },
  });

  return existingRevisions.reduce(
    (maximum, item) => Math.max(maximum, item.revisionNumber),
    0,
  ) + 1;
}

async function createRejectedRevision(
  tx,
  original,
  root,
  interval,
  actorId,
  revisionNumber,
) {
  const revision = await tx.rfi.create({
    data: {
      number: `${root.number}/R${revisionNumber}`,
      packageId: original.packageId,
      layerId: original.layerId,
      fromChainage: interval.from,
      toChainage: interval.to,
      description: original.description,
      status: "REJECTED",
      createdById: original.createdById,
      engineerId: actorId,
      parentRfiId: root.id,
      revisionNumber,
      rejectionReason:
        "Remaining work from a partial approval requires correction.",
      rejectedAt: new Date(),
    },
  });

  await writeAudit(
    tx,
    actorId,
    revision,
    "CREATE_REJECTED_REVISION",
    null,
    auditSnapshot(revision),
  );

  return revision;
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
      include: { package: true, layer: true },
    });

    await writeAudit(tx, actor.id, rfi, "CREATE", null, auditSnapshot(rfi));

    return rfi;
  });
}

export async function submitRfi(rfiId, input, actor) {
  return prisma.$transaction(async (tx) => {
    const rfi = await getLockedRfi(tx, rfiId);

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

    const updated = await updateRfiWithVersion(
      tx,
      rfi,
      input.expectedVersion,
      {
        status: nextStatus,
        submittedAt: new Date(),
      },
    );

    await writeAudit(
      tx,
      actor.id,
      rfi,
      "SUBMIT",
      auditSnapshot(rfi),
      auditSnapshot(updated),
    );

    return updated;
  });
}

export async function scheduleRfi(rfiId, input, actor) {
  return prisma.$transaction(async (tx) => {
    const rfi = await getLockedRfi(tx, rfiId);
    const nextStatus = transition(rfi.status, "schedule", actor.role);

    const updated = await updateRfiWithVersion(
      tx,
      rfi,
      input.expectedVersion,
      {
        status: nextStatus,
        scheduledFor: input.scheduledFor,
        scheduledAt: new Date(),
        engineerId: actor.id,
      },
    );

    await writeAudit(
      tx,
      actor.id,
      rfi,
      "SCHEDULE",
      auditSnapshot(rfi),
      auditSnapshot(updated),
    );

    return updated;
  });
}

export async function inspectRfi(rfiId, input, actor) {
  return prisma.$transaction(async (tx) => {
    const rfi = await getLockedRfi(tx, rfiId);
    const nextStatus = transition(rfi.status, "inspect", actor.role);

    const updated = await updateRfiWithVersion(
      tx,
      rfi,
      input.expectedVersion,
      {
        status: nextStatus,
        inspectedAt: new Date(),
        inspectionNotes: input.inspectionNotes ?? null,
        engineerId: actor.id,
      },
    );

    await writeAudit(
      tx,
      actor.id,
      rfi,
      "INSPECT",
      auditSnapshot(rfi),
      auditSnapshot(updated),
    );

    return updated;
  });
}

export async function approveRfi(rfiId, input, actor) {
  return prisma.$transaction(async (tx) => {
    const rfi = await getLockedRfi(tx, rfiId);
    const nextStatus = transition(rfi.status, "approve", actor.role);

    const updated = await updateRfiWithVersion(
      tx,
      rfi,
      input.expectedVersion,
      {
        status: nextStatus,
        approvedAt: new Date(),
        engineerId: actor.id,
      },
    );

    await writeAudit(
      tx,
      actor.id,
      rfi,
      "APPROVE",
      auditSnapshot(rfi),
      auditSnapshot(updated),
    );

    return updated;
  });
}

export async function rejectRfi(rfiId, input, actor) {
  return prisma.$transaction(async (tx) => {
    const rfi = await getLockedRfi(tx, rfiId);
    const nextStatus = transition(rfi.status, "reject", actor.role);

    const updated = await updateRfiWithVersion(
      tx,
      rfi,
      input.expectedVersion,
      {
        status: nextStatus,
        rejectedAt: new Date(),
        rejectionReason: input.rejectionReason,
        engineerId: actor.id,
      },
    );

    await writeAudit(
      tx,
      actor.id,
      rfi,
      "REJECT",
      auditSnapshot(rfi),
      auditSnapshot(updated),
    );

    return updated;
  });
}

export async function partiallyApproveRfi(rfiId, input, actor) {
  return prisma.$transaction(async (tx) => {
    const rfi = await getLockedRfi(tx, rfiId);
    transition(rfi.status, "partiallyApprove", actor.role);

    const approvedFrom = input.approvedFromChainage;
    const approvedTo = input.approvedToChainage;

    if (
      approvedFrom < rfi.fromChainage ||
      approvedTo > rfi.toChainage ||
      approvedFrom >= approvedTo
    ) {
      throw createError(
        "Approved range must be within the original RFI range.",
        422,
      );
    }

    if (
      approvedFrom === rfi.fromChainage &&
      approvedTo === rfi.toChainage
    ) {
      throw createError(
        "The approved range covers the entire RFI. Use the approve action instead.",
        422,
      );
    }

    const root = await getRootRfi(tx, rfi);
    let nextRevision = await getNextRevisionNumber(tx, root);
    const oldValue = auditSnapshot(rfi);

    const updated = await updateRfiWithVersion(
      tx,
      rfi,
      input.expectedVersion,
      {
        fromChainage: approvedFrom,
        toChainage: approvedTo,
        status: "APPROVED",
        approvedAt: new Date(),
        engineerId: actor.id,
      },
    );

    const rejectedRevisions = [];

    if (rfi.fromChainage < approvedFrom) {
      rejectedRevisions.push(
        await createRejectedRevision(
          tx,
          rfi,
          root,
          { from: rfi.fromChainage, to: approvedFrom },
          actor.id,
          nextRevision++,
        ),
      );
    }

    if (approvedTo < rfi.toChainage) {
      rejectedRevisions.push(
        await createRejectedRevision(
          tx,
          rfi,
          root,
          { from: approvedTo, to: rfi.toChainage },
          actor.id,
          nextRevision++,
        ),
      );
    }

    await writeAudit(
      tx,
      actor.id,
      rfi,
      "PARTIAL_APPROVE",
      oldValue,
      {
        ...auditSnapshot(updated),
        createdRejectedRevisionIds: rejectedRevisions.map((item) => item.id),
      },
    );

    return {
      rfi: updated,
      rejectedRevisions,
    };
  });
}

export async function resubmitRfi(rfiId, input, actor) {
  return prisma.$transaction(async (tx) => {
    const rejectedRfi = await getLockedRfi(tx, rfiId);

    if (rejectedRfi.createdById !== actor.id) {
      throw createError(
        "You can only resubmit RFIs created by your account.",
        403,
      );
    }

    transition(rejectedRfi.status, "resubmit", actor.role);

    const root = await getRootRfi(tx, rejectedRfi);

    const newerMatchingRevision = await tx.rfi.findFirst({
      where: {
        parentRfiId: root.id,
        revisionNumber: { gt: rejectedRfi.revisionNumber },
        fromChainage: rejectedRfi.fromChainage,
        toChainage: rejectedRfi.toChainage,
      },
    });

    if (newerMatchingRevision) {
      throw createError(
        "This rejected revision has already been resubmitted.",
        409,
      );
    }

    const revisionNumber = await getNextRevisionNumber(tx, root);

    const consumedSource = await updateRfiWithVersion(
      tx,
      rejectedRfi,
      input.expectedVersion,
      {},
    );

    await writeAudit(
      tx,
      actor.id,
      rejectedRfi,
      "RESUBMIT_SOURCE",
      auditSnapshot(rejectedRfi),
      auditSnapshot(consumedSource),
    );

    const revision = {
      number: `${root.number}/R${revisionNumber}`,
      packageId: rejectedRfi.packageId,
      layerId: rejectedRfi.layerId,
      fromChainage: rejectedRfi.fromChainage,
      toChainage: rejectedRfi.toChainage,
    };

    await validateLayerDependency(tx, revision);
    await validateNoOverlap(tx, revision);
    await validateMinimumLength(tx, revision);

    const updated = await tx.rfi.create({
      data: {
        ...revision,
        description: rejectedRfi.description,
        status: "SUBMITTED",
        createdById: actor.id,
        parentRfiId: root.id,
        revisionNumber,
        submittedAt: new Date(),
        version: 1,
      },
      include: { package: true, layer: true },
    });

    await writeAudit(
      tx,
      actor.id,
      updated,
      "RESUBMIT_REVISION",
      null,
      auditSnapshot(updated),
    );

    return updated;
  });
}
