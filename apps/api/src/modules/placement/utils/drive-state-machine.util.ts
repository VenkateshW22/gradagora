import { ConflictException } from '@nestjs/common';
import type { DriveStatus } from '@gradagora/contracts';

/**
 * CRC Drive Lifecycle State Machine (LLD Section 2.2).
 * DRAFT -> OPEN -> CLOSED -> RESULTS_PUBLISHED
 * Invalid transitions must be rejected with 409 Conflict.
 */
const ALLOWED_DRIVE_TRANSITIONS: Record<DriveStatus, readonly DriveStatus[]> = {
  DRAFT: ['OPEN'],
  OPEN: ['CLOSED'],
  CLOSED: ['RESULTS_PUBLISHED'],
  RESULTS_PUBLISHED: [],
};

export function assertDriveTransitionAllowed(
  currentStatus: DriveStatus,
  nextStatus: DriveStatus,
): void {
  if (currentStatus === nextStatus) {
    return;
  }
  const allowed = ALLOWED_DRIVE_TRANSITIONS[currentStatus] ?? [];
  if (!allowed.includes(nextStatus)) {
    throw new ConflictException(
      `Invalid drive status transition: ${currentStatus} -> ${nextStatus}`,
    );
  }
}
