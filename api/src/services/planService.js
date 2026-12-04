import { prisma } from "../lib/prisma.js";
import { parsePlanCsv, buildPlanActualSeries, findStuckStretches } from "../domain/planAnalytics.js";

function createError(message, statusCode) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

function monthDate(month) {
  return new Date(`${month}-01T00:00:00.000Z`);
}

async function getPackageOrThrow(tx, packageId) {
  const packageRecord = await tx.roadPackage.findUnique({
    where: { id: packageId },
  });

  if (!packageRecord || !packageRecord.active) {
    throw createError("Package not found or inactive.", 404);
  }

  return packageRecord;
}

async function savePlanEntry(tx, input, actor) {
  const layer = await tx.layer.findUnique({
    where: { id: input.layerId },
  });

  if (!layer || !layer.active) {
    throw createError("Layer not found or inactive.", 404);
  }

  const month = monthDate(input.month);

  const existing = await tx.monthlyPlanEntry.findUnique({
    where: {
      packageId_layerId_month: {
        packageId: input.packageId,
        layerId: layer.id,
        month,
      },
    },
  });

  const entry = await tx.monthlyPlanEntry.upsert({
    where: {
      packageId_layerId_month: {
        packageId: input.packageId,
        layerId: layer.id,
        month,
      },
    },
    create: {
      packageId: input.packageId,
      layerId: layer.id,
      month,
      plannedKm: input.plannedKm,
      uploadedById: actor.id,
    },
    update: {
      plannedKm: input.plannedKm,
      uploadedById: actor.id,
    },
    include: {
      layer: { select: { id: true, code: true, name: true } },
    },
  });

  await tx.auditLog.create({
    data: {
      actorId: actor.id,
      entityType: "MONTHLY_PLAN",
      entityId: entry.id,
      action: existing ? "UPDATE" : "CREATE",
      oldValue: existing
        ? { plannedKm: Number(existing.plannedKm), month: existing.month }
        : null,
      newValue: {
        plannedKm: Number(entry.plannedKm),
        month: entry.month,
        packageId: entry.packageId,
        layerId: entry.layerId,
      },
    },
  });

  return entry;
}

export async function upsertPlanEntry(packageId, input, actor) {
  return prisma.$transaction(async (tx) => {
    await getPackageOrThrow(tx, packageId);

    return savePlanEntry(
      tx,
      { ...input, packageId },
      actor,
    );
  });
}

export async function uploadPlanCsv(packageId, csvText, actor) {
  const parsedRows = parsePlanCsv(csvText);

  return prisma.$transaction(async (tx) => {
    await getPackageOrThrow(tx, packageId);

    const layers = await tx.layer.findMany({
      where: { active: true },
      select: { id: true, code: true },
    });

    const layerByCode = new Map(layers.map((layer) => [layer.code, layer]));
    const seen = new Set();

    for (const row of parsedRows) {
      const layer = layerByCode.get(row.layerCode);

      if (!layer) {
        throw createError(`Unknown or inactive layer code: ${row.layerCode}.`, 422);
      }

      const key = `${row.month}:${layer.id}`;

      if (seen.has(key)) {
        throw createError(
          `CSV contains duplicate entries for ${row.layerCode} in ${row.month}.`,
          422,
        );
      }

      seen.add(key);
    }

    const saved = [];

    for (const row of parsedRows) {
      const layer = layerByCode.get(row.layerCode);

      saved.push(
        await savePlanEntry(
          tx,
          {
            packageId,
            layerId: layer.id,
            month: row.month,
            plannedKm: row.plannedKm,
          },
          actor,
        ),
      );
    }

    return saved;
  });
}

export async function getPackageDashboard(packageId, now = new Date()) {
  const packageRecord = await prisma.roadPackage.findUnique({
    where: { id: packageId },
    select: { id: true, code: true, active: true },
  });

  if (!packageRecord || !packageRecord.active) {
    throw createError("Package not found or inactive.", 404);
  }

  const [layers, plans, rfis] = await Promise.all([
    prisma.layer.findMany({
      where: { active: true },
      orderBy: { order: "asc" },
      select: { id: true, code: true, name: true, order: true },
    }),
    prisma.monthlyPlanEntry.findMany({
      where: { packageId },
      orderBy: [{ month: "asc" }, { layer: { order: "asc" } }],
      select: {
        id: true,
        layerId: true,
        month: true,
        plannedKm: true,
      },
    }),
    prisma.rfi.findMany({
      where: { packageId },
      select: {
        id: true,
        number: true,
        layerId: true,
        fromChainage: true,
        toChainage: true,
        status: true,
        approvedAt: true,
        submittedAt: true,
      },
    }),
  ]);

  const layerDashboards = layers.map((layer) => {
    const layerPlans = plans.filter((entry) => entry.layerId === layer.id);
    const layerRfis = rfis.filter((rfi) => rfi.layerId === layer.id);
    const approvedRfis = layerRfis.filter(
      (rfi) => rfi.status === "APPROVED" && rfi.approvedAt,
    );

    return {
      layer: {
        id: layer.id,
        code: layer.code,
        name: layer.name,
        order: layer.order,
      },
      ...buildPlanActualSeries(layerPlans, approvedRfis, now),
    };
  });

  const stuck = findStuckStretches(rfis, layers, now);

  return {
    package: packageRecord,
    layers: layerDashboards,
    stuck,
  };
}