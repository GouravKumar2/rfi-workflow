import { createUser, } from "../services/userService.js";
import { listUsers } from "../services/rfiQueryService.js";

export async function createUserController(req, res) {
  const user = await createUser(req.body, req.user);

  return res.status(201).json({
    success: true,
    message: "User created successfully.",
    user,
  });
}

export async function listUsersController(req, res) {
  const users = await listUsers();

  return res.status(200).json({
    success: true,
    users,
  });
}