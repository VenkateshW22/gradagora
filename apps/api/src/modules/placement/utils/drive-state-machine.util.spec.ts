import { ConflictException } from '@nestjs/common';
import { assertDriveTransitionAllowed } from './drive-state-machine.util';

describe('assertDriveTransitionAllowed', () => {
  it('allows valid linear transitions per LLD Section 2.2', () => {
    expect(() => assertDriveTransitionAllowed('DRAFT', 'OPEN')).not.toThrow();
    expect(() => assertDriveTransitionAllowed('OPEN', 'CLOSED')).not.toThrow();
    expect(() => assertDriveTransitionAllowed('CLOSED', 'RESULTS_PUBLISHED')).not.toThrow();
  });

  it('rejects skipping or reversing transitions with 409 Conflict', () => {
    expect(() => assertDriveTransitionAllowed('DRAFT', 'CLOSED')).toThrow(ConflictException);
    expect(() => assertDriveTransitionAllowed('OPEN', 'DRAFT')).toThrow(ConflictException);
    expect(() => assertDriveTransitionAllowed('RESULTS_PUBLISHED', 'OPEN')).toThrow(
      ConflictException,
    );
  });
});
