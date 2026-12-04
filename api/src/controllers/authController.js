import { authenticateUser } from "../services/authService.js";

export async function login(req, res) {
  const result = await authenticateUser(
    req.body.email,
    req.body.password
  );

  if (!result) {
    return res.status(401).json({
      success: false,
      message: "Invalid email or password."
    });
  }

  return res.status(200).json({
    success: true,
    message: "Login successful.",
    token: result.token,
    user: result.user
  });
}

export async function getCurrentUser(req, res) {
  return res.status(200).json({
    success: true,
    user: req.user
  });
}