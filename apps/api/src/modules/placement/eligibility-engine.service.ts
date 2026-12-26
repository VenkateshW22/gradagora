import { Injectable } from '@nestjs/common';
import type { DriveEligibilityResultDto, StudentProfile } from '@gradagora/contracts';

export interface DriveEligibilityRules {
  minCgpa: number;
  maxActiveBacklogs: number;
  allowedBranches: string[];
  targetBatches: number[];
}

/**
 * Pure, unit-testable Eligibility Engine (FR-3.2).
 */
@Injectable()
export class EligibilityEngineService {
  evaluate(
    rules: DriveEligibilityRules,
    profile: StudentProfile | null,
  ): DriveEligibilityResultDto {
    if (!profile) {
      return {
        isEligible: false,
        reasons: ['Student academic profile is not available'],
      };
    }

    const reasons: string[] = [];

    if (profile.currentCgpa < rules.minCgpa) {
      reasons.push(
        `CGPA requirement (${rules.minCgpa.toFixed(2)}) not met (current: ${profile.currentCgpa.toFixed(2)})`,
      );
    }

    if (profile.activeBacklogs > rules.maxActiveBacklogs) {
      reasons.push(
        `Active backlogs (${profile.activeBacklogs}) exceed maximum allowed (${rules.maxActiveBacklogs})`,
      );
    }

    const normalizedAllowed = rules.allowedBranches.map((b) => b.trim().toUpperCase());
    if (!normalizedAllowed.includes(profile.branch.trim().toUpperCase())) {
      reasons.push(
        `Branch ${profile.branch} is not eligible (allowed: ${rules.allowedBranches.join(', ')})`,
      );
    }

    if (!rules.targetBatches.includes(profile.batchYear)) {
      reasons.push(
        `Batch year ${profile.batchYear} is not eligible (target: ${rules.targetBatches.join(', ')})`,
      );
    }

    return {
      isEligible: reasons.length === 0,
      reasons,
    };
  }
}
