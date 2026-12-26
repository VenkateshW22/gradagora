import { ConflictException, ForbiddenException } from '@nestjs/common';
import { assertPostTransitionAllowed } from './post-state-machine.util';

describe('assertPostTransitionAllowed', () => {
  it('allows valid transitions per LLD Section 2.1', () => {
    expect(() =>
      assertPostTransitionAllowed('DRAFT', 'PUBLISHED', 'author-1', 'STUDENT', 'author-1'),
    ).not.toThrow();
    expect(() =>
      assertPostTransitionAllowed('PENDING_REVIEW', 'PUBLISHED', 'fac-1', 'FACULTY', 'author-1'),
    ).not.toThrow();
    expect(() =>
      assertPostTransitionAllowed('PUBLISHED', 'FLAGGED', 'stu-2', 'STUDENT', 'author-1'),
    ).not.toThrow();
    expect(() =>
      assertPostTransitionAllowed('FLAGGED', 'ARCHIVED', 'adm-1', 'SUPER_ADMIN', 'author-1'),
    ).not.toThrow();
  });

  it('rejects invalid state machine transitions with 409 Conflict', () => {
    expect(() =>
      assertPostTransitionAllowed('ARCHIVED', 'PUBLISHED', 'adm-1', 'SUPER_ADMIN', 'author-1'),
    ).toThrow(ConflictException);
    expect(() =>
      assertPostTransitionAllowed('DRAFT', 'ARCHIVED', 'author-1', 'STUDENT', 'author-1'),
    ).toThrow(ConflictException);
  });

  it('rejects unauthorized moderation transitions with 403 Forbidden', () => {
    expect(() =>
      assertPostTransitionAllowed('PENDING_REVIEW', 'PUBLISHED', 'author-1', 'STUDENT', 'author-1'),
    ).toThrow(ForbiddenException);
  });
});
