
import { z } from "zod";

const chainageSchema = z.number()
  .int("Chainage must be an integer number of metres")
  .min(0, "Chainage cannot be negative");

const expectedVersionSchema = z.number()
  .int("Expected version must be an integer")
  .min(0, "Expected version cannot be negative");

const versionedSchema = z.object({
  expectedVersion: expectedVersionSchema,
}).strict();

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

export const submitRfiSchema = versionedSchema;

export const scheduleRfiSchema = versionedSchema.extend({
  scheduledFor: z.coerce.date(),
}).strict();

export const inspectRfiSchema = versionedSchema.extend({
  inspectionNotes: z.string().trim().max(5000).optional(),
}).strict();

export const approveRfiSchema = versionedSchema;

export const rejectRfiSchema = versionedSchema.extend({
  rejectionReason: z.string().trim().min(10).max(5000),
}).strict();

export const partiallyApproveRfiSchema = versionedSchema.extend({
  approvedFromChainage: chainageSchema,
  approvedToChainage: chainageSchema,
}).strict().refine(
  (data) => data.approvedToChainage > data.approvedFromChainage,
  {
    message: "Approved end chainage must be greater than start chainage",
    path: ["approvedToChainage"],
  },
);

export const resubmitRfiSchema = versionedSchema;
