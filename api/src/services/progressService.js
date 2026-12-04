
import { prisma } from "../lib/prisma.js";
import {
  buildChainageSegments,
  getApprovedIntervals,
  totalLength,
} from "../domain/progress.js";

function createError(message, statusCode) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

async function getPackageOrThrow(packageId) {
  const packageRecord = await prisma.roadPackage.findUnique({
    where: { id: packageId },
    select: {
      id: true,
      code: true,
      startChainage: true,
      endChainage: true,
      active: true,
    },
  });

  if (!packageRecord || !packageRecord.active) {
    throw createError("Package not found or inactive.", 404);
  }

  return packageRecord;
}

async function getActiveLayers() {
  return prisma.layer.findMany({
    where: { active: true },
    orderBy: { order: "asc" },
    select: {
      id: true,
      code: true,
      name: true,
      order: true,
    },
  });
}

export async function getPackageProgress(packageId) {
  const packageRecord = await getPackageOrThrow(packageId);
  const layers = await getActiveLayers();

  const approvedRfis = await prisma.rfi.findMany({
    where: {
      packageId,
      status: "APPROVED",
    },
    select: {
      layerId: true,
      fromChainage: true,
      toChainage: true,
      status: true,
    },
  });

  const packageLengthMetres =
    packageRecord.endChainage - packageRecord.startChainage;

  const progress = layers.map((layer) => {
    const layerRfis = approvedRfis.filter(
      (rfi) => rfi.layerId === layer.id,
    );

    const mergedIntervals = getApprovedIntervals(layerRfis);
    const approvedMetres = totalLength(mergedIntervals);

    return {
      layerId: layer.id,
      layerCode: layer.code,
      layerName: layer.name,
      order: layer.order,
      approvedMetres,
      kmDone: Number((approvedMetres / 1000).toFixed(3)),
      packageLengthMetres,
      completionPercent: packageLengthMetres > 0
        ? Number(((approvedMetres / packageLengthMetres) * 100).toFixed(2))
        : 0,
      approvedIntervals: mergedIntervals.map((interval) => ({
        fromChainage: interval.from,
        toChainage: interval.to,
      })),
    };
  });

  return {
    package: {
      id: packageRecord.id,
      code: packageRecord.code,
      startChainage: packageRecord.startChainage,
      endChainage: packageRecord.endChainage,
      lengthMetres: packageLengthMetres,
    },
    progress,
  };
}

export async function getPackageStrip(packageId) {
  const packageRecord = await getPackageOrThrow(packageId);
  const layers = await getActiveLayers();

  const rfis = await prisma.rfi.findMany({
    where: { packageId },
    orderBy: [
      { fromChainage: "asc" },
      { toChainage: "asc" },
      { createdAt: "asc" },
    ],
    select: {
      id: true,
      number: true,
      layerId: true,
      fromChainage: true,
      toChainage: true,
      status: true,
    },
  });

  const stripLayers = layers.map((layer) => {
    const layerRfis = rfis.filter((rfi) => rfi.layerId === layer.id);

    return {
      layerId: layer.id,
      layerCode: layer.code,
      layerName: layer.name,
      order: layer.order,
      segments: buildChainageSegments(
        packageRecord.startChainage,
        packageRecord.endChainage,
        layerRfis,
      ),
    };
  });

  return {
    package: {
      id: packageRecord.id,
      code: packageRecord.code,
      startChainage: packageRecord.startChainage,
      endChainage: packageRecord.endChainage,
    },
    layers: stripLayers,
  };
}
