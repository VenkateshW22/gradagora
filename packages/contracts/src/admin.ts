import { z } from 'zod';

export const MAX_STUDENT_IMPORT_ROWS = 5000;
export const MAX_STUDENT_IMPORT_BYTES = 2 * 1024 * 1024; // 2 MB

export const StudentImportRowSchema = z.object({
  email: z.string().trim().email().max(255),
  roll_number: z.string().trim().min(1).max(50),
  branch: z.string().trim().min(1).max(50),
  batch_year: z.coerce.number().int().min(2000).max(2100),
  current_cgpa: z.coerce.number().min(0).max(10),
  active_backlogs: z.coerce.number().int().min(0),
});
export type StudentImportRow = z.infer<typeof StudentImportRowSchema>;

export const StudentImportRequestSchema = z.object({
  csvContent: z
    .string()
    .min(1, 'csvContent must not be empty')
    .max(MAX_STUDENT_IMPORT_BYTES, 'CSV payload exceeds 2 MB limit'),
});
export type StudentImportRequest = z.infer<typeof StudentImportRequestSchema>;

export const StudentImportRowErrorSchema = z.object({
  row: z.number().int().positive(),
  message: z.string().min(1),
});
export type StudentImportRowError = z.infer<typeof StudentImportRowErrorSchema>;

export const StudentImportSummarySchema = z.object({
  totalRows: z.number().int().nonnegative(),
  importedCount: z.number().int().nonnegative(),
  skippedCount: z.number().int().nonnegative(),
  errors: z.array(StudentImportRowErrorSchema),
});
export type StudentImportSummary = z.infer<typeof StudentImportSummarySchema>;

export const ArchiveBatchRequestSchema = z.object({
  batchYear: z.number().int().min(2000).max(2100),
});
export type ArchiveBatchRequest = z.infer<typeof ArchiveBatchRequestSchema>;

export const ArchiveBatchResponseSchema = z.object({
  batchYear: z.number().int().min(2000).max(2100),
  transitionedCount: z.number().int().nonnegative(),
  fromRole: z.literal('STUDENT'),
  toRole: z.literal('ALUMNI'),
});
export type ArchiveBatchResponse = z.infer<typeof ArchiveBatchResponseSchema>;
