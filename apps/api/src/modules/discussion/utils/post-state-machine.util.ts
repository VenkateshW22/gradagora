import { ConflictException, ForbiddenException } from '@nestjs/common';
import type { PostStatus, UserRole } from '@gradagora/contracts';

/**
 * Post Lifecycle State Machine (LLD Section 2.1).
 * Invalid transitions must be rejected with 409 Conflict.
 */
const ALLOWED_TRANSITIONS: Record<PostStatus, readonly PostStatus[]> = {
  DRAFT: ['PUBLISHED', 'PENDING_REVIEW'],
  PENDING_REVIEW: ['PUBLISHED', 'ARCHIVED'],
  PUBLISHED: ['FLAGGED', 'ARCHIVED'],
  FLAGGED: ['PUBLISHED', 'ARCHIVED'],
  ARCHIVED: [],
};

const MODERATOR_ROLES: ReadonlySet<UserRole> = new Set(['FACULTY', 'SUPER_ADMIN']);

export function assertPostTransitionAllowed(
  currentStatus: PostStatus,
  nextStatus: PostStatus,
  actorId: string,
  actorRole: UserRole,
  postAuthorId: string,
): void {
  if (currentStatus === nextStatus) {
    return;
  }

  const allowedNext = ALLOWED_TRANSITIONS[currentStatus] ?? [];
  if (!allowedNext.includes(nextStatus)) {
    throw new ConflictException(
      `Invalid post status transition: ${currentStatus} -> ${nextStatus}`,
    );
  }

  const isAuthor = actorId === postAuthorId;
  const isModerator = MODERATOR_ROLES.has(actorRole);

  if (currentStatus === 'DRAFT' && !isAuthor && !isModerator) {
    throw new ForbiddenException('Only the post author can submit a draft');
  }

  if (
    (currentStatus === 'PENDING_REVIEW' || currentStatus === 'FLAGGED') &&
    !isModerator
  ) {
    throw new ForbiddenException(
      `Only FACULTY or SUPER_ADMIN can transition a post from ${currentStatus}`,
    );
  }

  if (currentStatus === 'PUBLISHED' && nextStatus === 'ARCHIVED' && !isAuthor && !isModerator) {
    throw new ForbiddenException('Only the author or a moderator can archive a published post');
  }
}
