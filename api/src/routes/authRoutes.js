import { Router } from "express";
import { login, getCurrentUser } from "../controllers/authController.js";
import { authenticate } from "../middleware/auth.js";
import { validateBody } from "../middleware/validate.js";
import { loginSchema } from "../validators/auth.js";

const router = Router();

router.post("/login", validateBody(loginSchema), login);
router.get("/me", authenticate, getCurrentUser);

export default router;