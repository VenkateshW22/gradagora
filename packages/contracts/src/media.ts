import { z } from 'zod';

export const ALLOWED_IMAGE_MIME_TYPES = [
  'image/png',
  'image/jpeg',
  'image/webp',
] as const;

export const ALLOWED_MEDIA_MIME_TYPES = [
  ...ALLOWED_IMAGE_MIME_TYPES,
  'application/pdf',
] as const;
export type AllowedMediaMimeType = (typeof ALLOWED_MEDIA_MIME_TYPES)[number];

export const MAX_MEDIA_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB for images
export const MAX_PDF_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB for JD PDFs

export const PresignMediaRequestDtoSchema = z
  .object({
    contentType: z.enum(ALLOWED_MEDIA_MIME_TYPES),
    fileSizeBytes: z.number().int().positive(),
    fileName: z.string().trim().min(1).max(255).optional(),
  })
  .superRefine((data, ctx) => {
    const limit =
      data.contentType === 'application/pdf' ? MAX_PDF_FILE_SIZE_BYTES : MAX_MEDIA_FILE_SIZE_BYTES;
    if (data.fileSizeBytes > limit) {
      const mb = limit / (1024 * 1024);
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['fileSizeBytes'],
        message: `File size exceeds ${mb} MB limit for ${data.contentType}`,
      });
    }
  });
export type PresignMediaRequestDto = z.infer<typeof PresignMediaRequestDtoSchema>;

export const PresignMediaResponseDtoSchema = z.object({
  uploadUrl: z.string().url(),
  objectKey: z.string().min(1),
  expiresInSeconds: z.number().int().positive(),
});
export type PresignMediaResponseDto = z.infer<typeof PresignMediaResponseDtoSchema>;
