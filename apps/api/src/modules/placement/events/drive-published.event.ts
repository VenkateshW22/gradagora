export const DRIVE_PUBLISHED_EVENT = 'drive.published';

export interface DrivePublishedEvent {
  driveId: string;
  companyId: string;
  companyName: string;
  roleTitle: string;
  rules: {
    minCgpa: number;
    maxActiveBacklogs: number;
    allowedBranches: string[];
    targetBatches: number[];
  };
}
