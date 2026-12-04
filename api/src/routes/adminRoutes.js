import { Router } from "express";
import {
  createUserController,
  listUsersController,
} from "../controllers/adminController.js";
import { authenticate, authorize } from "../middleware/auth.js";
import { validateBody } from "../middleware/validate.js";
import { createUserSchema } from "../validators/admin.js";

const router = Router();

router.use(authenticate, authorize("ADMIN"));

router.get("/users", listUsersController);
router.post("/users", validateBody(createUserSchema), createUserController);

export default router;