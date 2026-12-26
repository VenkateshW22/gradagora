import type { StudentProfile } from '@gradagora/contracts';
import { EligibilityEngineService } from './eligibility-engine.service';

describe('EligibilityEngineService', () => {
  const engine = new EligibilityEngineService();

  const baseProfile: StudentProfile = {
    userId: '11111111-1111-4111-8111-111111111111',
    rollNumber: 'CSE-2027-001',
    branch: 'CSE',
    batchYear: 2027,
    currentCgpa: 7.5,
    activeBacklogs: 0,
    updatedAt: new Date().toISOString(),
  };

  const baseRules = {
    minCgpa: 7.5,
    maxActiveBacklogs: 0,
    allowedBranches: ['CSE', 'IT'],
    targetBatches: [2027],
  };

  it('marks student eligible on exact CGPA boundary and case-insensitive branch match', () => {
    const result = engine.evaluate(
      { ...baseRules, allowedBranches: ['cse', 'it'] },
      baseProfile,
    );
    expect(result).toEqual({ isEligible: true, reasons: [] });
  });

  it('reports unmet CGPA, backlogs, branch, and batch simultaneously', () => {
    const result = engine.evaluate(baseRules, {
      ...baseProfile,
      currentCgpa: 6.8,
      activeBacklogs: 2,
      branch: 'MECH',
      batchYear: 2028,
    });
    expect(result.isEligible).toBe(false);
    expect(result.reasons).toHaveLength(4);
    expect(result.reasons[0]).toContain('CGPA requirement (7.50) not met');
    expect(result.reasons[1]).toContain('Active backlogs (2)');
    expect(result.reasons[2]).toContain('Branch MECH');
    expect(result.reasons[3]).toContain('Batch year 2028');
  });

  it('returns ineligible when academic profile is missing', () => {
    const result = engine.evaluate(baseRules, null);
    expect(result.isEligible).toBe(false);
    expect(result.reasons[0]).toContain('not available');
  });
});
