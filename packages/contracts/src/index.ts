import { z } from "zod";

export const localeSchema = z.enum(["en", "vi"]);
export type Locale = z.infer<typeof localeSchema>;

export const roleSchema = z.enum(["learner", "mentor", "instructor", "investor", "organization_admin", "platform_admin"]);
export type Role = z.infer<typeof roleSchema>;

export const trustLabelSchema = z.enum(["self_declared", "document_checked", "related_party_confirmed", "system_recorded"]);
export type TrustLabel = z.infer<typeof trustLabelSchema>;

export const healthResponseSchema = z.object({
  status: z.literal("ok"),
  service: z.literal("brewrise-api"),
  version: z.string(),
});
export type HealthResponse = z.infer<typeof healthResponseSchema>;

export const apiErrorSchema = z.object({
  code: z.string(),
  message: z.string().optional(),
});
export type ApiError = z.infer<typeof apiErrorSchema>;
