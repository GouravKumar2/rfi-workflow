import {
  createRfi,
  submitRfi,
  scheduleRfi,
  inspectRfi,
  approveRfi,
  rejectRfi,
  partiallyApproveRfi,
  resubmitRfi,
} from "../services/rfiService.js";
import { listRfis } from "../services/rfiQueryService.js";

export async function listRfisController(req, res) {
  const rfis = await listRfis(req.user, {
    packageId: req.query.packageId,
    status: req.query.status,
  });

  return res.status(200).json({
    success: true,
    rfis,
  });
}

export async function createRfiController(req, res) {
  const rfi = await createRfi(req.body, req.user);

  return res.status(201).json({
    success: true,
    message: "RFI draft created successfully.",
    rfi,
  });
}

export async function submitRfiController(req, res) {
  const rfi = await submitRfi(req.params.id, req.body, req.user);

  return res.status(200).json({
    success: true,
    message: "RFI submitted successfully.",
    rfi,
  });
}

export async function scheduleRfiController(req, res) {
  const rfi = await scheduleRfi(req.params.id, req.body, req.user);

  return res.status(200).json({
    success: true,
    message: "RFI scheduled successfully.",
    rfi,
  });
}

export async function inspectRfiController(req, res) {
  const rfi = await inspectRfi(req.params.id, req.body, req.user);

  return res.status(200).json({
    success: true,
    message: "RFI inspection recorded successfully.",
    rfi,
  });
}

export async function approveRfiController(req, res) {
  const rfi = await approveRfi(req.params.id, req.body, req.user);

  return res.status(200).json({
    success: true,
    message: "RFI approved successfully.",
    rfi,
  });
}

export async function rejectRfiController(req, res) {
  const rfi = await rejectRfi(req.params.id, req.body, req.user);

  return res.status(200).json({
    success: true,
    message: "RFI rejected successfully.",
    rfi,
  });
}

export async function partiallyApproveRfiController(req, res) {
  const result = await partiallyApproveRfi(
    req.params.id,
    req.body,
    req.user,
  );

  return res.status(200).json({
    success: true,
    message: "RFI partially approved successfully.",
    ...result,
  });
}

export async function resubmitRfiController(req, res) {
  const rfi = await resubmitRfi(req.params.id, req.body, req.user);

  return res.status(201).json({
    success: true,
    message: "RFI revision submitted successfully.",
    rfi,
  });
}