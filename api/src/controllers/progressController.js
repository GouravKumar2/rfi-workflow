
import {
  getPackageProgress,
  getPackageStrip,
} from "../services/progressService.js";

export async function getPackageProgressController(req, res) {
  const result = await getPackageProgress(req.params.packageId);

  return res.status(200).json({
    success: true,
    ...result,
  });
}

export async function getPackageStripController(req, res) {
  const result = await getPackageStrip(req.params.packageId);

  return res.status(200).json({
    success: true,
    ...result,
  });
}
