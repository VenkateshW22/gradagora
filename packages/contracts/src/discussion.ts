import { z } from 'zod';
import { DriveTypeSchema, InterviewVerdictSchema, PostStatusSchema } from './enums';
import { RoundSchema, RoundsArraySchema } from './rounds';

export const MaskedAuthorDtoSchema = z.object({
  displayName: z.literal('Anonymous Student'),
  isAnonymous: z.literal(true),
});

export const AttributedAuthorDtoSchema = z.object({
  authorId: z.string().uuid(),
  displayName: z.string().min(1),
  isAnonymous: z.boolean(),
});

export const AuthorDtoSchema = z.union([MaskedAuthorDtoSchema, AttributedAuthorDtoSchema]);
export type AuthorDto = z.infer<typeof AuthorDtoSchema>;

export const CompanyDtoSchema = z.object({
  id: z.string().uuid(),
  name: z.string().min(1),
  slug: z.string().min(1),
  logoUrl: z.string().nullable(),
  industry: z.string().nullable(),
  postCount: z.number().int().nonnegative(),
  activeDriveCount: z.number().int().nonnegative(),
});
export type CompanyDto = z.infer<typeof CompanyDtoSchema>;

export const TagDtoSchema = z.object({
  id: z.string().uuid(),
  name: z.string().min(1),
  slug: z.string().min(1),
});
export type TagDto = z.infer<typeof TagDtoSchema>;

export const CreatePostDtoSchema = z.object({
  companyId: z.string().uuid(),
  roleTitle: z.string().trim().min(2).max(150),
  driveType: DriveTypeSchema.default('ON_CAMPUS'),
  batchYear: z.number().int().min(2000).max(2100),
  verdict: InterviewVerdictSchema,
  difficulty: z.number().int().min(1).max(5),
  isAnonymous: z.boolean().default(false),
  status: PostStatusSchema.optional(),
  summary: z.string().trim().min(10).max(5000),
  tagIds: z.array(z.string().uuid()).max(10).default([]),
  rounds: RoundsArraySchema,
});
export type CreatePostDto = z.infer<typeof CreatePostDtoSchema>;

export const UpdatePostDtoSchema = z.object({
  roleTitle: z.string().trim().min(2).max(150).optional(),
  driveType: DriveTypeSchema.optional(),
  batchYear: z.number().int().min(2000).max(2100).optional(),
  verdict: InterviewVerdictSchema.optional(),
  difficulty: z.number().int().min(1).max(5).optional(),
  isAnonymous: z.boolean().optional(),
  status: PostStatusSchema.optional(),
  summary: z.string().trim().min(10).max(5000).optional(),
  tagIds: z.array(z.string().uuid()).max(10).optional(),
  rounds: RoundsArraySchema.optional(),
});
export type UpdatePostDto = z.infer<typeof UpdatePostDtoSchema>;

export const PostQueryFilterDtoSchema = z.object({
  q: z.string().trim().max(200).optional(),
  companyId: z.string().uuid().optional(),
  tag: z.string().trim().max(60).optional(),
  verdict: InterviewVerdictSchema.optional(),
  difficulty: z.coerce.number().int().min(1).max(5).optional(),
  batchYear: z.coerce.number().int().min(2000).max(2100).optional(),
  verifiedOnly: z
    .union([z.boolean(), z.enum(['true', 'false'])])
    .transform((v) => v === true || v === 'true')
    .optional(),
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(50).default(20),
});
export type PostQueryFilterDto = z.infer<typeof PostQueryFilterDtoSchema>;

export const CreateCommentDtoSchema = z.object({
  body: z.string().trim().min(1).max(4000),
  parentId: z.string().uuid().nullable().optional(),
  isAnonymous: z.boolean().default(false),
});
export type CreateCommentDto = z.infer<typeof CreateCommentDtoSchema>;

export interface CommentDto {
  id: string;
  postId: string;
  parentId: string | null;
  body: string;
  isAnonymous: boolean;
  isHidden: boolean;
  author: AuthorDto;
  createdAt: string;
  updatedAt: string;
  replies: CommentDto[];
}

export const ResolvedRoundSchema = RoundSchema.extend({
  mediaUrls: z.record(z.string()).default({}),
});
export type ResolvedRound = z.infer<typeof ResolvedRoundSchema>;

export const PostResponseDtoSchema = z.object({
  id: z.string().uuid(),
  company: z.object({
    id: z.string().uuid(),
    name: z.string(),
    slug: z.string(),
  }),
  roleTitle: z.string(),
  driveType: DriveTypeSchema,
  batchYear: z.number().int(),
  verdict: InterviewVerdictSchema,
  difficulty: z.number().int().min(1).max(5),
  isAnonymous: z.boolean(),
  status: PostStatusSchema,
  summary: z.string(),
  rounds: z.array(ResolvedRoundSchema),
  tags: z.array(TagDtoSchema),
  author: AuthorDtoSchema,
  upvoteCount: z.number().int().nonnegative(),
  hasVoted: z.boolean(),
  hasBookmarked: z.boolean(),
  verifiedBy: z
    .object({
      id: z.string().uuid(),
      displayName: z.string(),
    })
    .nullable(),
  verifiedAt: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type PostResponseDto = z.infer<typeof PostResponseDtoSchema>;

export const VoteToggleResponseDtoSchema = z.object({
  postId: z.string().uuid(),
  hasVoted: z.boolean(),
  upvoteCount: z.number().int().nonnegative(),
});
export type VoteToggleResponseDto = z.infer<typeof VoteToggleResponseDtoSchema>;

export const BookmarkToggleResponseDtoSchema = z.object({
  postId: z.string().uuid(),
  hasBookmarked: z.boolean(),
});
export type BookmarkToggleResponseDto = z.infer<typeof BookmarkToggleResponseDtoSchema>;
