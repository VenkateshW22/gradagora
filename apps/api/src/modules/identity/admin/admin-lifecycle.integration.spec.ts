import { ConfigService } from '@nestjs/config';
import { DatabaseService } from '../../../common/infra/database.service';
import { ModerationService } from '../../moderation/moderation.service';
import { AdminLifecycleService } from './admin-lifecycle.service';

describe('AdminLifecycleService (PostgreSQL integration)', () => {
  const config = new ConfigService({
    DATABASE_URL:
      process.env.DATABASE_URL ??
      'postgresql://gradagora:gradagora_dev_password@localhost:5432/gradagora',
  });
  const database = new DatabaseService(config);
  const moderationService = new ModerationService(database);
  const service = new AdminLifecycleService(database, moderationService);

  const testBatchYear = 2099;
  const runSuffix = Date.now();
  let adminUserId: string;
  const importedEmails: string[] = [];

  beforeAll(async () => {
    const res = await database.getPool().query<{ id: string }>(
      `
      INSERT INTO users (email, full_name, role, sso_provider, sso_subject_id)
      VALUES ($1, 'Integration Admin', 'SUPER_ADMIN'::user_role, 'test', $2)
      RETURNING id
      `,
      [`intadmin.${runSuffix}@university.edu.local`, `int-admin-${runSuffix}`],
    );
    adminUserId = res.rows[0]!.id;
  });

  afterAll(async () => {
    await database.getPool().query('DELETE FROM audit_logs WHERE actor_id = $1', [adminUserId]);
    if (importedEmails.length > 0) {
      await database.getPool().query('DELETE FROM users WHERE email = ANY($1::text[])', [
        importedEmails,
      ]);
    }
    await database.getPool().query('DELETE FROM users WHERE id = $1', [adminUserId]);
    await database.onModuleDestroy();
  });

  it('imports valid students, skips invalid rows, archives batch to ALUMNI, and writes audit_logs', async () => {
    const email1 = `s1.${runSuffix}@university.edu.local`;
    const email2 = `s2.${runSuffix}@university.edu.local`;
    importedEmails.push(email1, email2);

    const csv = [
      'email,roll_number,branch,batch_year,current_cgpa,active_backlogs',
      `${email1},INT-${runSuffix}-1,CSE,${testBatchYear},8.65,0`,
      `${email2},INT-${runSuffix}-2,IT,${testBatchYear},7.90,1`,
      `bad.${runSuffix}@university.edu.local,INT-${runSuffix}-3,ECE,${testBatchYear},11.00,0`,
    ].join('\n');

    const importSummary = await service.importStudents(
      { userId: adminUserId, role: 'SUPER_ADMIN' },
      csv,
      '127.0.0.1',
    );
    expect(importSummary.totalRows).toBe(3);
    expect(importSummary.importedCount).toBe(2);
    expect(importSummary.skippedCount).toBe(1);

    const archiveResult = await service.archiveBatch(
      { userId: adminUserId, role: 'SUPER_ADMIN' },
      testBatchYear,
      '127.0.0.1',
    );
    expect(archiveResult.transitionedCount).toBe(2);
    expect(archiveResult.toRole).toBe('ALUMNI');

    const rolesRes = await database.getPool().query<{ role: string }>(
      'SELECT role FROM users WHERE email = ANY($1::text[])',
      [importedEmails],
    );
    expect(rolesRes.rows.every((r) => r.role === 'ALUMNI')).toBe(true);

    const auditRes = await database.getPool().query<{ action: string }>(
      'SELECT action FROM audit_logs WHERE actor_id = $1 ORDER BY created_at ASC',
      [adminUserId],
    );
    expect(auditRes.rows.map((r) => r.action)).toEqual([
      'STUDENTS_BULK_IMPORTED',
      'BATCH_ARCHIVED',
    ]);
  });
});
