import { z } from 'zod';

/**
 * Standard paginated response & RFC 7807 error contracts (LLD Section 3.1).
 */
export const PaginationMetaSchema = z.object({
  page: z.number().int().positive(),
  limit: z.number().int().positive(),
  total: z.number().int().nonnegative(),
});
export type PaginationMeta = z.infer<typeof PaginationMetaSchema>;

export function createPaginatedResponseSchema<T extends z.ZodTypeAny>(itemSchema: T) {
  return z.object({
    data: z.array(itemSchema),
    meta: PaginationMetaSchema,
  });
}

export interface PaginatedResponse<T> {
  data: T[];
  meta: PaginationMeta;
}

export const ApiErrorSchema = z.object({
  statusCode: z.number().int().min(400).max(599),
  error: z.string().min(1),
  message: z.string(),
  correlationId: z.string().min(1),
});
export type ApiError = z.infer<typeof ApiErrorSchema>;

export const HealthDependencyStatusSchema = z.object({
  status: z.enum(['up', 'down']),
  latencyMs: z.number().nonnegative().optional(),
});
export type HealthDependencyStatus = z.infer<typeof HealthDependencyStatusSchema>;

export const HealthLiveResponseSchema = z.object({
  status: z.literal('ok'),
  service: z.string(),
  timestamp: z.string(),
});
export type HealthLiveResponse = z.infer<typeof HealthLiveResponseSchema>;

export const HealthReadyResponseSchema = z.object({
  status: z.enum(['ok', 'degraded']),
  service: z.string(),
  timestamp: z.string(),
  checks: z.object({
    postgres: HealthDependencyStatusSchema,
    redis: HealthDependencyStatusSchema,
  }),
});
export type HealthReadyResponse = z.infer<typeof HealthReadyResponseSchema>;
