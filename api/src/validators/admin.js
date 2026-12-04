import { z } from "zod";

export const createUserSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.email().trim().toLowerCase(),
  password: z.string().min(8).max(128),
  role: z.enum(["ADMIN", "CONTRACTOR", "ENGINEER", "PM"]),
  packageIds: z.array(z.uuid()).default([]),
}).strict().superRefine((data, context) => {
  if (data.role === "CONTRACTOR" && data.packageIds.length === 0) {
    context.addIssue({
      code: "custom",
      path: ["packageIds"],
      message: "Contractors must be assigned to at least one package.",
    });
  }
});