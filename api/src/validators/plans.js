import { z } from "zod";

const monthPattern = /^\d{4}-(0[1-9]|1[0-2])$/;

export const createPlanEntrySchema = z.object({
  layerId: z.string().uuid(),
  month: z.string().regex(monthPattern, "Month must use YYYY-MM format."),
  plannedKm: z.coerce.number().positive().max(20),
}).strict();

export const uploadPlanCsvSchema = z.object({
  csvText: z.string().min(1, "CSV content is required.").max(500000),
}).strict();