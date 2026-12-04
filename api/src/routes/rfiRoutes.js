import { Router } from "express";
import {
  listRfisController,
  createRfiController,
  submitRfiController,
  scheduleRfiController,
  inspectRfiController,
  approveRfiController,
  rejectRfiController,
  partiallyApproveRfiController,
  resubmitRfiController,
} from "../controllers/rfiController.js";
import {
  getPackageProgressController,
  getPackageStripController,
} from "../controllers/progressController.js";
import {
  upsertPlanEntryController,
  uploadPlanCsvController,
  getPackageDashboardController,
} from "../controllers/planController.js";
import { authenticate, authorize } from "../middleware/auth.js";
import { validateBody } from "../middleware/validate.js";
import {
  createRfiSchema,
  submitRfiSchema,
  scheduleRfiSchema,
  inspectRfiSchema,
  approveRfiSchema,
  rejectRfiSchema,
  partiallyApproveRfiSchema,
  resubmitRfiSchema,
} from "../validators/rfi.js";
import {
  createPlanEntrySchema,
  uploadPlanCsvSchema,
} from "../validators/plans.js";

const router = Router();

router.use(authenticate);

router.get("/", listRfisController);

router.get(
  "/packages/:packageId/progress",
  authorize("PM"),
  getPackageProgressController,
);

router.get(
  "/packages/:packageId/strip",
  authorize("PM"),
  getPackageStripController,
);

router.get(
  "/packages/:packageId/dashboard",
  authorize("PM"),
  getPackageDashboardController,
);

router.post(
  "/packages/:packageId/plans",
  authorize("PM"),
  validateBody(createPlanEntrySchema),
  upsertPlanEntryController,
);

router.post(
  "/packages/:packageId/plans/csv",
  authorize("PM"),
  validateBody(uploadPlanCsvSchema),
  uploadPlanCsvController,
);

router.post(
  "/",
  authorize("CONTRACTOR"),
  validateBody(createRfiSchema),
  createRfiController,
);

router.post(
  "/:id/submit",
  authorize("CONTRACTOR"),
  validateBody(submitRfiSchema),
  submitRfiController,
);

router.post(
  "/:id/schedule",
  authorize("ENGINEER"),
  validateBody(scheduleRfiSchema),
  scheduleRfiController,
);

router.post(
  "/:id/inspect",
  authorize("ENGINEER"),
  validateBody(inspectRfiSchema),
  inspectRfiController,
);

router.post(
  "/:id/approve",
  authorize("ENGINEER"),
  validateBody(approveRfiSchema),
  approveRfiController,
);

router.post(
  "/:id/reject",
  authorize("ENGINEER"),
  validateBody(rejectRfiSchema),
  rejectRfiController,
);

router.post(
  "/:id/partially-approve",
  authorize("ENGINEER"),
  validateBody(partiallyApproveRfiSchema),
  partiallyApproveRfiController,
);

router.post(
  "/:id/resubmit",
  authorize("CONTRACTOR"),
  validateBody(resubmitRfiSchema),
  resubmitRfiController,
);

export default router;