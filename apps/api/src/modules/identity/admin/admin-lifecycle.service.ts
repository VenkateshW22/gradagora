import { BadRequestException, Injectable } from '@nestjs/common';
import {
  MAX_STUDENT_IMPORT_ROWS,
  type ArchiveBatchResponse,
  type StudentImportSummary,
} from '@gradagora/contracts';
import type { AuthenticatedUser } from '../../../common/decorators/current-user.decorator';
import { DatabaseService } from '../../../common/infra/database.service';
import { ModerationService } from '../../moderation/moderation.service';
import { parseAndValidateStudentCsv } from './student-csv.util';

@Injectable()
export class AdminLifecycleService {
  constructor(
    private readonly database: DatabaseService,
    private readonly moderationService: ModerationService,
  ) {}

  async importStudents(
    actor: AuthenticatedUser,
    csvContent: string,
    ipAddress: string | null,
  ): Promise<StudentImportSummary> {
    const parsed = parseAndValidateStudentCsv(csvContent);

    if (parsed.totalRows > MAX_STUDENT_IMPORT_ROWS) {
      throw new BadRequestException(
        `CSV exceeds maximum allowed row limit of ${MAX_STUDENT_IMPORT_ROWS}`,
      );
    }

    if (parsed.totalRows === 0 && parsed.errors.length > 0) {
      throw new BadRequestException(parsed.errors[0]?.message ?? 'Invalid CSV input');
    }

    const client = await this.database.getPool().connect();
    let importedCount = 0;

    try {
      await client.query('BEGIN');

      for (const row of parsed.validRows) {
        const email = row.email.toLowerCase();
        const defaultName = email.split('@')[0] || 'Student';
        const userRes = await client.query<{ id: string }>(
          `
          INSERT INTO users (email, full_name, role, sso_provider, sso_subject_id)
          VALUES ($1, $2, 'STUDENT'::user_role, 'csv-import', $3)
          ON CONFLICT (email) DO UPDATE SET
            updated_at = NOW()
          RETURNING id
          `,
          [email, defaultName, `csv:${row.roll_number}`],
        );

        const userRow = userRes.rows[0];
        if (!userRow) {
          continue;
        }

        await client.query(
          `
          INSERT INTO student_profiles (user_id, roll_number, branch, batch_year, current_cgpa, active_backlogs, updated_at)
          VALUES ($1, $2, $3, $4, $5, $6, NOW())
          ON CONFLICT (user_id) DO UPDATE SET
            roll_number = EXCLUDED.roll_number,
            branch = EXCLUDED.branch,
            batch_year = EXCLUDED.batch_year,
            current_cgpa = EXCLUDED.current_cgpa,
            active_backlogs = EXCLUDED.active_backlogs,
            updated_at = NOW()
          `,
          [
            userRow.id,
            row.roll_number,
            row.branch.toUpperCase(),
            row.batch_year,
            row.current_cgpa,
            row.active_backlogs,
          ],
        );
        importedCount += 1;
      }

      await client.query('COMMIT');
    } catch (err) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw err;
    } finally {
      client.release();
    }

    await this.moderationService.logAuditEvent({
      actorId: actor.userId,
      actorRole: actor.role,
      action: 'STUDENTS_BULK_IMPORTED',
      entityType: 'STUDENT_PROFILE',
      entityId: actor.userId,
      metadata: {
        totalRows: parsed.totalRows,
        importedCount,
        skippedCount: parsed.errors.length,
      },
      ipAddress,
    });

    return {
      totalRows: parsed.totalRows,
      importedCount,
      skippedCount: parsed.errors.length,
      errors: parsed.errors,
    };
  }

  async archiveBatch(
    actor: AuthenticatedUser,
    batchYear: number,
    ipAddress: string | null,
  ): Promise<ArchiveBatchResponse> {
    const result = await this.database.getPool().query<{ id: string }>(
      `
      UPDATE users u
      SET role = 'ALUMNI'::user_role,
          updated_at = NOW()
      FROM student_profiles sp
      WHERE sp.user_id = u.id
        AND sp.batch_year = $1
        AND u.role = 'STUDENT'::user_role
      RETURNING u.id
      `,
      [batchYear],
    );

    const transitionedCount = result.rowCount ?? result.rows.length;

    await this.moderationService.logAuditEvent({
      actorId: actor.userId,
      actorRole: actor.role,
      action: 'BATCH_ARCHIVED',
      entityType: 'BATCH',
      entityId: actor.userId,
      metadata: {
        batchYear,
        transitionedCount,
        fromRole: 'STUDENT',
        toRole: 'ALUMNI',
      },
      ipAddress,
    });

    return {
      batchYear,
      transitionedCount,
      fromRole: 'STUDENT',
      toRole: 'ALUMNI',
    };
  }
}
