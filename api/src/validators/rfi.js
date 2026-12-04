
import { z } from "zod";

const chainageSchema = z.number()
  .int("Chainage must be an integer number of metres")
  .min(0, "Chainage cannot be negative");

export const createRfiSchema = z.object({
  packageId: z.uuid(),
  layerId: z.uuid(),
  fromChainage: chainageSchema,
  toChainage: chainageSchema,
  description: z.string().trim().min(10).max(5000),
}).strict().refine(
  (data) => data.toChainage > data.fromChainage,
  {
    message: "End chainage must be greater than start chainage",
    path: ["toChainage"],
  },
);

export const submitRfiSchema = z.object({}).strict();

export const scheduleRfiSchema = z.object({
  scheduledFor: z.coerce.date(),
}).strict();

export const inspectRfiSchema = z.object({
  inspectionNotes: z.string().trim().max(5000).optional(),
}).strict();

export const approveRfiSchema = z.object({}).strict();

export const rejectRfiSchema = z.object({
  rejectionReason: z.string().trim().min(10).max(5000),
}).strict();

export const partiallyApproveRfiSchema = z.object({
  approvedFromChainage: chainageSchema,
  approvedToChainage: chainageSchema,
}).strict().refine(
  (data) => data.approvedToChainage > data.approvedFromChainage,
  {
    message: "Approved end chainage must be greater than start chainage",
    path: ["approvedToChainage"],
  },
);

export const resubmitRfiSchema = z.object({}).strict();
