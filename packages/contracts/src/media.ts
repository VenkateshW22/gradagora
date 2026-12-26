import { z } from 'zod';

export const ALLOWED_MEDIA_MIME_TYPES = [
  'image/png',
  'image/jpeg',
  'image/webp',
] as const;
export type AllowedMediaMimeType = (typeof ALLOWED_MEDIA_MIME_TYPES)[number];

export const MAX_MEDIA_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB

export const PresignMediaRequestDtoSchema = z.object({
  contentType: z.enum(ALLOWED_MEDIA_MIME_TYPES),
  fileSizeBytes: z
    .number()
    .int()
    .positive()
    .max(MAX_MEDIA_FILE_SIZE_BYTES, 'File size exceeds 5 MB limit'),
  fileName: z.string().trim().min(1).max(255).optional(),
});
export type PresignMediaRequestDto = z.infer<typeof PresignMediaRequestDtoSchema>;

export const PresignMediaResponseDtoSchema = z.object({
  uploadUrl: z.string().url(),
  objectKey: z.string().min(1),
  expiresInSeconds: z.number().int().positive(),
});
export type PresignMediaResponseDto = z.infer<typeof PresignMediaResponseDtoSchema>;
