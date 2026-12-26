import { Injectable, NotFoundException } from '@nestjs/common';
import type { StudentProfile, UserProfileResponse, UserRole } from '@gradagora/contracts';
import { DatabaseService } from '../../../common/infra/database.service';

export interface EligibilityRulesInput {
  minCgpa: number;
  maxActiveBacklogs: number;
  allowedBranches: string[];
  targetBatches: number[];
}

@Injectable()
export class UsersService {
  constructor(private readonly database: DatabaseService) {}

  async getUserProfile(userId: string): Promise<UserProfileResponse> {
    const userRes = await this.database.getPool().query<{
      id: string;
      email: string;
      full_name: string;
      role: UserRole;
      is_active: boolean;
    }>(
      `
      SELECT id, email, full_name, role, is_active
      FROM users
      WHERE id = $1
      `,
      [userId],
    );

    const user = userRes.rows[0];
    if (!user) {
      throw new NotFoundException('User not found');
    }

    let studentProfile: UserProfileResponse['studentProfile'] = null;
    if (user.role === 'STUDENT') {
      const profileRes = await this.database.getPool().query<{
        user_id: string;
        roll_number: string;
        branch: string;
        batch_year: number;
        current_cgpa: string;
        active_backlogs: number;
        updated_at: Date;
      }>(
        `
        SELECT user_id, roll_number, branch, batch_year, current_cgpa, active_backlogs, updated_at
        FROM student_profiles
        WHERE user_id = $1
        `,
        [userId],
      );
      const profile = profileRes.rows[0];
      if (profile) {
        studentProfile = {
          userId: profile.user_id,
          rollNumber: profile.roll_number,
          branch: profile.branch,
          batchYear: Number(profile.batch_year),
          currentCgpa: Number(profile.current_cgpa),
          activeBacklogs: Number(profile.active_backlogs),
          updatedAt: new Date(profile.updated_at).toISOString(),
        };
      }
    }

    return {
      id: user.id,
      email: user.email,
      fullName: user.full_name,
      role: user.role,
      isActive: user.is_active,
      studentProfile,
    };
  }

  /**
   * Cross-module helper (HLD Section 2): lets DiscussionModule resolve display names
   * without querying/joining the IdentityModule `users` table directly.
   */
  async getDisplayNamesByIds(userIds: string[]): Promise<Map<string, string>> {
    const uniqueIds = [...new Set(userIds.filter((id) => id.length > 0))];
    const map = new Map<string, string>();
    if (uniqueIds.length === 0) {
      return map;
    }

    const res = await this.database.getPool().query<{ id: string; full_name: string }>(
      `SELECT id, full_name FROM users WHERE id = ANY($1::uuid[])`,
      [uniqueIds],
    );
    for (const row of res.rows) {
      map.set(row.id, row.full_name);
    }
    return map;
  }

  /**
   * Cross-module helper (HLD Section 2): lets PlacementModule evaluate eligibility
   * without querying student_profiles directly.
   */
  async getStudentAcademicProfile(userId: string): Promise<StudentProfile | null> {
    const profileRes = await this.database.getPool().query<{
      user_id: string;
      roll_number: string;
      branch: string;
      batch_year: number;
      current_cgpa: string;
      active_backlogs: number;
      updated_at: Date;
    }>(
      `
      SELECT user_id, roll_number, branch, batch_year, current_cgpa, active_backlogs, updated_at
      FROM student_profiles
      WHERE user_id = $1
      `,
      [userId],
    );
    const profile = profileRes.rows[0];
    if (!profile) {
      return null;
    }
    return {
      userId: profile.user_id,
      rollNumber: profile.roll_number,
      branch: profile.branch,
      batchYear: Number(profile.batch_year),
      currentCgpa: Number(profile.current_cgpa),
      activeBacklogs: Number(profile.active_backlogs),
      updatedAt: new Date(profile.updated_at).toISOString(),
    };
  }

  /**
   * Cross-module batch query for NotificationModule BullMQ worker (FR-3.4).
   * Returns only UUIDs (never emails/PII).
   */
  async listEligibleStudentIdsBatch(
    rules: EligibilityRulesInput,
    limit: number,
    offset: number,
  ): Promise<string[]> {
    const normalizedBranches = rules.allowedBranches.map((b) => b.trim().toUpperCase());
    const res = await this.database.getPool().query<{ user_id: string }>(
      `
      SELECT sp.user_id
      FROM student_profiles sp
      JOIN users u ON u.id = sp.user_id
      WHERE u.role = 'STUDENT'::user_role
        AND u.is_active = TRUE
        AND sp.current_cgpa >= $1
        AND sp.active_backlogs <= $2
        AND UPPER(sp.branch) = ANY($3::text[])
        AND sp.batch_year = ANY($4::smallint[])
      ORDER BY sp.user_id ASC
      LIMIT $5 OFFSET $6
      `,
      [
        rules.minCgpa,
        rules.maxActiveBacklogs,
        normalizedBranches,
        rules.targetBatches,
        limit,
        offset,
      ],
    );
    return res.rows.map((r) => r.user_id);
  }

  /**
   * Cross-module helper (HLD Section 2): lets NotificationModule resolve recipient
   * emails for SmtpEmailProvider without querying `users` directly.
   * Returned emails must never be logged (NFR-SEC-02).
   */
  async getEmailsByIds(userIds: string[]): Promise<Map<string, string>> {
    const uniqueIds = [...new Set(userIds.filter((id) => id.length > 0))];
    const map = new Map<string, string>();
    if (uniqueIds.length === 0) {
      return map;
    }

    const res = await this.database.getPool().query<{ id: string; email: string }>(
      `SELECT id, email FROM users WHERE id = ANY($1::uuid[]) AND is_active = TRUE`,
      [uniqueIds],
    );
    for (const row of res.rows) {
      map.set(row.id, row.email);
    }
    return map;
  }
}
