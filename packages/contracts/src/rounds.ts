import { z } from 'zod';

/**
 * Round types aligned with PRD FR-2.1 and LLD Section 1.7 example.
 */
export const RoundTypeSchema = z.enum([
  'ONLINE_ASSESSMENT',
  'TECHNICAL',
  'SYSTEM_DESIGN',
  'MANAGERIAL',
  'HR',
  'OTHER',
]);
export type RoundType = z.infer<typeof RoundTypeSchema>;

/**
 * interview_posts.rounds JSONB contract (LLD Section 1.7).
 */
export const RoundSchema = z.object({
  roundNumber: z.number().int().positive(),
  type: RoundTypeSchema,
  durationMinutes: z.number().int().positive(),
  contentMarkdown: z.string().min(1),
  mediaObjectKeys: z.array(z.string().min(1)).default([]),
});
export type Round = z.infer<typeof RoundSchema>;

export const RoundsArraySchema = z.array(RoundSchema).min(1);
export type RoundsArray = z.infer<typeof RoundsArraySchema>;
