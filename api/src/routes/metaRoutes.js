import { Router } from "express";
import { getWorkspaceMetadataController } from "../controllers/metaController.js";
import { authenticate } from "../middleware/auth.js";

const router = Router();

router.use(authenticate);
router.get("/", getWorkspaceMetadataController);

export default router;