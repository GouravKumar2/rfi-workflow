import {
  createRfi,
  submitRfi
} from "../services/rfiService.js";

export async function createRfiController(req, res) {
  const rfi = await createRfi(req.body, req.user);

  return res.status(201).json({
    success: true,
    message: "RFI draft created successfully.",
    rfi
  });
}

export async function submitRfiController(req, res) {
  const rfi = await submitRfi(req.params.id, req.user);

  return res.status(200).json({
    success: true,
    message: "RFI submitted successfully.",
    rfi
  });
}