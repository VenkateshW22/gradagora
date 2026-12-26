import { Injectable } from '@nestjs/common';
import { AuditEventPayloadSchema, type AuditEventPayload } from '@gradagora/contracts';
import { DatabaseService } from '../../common/infra/database.service';

@Injectable()
export class ModerationService {
  constructor(private readonly database: DatabaseService) {}

  /**
   * Append-only audit log writer (FR-4.2, HLD Section 2).
   * Called by other modules so only ModerationModule writes to audit_logs.
   */
  async logAuditEvent(payload: AuditEventPayload): Promise<void> {
    const validated = AuditEventPayloadSchema.parse(payload);
    await this.database.getPool().query(
      `
      INSERT INTO audit_logs (actor_id, actor_role, action, entity_type, entity_id, metadata, ip_address)
      VALUES ($1, $2::user_role, $3, $4, $5, $6::jsonb, $7::inet)
      `,
      [
        validated.actorId,
        validated.actorRole,
        validated.action,
        validated.entityType,
        validated.entityId,
        JSON.stringify(validated.metadata ?? {}),
        validated.ipAddress ?? null,
      ],
    );
  }
}
