import { Router } from "express";
import {
  createRfiController,
  submitRfiController
} from "../controllers/rfiController.js";
import { authenticate, authorize } from "../middleware/auth.js";
import { validateBody } from "../middleware/validate.js";
import {
  createRfiSchema,
  submitRfiSchema
} from "../validators/rfi.js";

const router = Router();

router.use(authenticate);

router.post(
  "/",
  authorize("CONTRACTOR"),
  validateBody(createRfiSchema),
  createRfiController
);

router.post(
  "/:id/submit",
  authorize("CONTRACTOR"),
  validateBody(submitRfiSchema),
  submitRfiController
);

export default router;