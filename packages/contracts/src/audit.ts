import { z } from 'zod';
import { UserRoleSchema } from './enums';

export const AuditEventPayloadSchema = z.object({
  actorId: z.string().uuid(),
  actorRole: UserRoleSchema,
  action: z.string().min(1).max(100),
  entityType: z.string().min(1).max(50),
  entityId: z.string().uuid(),
  metadata: z.record(z.unknown()).default({}),
  ipAddress: z.string().nullable().optional(),
});
export type AuditEventPayload = z.infer<typeof AuditEventPayloadSchema>;
