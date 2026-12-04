export function parsePlanCsv(csvText) {
  const lines = csvText
    .replace(/^\uFEFF/, "")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  if (lines.length < 2) {
    throw new Error("CSV must contain a header and at least one data row.");
  }

  const headers = lines[0].split(",").map((value) => value.trim());

  if (
    headers.length !== 3 ||
    headers[0] !== "month" ||
    headers[1] !== "layerCode" ||
    headers[2] !== "plannedKm"
  ) {
    throw new Error("CSV headers must be exactly: month,layerCode,plannedKm.");
  }

  return lines.slice(1).map((line, index) => {
    const columns = line.split(",").map((value) => value.trim());

    if (columns.length !== 3 || columns.some((value) => value === "")) {
      throw new Error(`Invalid CSV row ${index + 2}.`);
    }

    const [month, layerCode, rawPlannedKm] = columns;
    const plannedKm = Number(rawPlannedKm);

    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) {
      throw new Error(`Invalid month on CSV row ${index + 2}.`);
    }

    if (!/^[A-Za-z0-9_-]+$/.test(layerCode)) {
      throw new Error(`Invalid layer code on CSV row ${index + 2}.`);
    }

    if (!Number.isFinite(plannedKm) || plannedKm <= 0 || plannedKm > 20) {
      throw new Error(`plannedKm on CSV row ${index + 2} must be greater than 0 and at most 20.`);
    }

    return { month, layerCode, plannedKm };
  });
}

function monthKey(date) {
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
}

function monthStart(key) {
  const [year, month] = key.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, 1));
}

function monthEnd(key) {
  const start = monthStart(key);
  return new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 0, 23, 59, 59, 999));
}

export function buildPlanActualSeries(planEntries, approvedRfis, now = new Date()) {
  const planByMonth = new Map();
  const actualByMonth = new Map();

  for (const entry of planEntries) {
    const key = monthKey(new Date(entry.month));
    planByMonth.set(key, (planByMonth.get(key) ?? 0) + Number(entry.plannedKm));
  }

  for (const rfi of approvedRfis) {
    if (!rfi.approvedAt) continue;

    const key = monthKey(new Date(rfi.approvedAt));
    const metres = rfi.toChainage - rfi.fromChainage;
    actualByMonth.set(key, (actualByMonth.get(key) ?? 0) + metres / 1000);
  }

  const keys = new Set([...planByMonth.keys(), ...actualByMonth.keys()]);
  keys.add(monthKey(now));

  const sortedMonths = [...keys].sort();
  let plannedCumulativeKm = 0;
  let actualCumulativeKm = 0;

  const series = sortedMonths.map((month) => {
    plannedCumulativeKm += planByMonth.get(month) ?? 0;
    actualCumulativeKm += actualByMonth.get(month) ?? 0;

    return {
      month,
      plannedMonthlyKm: Number((planByMonth.get(month) ?? 0).toFixed(3)),
      actualMonthlyKm: Number((actualByMonth.get(month) ?? 0).toFixed(3)),
      plannedCumulativeKm: Number(plannedCumulativeKm.toFixed(3)),
      actualCumulativeKm: Number(actualCumulativeKm.toFixed(3)),
    };
  });

  const actualTodayKm = approvedRfis.reduce((total, rfi) => {
    if (!rfi.approvedAt || new Date(rfi.approvedAt) > now) return total;
    return total + (rfi.toChainage - rfi.fromChainage) / 1000;
  }, 0);

  let plannedBeforeMonth = 0;
  let plannedDateForActual = null;

  for (const month of sortedMonths) {
    const monthlyPlan = planByMonth.get(month) ?? 0;

    if (monthlyPlan > 0 && actualTodayKm <= plannedBeforeMonth + monthlyPlan) {
      const fraction = Math.max(0, (actualTodayKm - plannedBeforeMonth) / monthlyPlan);
      const start = monthStart(month);
      const end = monthEnd(month);
      const duration = end.getTime() - start.getTime();

      plannedDateForActual = new Date(start.getTime() + duration * fraction);
      break;
    }

    plannedBeforeMonth += monthlyPlan;
  }

  const daysBehind = plannedDateForActual
    ? Math.floor((now.getTime() - plannedDateForActual.getTime()) / 86400000)
    : null;

  const totalPlannedKm = planEntries.reduce(
    (total, entry) => total + Number(entry.plannedKm),
    0,
  );

  return {
    series,
    actualTodayKm: Number(actualTodayKm.toFixed(3)),
    totalPlannedKm: Number(totalPlannedKm.toFixed(3)),
    planShortfallKm: Number(Math.max(0, actualTodayKm - totalPlannedKm).toFixed(3)),
    plannedDateForActual: plannedDateForActual?.toISOString() ?? null,
    daysBehind,
  };
}

export function findStuckStretches(rfis, layers, now = new Date()) {
  const orderedLayers = [...layers].sort((a, b) => a.order - b.order);
  const stuckApprovals = [];
  const waitingInspections = [];
  const thirtyDaysAgo = now.getTime() - 30 * 86400000;
  const fortyEightHoursAgo = now.getTime() - 48 * 3600000;

  for (const rfi of rfis) {
    if (rfi.status === "APPROVED" && rfi.approvedAt) {
      const approvedAt = new Date(rfi.approvedAt);

      if (approvedAt.getTime() <= thirtyDaysAgo) {
        const layer = orderedLayers.find((item) => item.id === rfi.layerId);
        const nextLayer = orderedLayers.find(
          (item) => item.order === (layer?.order ?? -1) + 1,
        );

        if (nextLayer) {
          const nextLayerStarted = rfis.some((candidate) => {
            if (
              candidate.layerId !== nextLayer.id ||
              candidate.status === "DRAFT"
            ) {
              return false;
            }

            return (
              candidate.fromChainage < rfi.toChainage &&
              candidate.toChainage > rfi.fromChainage
            );
          });

          if (!nextLayerStarted) {
            stuckApprovals.push({
              rfiId: rfi.id,
              rfiNumber: rfi.number,
              layerId: layer.id,
              layerName: layer.name,
              nextLayerId: nextLayer.id,
              nextLayerName: nextLayer.name,
              fromChainage: rfi.fromChainage,
              toChainage: rfi.toChainage,
              approvedAt: rfi.approvedAt,
              ageDays: Math.floor((now.getTime() - approvedAt.getTime()) / 86400000),
            });
          }
        }
      }
    }

    if (
      ["SUBMITTED", "SCHEDULED"].includes(rfi.status) &&
      rfi.submittedAt &&
      new Date(rfi.submittedAt).getTime() <= fortyEightHoursAgo
    ) {
      waitingInspections.push({
        rfiId: rfi.id,
        rfiNumber: rfi.number,
        layerId: rfi.layerId,
        fromChainage: rfi.fromChainage,
        toChainage: rfi.toChainage,
        status: rfi.status,
        submittedAt: rfi.submittedAt,
        waitingHours: Math.floor(
          (now.getTime() - new Date(rfi.submittedAt).getTime()) / 3600000,
        ),
      });
    }
  }

  return { stuckApprovals, waitingInspections };
}