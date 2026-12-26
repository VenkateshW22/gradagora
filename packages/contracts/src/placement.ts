import { z } from 'zod';
import { PostResponseDtoSchema, TagDtoSchema } from './discussion';
import { DriveStatusSchema } from './enums';

export const DriveEligibilityResultDtoSchema = z.object({
  isEligible: z.boolean(),
  reasons: z.array(z.string()),
});
export type DriveEligibilityResultDto = z.infer<typeof DriveEligibilityResultDtoSchema>;

export const CreateDriveDtoSchema = z.object({
  companyId: z.string().uuid(),
  roleTitle: z.string().trim().min(2).max(150),
  compensationText: z.string().trim().min(1).max(150),
  descriptionMd: z.string().trim().min(10).max(20000),
  jdObjectKey: z.string().trim().min(1).max(500).nullable().optional(),
  applicationDeadline: z.string().datetime({ offset: true }),
  minCgpa: z.coerce.number().min(0).max(10).default(0),
  maxActiveBacklogs: z.coerce.number().int().min(0).default(0),
  allowedBranches: z.array(z.string().trim().min(1).max(50)).min(1),
  targetBatches: z.array(z.coerce.number().int().min(2000).max(2100)).min(1),
});
export type CreateDriveDto = z.infer<typeof CreateDriveDtoSchema>;

export const UpdateDriveStatusDtoSchema = z.object({
  status: DriveStatusSchema,
});
export type UpdateDriveStatusDto = z.infer<typeof UpdateDriveStatusDtoSchema>;

export const DriveCompanyRefSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
  slug: z.string(),
});

export const DriveListItemDtoSchema = z.object({
  id: z.string().uuid(),
  company: DriveCompanyRefSchema,
  roleTitle: z.string(),
  compensationText: z.string(),
  descriptionMd: z.string(),
  jdObjectKey: z.string().nullable(),
  applicationDeadline: z.string(),
  status: DriveStatusSchema,
  minCgpa: z.number(),
  maxActiveBacklogs: z.number().int(),
  allowedBranches: z.array(z.string()),
  targetBatches: z.array(z.number().int()),
  eligibility: DriveEligibilityResultDtoSchema.nullable(),
  hasApplied: z.boolean(),
  applicationCount: z.number().int().nonnegative().optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type DriveListItemDto = z.infer<typeof DriveListItemDtoSchema>;

export const CompanyPrepSummaryDtoSchema = z.object({
  company: DriveCompanyRefSchema,
  totalPosts: z.number().int().nonnegative(),
  topTags: z.array(TagDtoSchema),
  experiences: z.array(PostResponseDtoSchema),
});
export type CompanyPrepSummaryDto = z.infer<typeof CompanyPrepSummaryDtoSchema>;

export const DriveDetailDtoSchema = DriveListItemDtoSchema.extend({
  jdDownloadUrl: z.string().nullable(),
  linkedPrep: CompanyPrepSummaryDtoSchema,
});
export type DriveDetailDto = z.infer<typeof DriveDetailDtoSchema>;

export const DriveApplicationResponseDtoSchema = z.object({
  id: z.string().uuid(),
  driveId: z.string().uuid(),
  studentId: z.string().uuid(),
  appliedAt: z.string(),
  alreadyApplied: z.boolean(),
});
export type DriveApplicationResponseDto = z.infer<typeof DriveApplicationResponseDtoSchema>;
