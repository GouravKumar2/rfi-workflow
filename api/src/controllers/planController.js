import {
  upsertPlanEntry,
  uploadPlanCsv,
  getPackageDashboard,
} from "../services/planService.js";

export async function upsertPlanEntryController(req, res) {
  const entry = await upsertPlanEntry(
    req.params.packageId,
    req.body,
    req.user,
  );

  return res.status(200).json({
    success: true,
    entry,
  });
}

export async function uploadPlanCsvController(req, res) {
  const entries = await uploadPlanCsv(
    req.params.packageId,
    req.body.csvText,
    req.user,
  );

  return res.status(200).json({
    success: true,
    count: entries.length,
    entries,
  });
}

export async function getPackageDashboardController(req, res) {
  const dashboard = await getPackageDashboard(req.params.packageId);

  return res.status(200).json({
    success: true,
    ...dashboard,
  });
}