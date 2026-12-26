import { z } from 'zod';
import { UserRoleSchema } from './enums';

export const JwtPayloadSchema = z.object({
  sub: z.string().uuid(),
  role: UserRoleSchema,
  iat: z.number().int().optional(),
  exp: z.number().int().optional(),
});
export type JwtPayload = z.infer<typeof JwtPayloadSchema>;

export const StudentProfileSchema = z.object({
  userId: z.string().uuid(),
  rollNumber: z.string().min(1).max(50),
  branch: z.string().min(1).max(50),
  batchYear: z.number().int().min(2000).max(2100),
  currentCgpa: z.number().min(0).max(10),
  activeBacklogs: z.number().int().min(0),
  updatedAt: z.string(),
});
export type StudentProfile = z.infer<typeof StudentProfileSchema>;

export const UserProfileResponseSchema = z.object({
  id: z.string().uuid(),
  email: z.string().email(),
  fullName: z.string().min(1),
  role: UserRoleSchema,
  isActive: z.boolean(),
  studentProfile: StudentProfileSchema.nullable(),
});
export type UserProfileResponse = z.infer<typeof UserProfileResponseSchema>;

export const AccessTokenResponseSchema = z.object({
  accessToken: z.string().min(1),
  expiresIn: z.number().int().positive(),
  user: UserProfileResponseSchema,
});
export type AccessTokenResponse = z.infer<typeof AccessTokenResponseSchema>;

export const DevSsoLoginRequestSchema = z.object({
  role: UserRoleSchema,
});
export type DevSsoLoginRequest = z.infer<typeof DevSsoLoginRequestSchema>;
