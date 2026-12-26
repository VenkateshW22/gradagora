import { Pool } from 'pg';

const DEFAULT_DATABASE_URL = 'postgresql://gradagora:gradagora_dev_password@localhost:5432/gradagora';

const SYNTHETIC_USERS = [
  {
    email: 'student.demo@university.edu.local',
    fullName: 'Demo Student',
    role: 'STUDENT',
    ssoProvider: 'google-workspace',
    ssoSubjectId: 'seed-sub-student-001',
  },
  {
    email: 'alumni.demo@university.edu.local',
    fullName: 'Demo Alumni',
    role: 'ALUMNI',
    ssoProvider: 'google-workspace',
    ssoSubjectId: 'seed-sub-alumni-001',
  },
  {
    email: 'faculty.demo@university.edu.local',
    fullName: 'Demo Faculty',
    role: 'FACULTY',
    ssoProvider: 'microsoft-entra',
    ssoSubjectId: 'seed-sub-faculty-001',
  },
  {
    email: 'crc.demo@university.edu.local',
    fullName: 'Demo CRC Officer',
    role: 'CRC',
    ssoProvider: 'microsoft-entra',
    ssoSubjectId: 'seed-sub-crc-001',
  },
  {
    email: 'admin.demo@university.edu.local',
    fullName: 'Demo Super Admin',
    role: 'SUPER_ADMIN',
    ssoProvider: 'microsoft-entra',
    ssoSubjectId: 'seed-sub-admin-001',
  },
] as const;

const SYNTHETIC_COMPANIES = [
  { name: 'Acme Cloud Systems', slug: 'acme-cloud-systems', industry: 'Cloud & Infrastructure' },
  { name: 'Northstar Payments', slug: 'northstar-payments', industry: 'FinTech' },
  { name: 'Vertex Robotics', slug: 'vertex-robotics', industry: 'Robotics & AI' },
  { name: 'Meridian Analytics', slug: 'meridian-analytics', industry: 'Data & Analytics' },
  { name: 'Cobalt Networks', slug: 'cobalt-networks', industry: 'Networking & Security' },
] as const;

const SYNTHETIC_TAGS = [
  { name: 'Dynamic Programming', slug: 'dynamic-programming' },
  { name: 'Graphs & Trees', slug: 'graphs-and-trees' },
  { name: 'System Design', slug: 'system-design' },
  { name: 'Operating Systems', slug: 'operating-systems' },
  { name: 'DBMS & SQL', slug: 'dbms-and-sql' },
  { name: 'Computer Networks', slug: 'computer-networks' },
  { name: 'Behavioral / HR', slug: 'behavioral-hr' },
] as const;

async function runSeed(): Promise<void> {
  const databaseUrl = process.env.DATABASE_URL ?? DEFAULT_DATABASE_URL;
  const pool = new Pool({ connectionString: databaseUrl });
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    for (const user of SYNTHETIC_USERS) {
      const result = await client.query<{ id: string }>(
        `
        INSERT INTO users (email, full_name, role, sso_provider, sso_subject_id)
        VALUES ($1, $2, $3::user_role, $4, $5)
        ON CONFLICT (email) DO NOTHING
        RETURNING id
        `,
        [user.email, user.fullName, user.role, user.ssoProvider, user.ssoSubjectId],
      );

      if (user.role === 'STUDENT') {
        const studentRow =
          result.rows[0] ??
          (
            await client.query<{ id: string }>('SELECT id FROM users WHERE email = $1', [
              user.email,
            ])
          ).rows[0];

        if (studentRow) {
          await client.query(
            `
            INSERT INTO student_profiles (user_id, roll_number, branch, batch_year, current_cgpa, active_backlogs)
            VALUES ($1, $2, $3, $4, $5, $6)
            ON CONFLICT (user_id) DO NOTHING
            `,
            [studentRow.id, 'DEMO-CSE-2027-001', 'CSE', 2027, 8.45, 0],
          );
        }
      }
    }

    for (const company of SYNTHETIC_COMPANIES) {
      await client.query(
        `
        INSERT INTO companies (name, slug, industry)
        VALUES ($1, $2, $3)
        ON CONFLICT (slug) DO NOTHING
        `,
        [company.name, company.slug, company.industry],
      );
    }

    for (const tag of SYNTHETIC_TAGS) {
      await client.query(
        `
        INSERT INTO tags (name, slug)
        VALUES ($1, $2)
        ON CONFLICT (slug) DO NOTHING
        `,
        [tag.name, tag.slug],
      );
    }

    await client.query('COMMIT');
    console.log(
      `[seed] Seeded ${SYNTHETIC_USERS.length} users (all 5 roles), ${SYNTHETIC_COMPANIES.length} companies, and ${SYNTHETIC_TAGS.length} tags (idempotent).`,
    );
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
    await pool.end();
  }
}

runSeed().catch((err: unknown) => {
  console.error('[seed] Failed:', err instanceof Error ? err.message : err);
  process.exit(1);
});
