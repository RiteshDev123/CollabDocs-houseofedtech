import { z } from "zod";
import { LIMITS } from "./constants";

export const signupSchema = z.object({
  name: z.string().trim().min(1).max(LIMITS.maxNameLength),
  email: z.string().trim().email().max(LIMITS.maxEmailLength),
  password: z
    .string()
    .min(LIMITS.minPasswordLength)
    .max(LIMITS.maxPasswordLength),
});

export const loginSchema = z.object({
  email: z.string().trim().email().max(LIMITS.maxEmailLength),
  password: z.string().min(1).max(LIMITS.maxPasswordLength),
});

export const syncOpSchema = z.object({
  id: z.string().uuid(),
  clientId: z.string().min(8).max(64),
  lamport: z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER),
  baseRevision: z.number().int().nonnegative(),
  opType: z.enum(["SET_TITLE", "SET_CONTENT"]),
  payload: z.object({
    title: z.string().max(LIMITS.maxTitleLength).optional(),
    content: z.string().max(LIMITS.maxContentLength).optional(),
  }),
});

export const syncPushSchema = z.object({
  ops: z.array(syncOpSchema).min(1).max(LIMITS.maxOpsPerSync),
});

export const createDocumentSchema = z.object({
  title: z.string().trim().max(LIMITS.maxTitleLength).optional(),
  content: z.string().max(LIMITS.maxContentLength).optional(),
});

export const inviteMemberSchema = z.object({
  email: z.string().trim().email().max(LIMITS.maxEmailLength),
  role: z.enum(["EDITOR", "VIEWER"]),
});

export const updateMemberSchema = z.object({
  role: z.enum(["EDITOR", "VIEWER"]),
});

export const createVersionSchema = z.object({
  label: z.string().trim().max(LIMITS.maxLabelLength).optional(),
});

export const aiTextSchema = z.object({
  content: z.string().min(1).max(LIMITS.maxContentLength),
  instruction: z.string().trim().max(500).optional(),
});

export type SyncOpInput = z.infer<typeof syncOpSchema>;
