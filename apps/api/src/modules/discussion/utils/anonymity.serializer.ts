import type { AuthorDto, UserRole } from '@gradagora/contracts';

const UNMASKED_ROLES: ReadonlySet<UserRole> = new Set(['FACULTY', 'SUPER_ADMIN']);

/**
 * Accountable Anonymity serializer (FR-2.3, AGENTS.md Section 4).
 * When isAnonymous = true, strip/omit authorId and return "Anonymous Student"
 * for STUDENT, ALUMNI, and CRC callers. Preserve attribution strictly for FACULTY and SUPER_ADMIN.
 */
export function serializeAuthor(
  authorId: string,
  displayName: string,
  isAnonymous: boolean,
  viewerRole: UserRole,
): AuthorDto {
  if (isAnonymous && !UNMASKED_ROLES.has(viewerRole)) {
    return {
      displayName: 'Anonymous Student',
      isAnonymous: true,
    };
  }

  return {
    authorId,
    displayName,
    isAnonymous,
  };
}
