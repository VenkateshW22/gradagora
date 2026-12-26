import { z } from 'zod';

/**
 * Database enums matching /docs/03-LLD-Schema-and-API.md Section 1.1 verbatim.
 */

export const UserRoleSchema = z.enum([
  'STUDENT',
  'ALUMNI',
  'FACULTY',
  'CRC',
  'SUPER_ADMIN',
]);
export type UserRole = z.infer<typeof UserRoleSchema>;

export const DriveTypeSchema = z.enum([
  'ON_CAMPUS',
  'OFF_CAMPUS',
  'POOL_CAMPUS',
]);
export type DriveType = z.infer<typeof DriveTypeSchema>;

export const InterviewVerdictSchema = z.enum([
  'SELECTED',
  'REJECTED',
  'WAITLISTED',
  'PENDING',
]);
export type InterviewVerdict = z.infer<typeof InterviewVerdictSchema>;

export const PostStatusSchema = z.enum([
  'DRAFT',
  'PENDING_REVIEW',
  'PUBLISHED',
  'FLAGGED',
  'ARCHIVED',
]);
export type PostStatus = z.infer<typeof PostStatusSchema>;

export const DriveStatusSchema = z.enum([
  'DRAFT',
  'OPEN',
  'CLOSED',
  'RESULTS_PUBLISHED',
]);
export type DriveStatus = z.infer<typeof DriveStatusSchema>;

export const FlagReasonSchema = z.enum([
  'NDA_LEAK',
  'ABUSIVE',
  'SPAM',
  'INACCURATE',
]);
export type FlagReason = z.infer<typeof FlagReasonSchema>;

export const FlagStatusSchema = z.enum([
  'OPEN',
  'RESOLVED_APPROVED',
  'RESOLVED_HIDDEN',
]);
export type FlagStatus = z.infer<typeof FlagStatusSchema>;
