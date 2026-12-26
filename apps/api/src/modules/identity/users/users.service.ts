import { Injectable, NotFoundException } from '@nestjs/common';
import type { UserProfileResponse, UserRole } from '@gradagora/contracts';
import { DatabaseService } from '../../../common/infra/database.service';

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
}
