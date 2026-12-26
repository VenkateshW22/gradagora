import { z } from 'zod';
import { PaginationMetaSchema } from './api';
import { FlagReasonSchema, FlagStatusSchema, PostStatusSchema, UserRoleSchema } from './enums';

export const FlagEntityTypeSchema = z.enum(['POST', 'COMMENT']);
export type FlagEntityType = z.infer<typeof FlagEntityTypeSchema>;

export const CreateFlagDtoSchema = z.object({
  entityType: FlagEntityTypeSchema,
  entityId: z.string().uuid(),
  reason: FlagReasonSchema,
  details: z.string().trim().max(2000).optional(),
});
export type CreateFlagDto = z.infer<typeof CreateFlagDtoSchema>;

export const ResolveFlagDtoSchema = z.object({
  status: z.enum(['RESOLVED_APPROVED', 'RESOLVED_HIDDEN']),
  resolutionNote: z.string().trim().min(1, 'Resolution note is mandatory').max(2000),
});
export type ResolveFlagDto = z.infer<typeof ResolveFlagDtoSchema>;

export const FlagResponseDtoSchema = z.object({
  id: z.string().uuid(),
  entityType: FlagEntityTypeSchema,
  entityId: z.string().uuid(),
  reason: FlagReasonSchema,
  details: z.string().nullable(),
  status: FlagStatusSchema,
  reporterId: z.string().uuid(),
  resolvedBy: z.string().uuid().nullable(),
  resolutionNote: z.string().nullable(),
  createdAt: z.string(),
  resolvedAt: z.string().nullable(),
});
export type FlagResponseDto = z.infer<typeof FlagResponseDtoSchema>;

export const ModerationQueueItemDtoSchema = FlagResponseDtoSchema.extend({
  previewSnippet: z.string(),
  entityTitle: z.string().nullable(),
  targetPostId: z.string().uuid().nullable(),
  reporterDisplayName: z.string(),
});
export type ModerationQueueItemDto = z.infer<typeof ModerationQueueItemDtoSchema>;

export const PendingReviewPostDtoSchema = z.object({
  id: z.string().uuid(),
  roleTitle: z.string(),
  companyName: z.string(),
  status: PostStatusSchema,
  summary: z.string(),
  isAnonymous: z.boolean(),
  authorDisplayName: z.string(),
  createdAt: z.string(),
});
export type PendingReviewPostDto = z.infer<typeof PendingReviewPostDtoSchema>;

export const ModerationQueueResponseDtoSchema = z.object({
  flags: z.object({
    data: z.array(ModerationQueueItemDtoSchema),
    meta: PaginationMetaSchema,
  }),
  pendingPosts: z.array(PendingReviewPostDtoSchema),
});
export type ModerationQueueResponseDto = z.infer<typeof ModerationQueueResponseDtoSchema>;

export const AuditLogQueryDtoSchema = z.object({
  action: z.string().trim().max(100).optional(),
  entityType: z.string().trim().max(50).optional(),
  actorRole: UserRoleSchema.optional(),
  from: z.string().datetime({ offset: true }).optional(),
  to: z.string().datetime({ offset: true }).optional(),
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(20),
});
export type AuditLogQueryDto = z.infer<typeof AuditLogQueryDtoSchema>;

export const AuditLogItemDtoSchema = z.object({
  id: z.string().uuid(),
  actorId: z.string().uuid(),
  actorDisplayName: z.string(),
  actorRole: UserRoleSchema,
  action: z.string(),
  entityType: z.string(),
  entityId: z.string().uuid(),
  metadata: z.record(z.unknown()),
  ipAddress: z.string().nullable(),
  createdAt: z.string(),
});
export type AuditLogItemDto = z.infer<typeof AuditLogItemDtoSchema>;
