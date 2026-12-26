import { serializeAuthor } from './anonymity.serializer';

describe('serializeAuthor', () => {
  const authorId = '11111111-1111-4111-8111-111111111111';
  const displayName = 'Demo Student';

  it('masks authorId and returns Anonymous Student for STUDENT, ALUMNI, and CRC when isAnonymous=true', () => {
    for (const role of ['STUDENT', 'ALUMNI', 'CRC'] as const) {
      const result = serializeAuthor(authorId, displayName, true, role);
      expect(result).toEqual({ displayName: 'Anonymous Student', isAnonymous: true });
      expect('authorId' in result).toBe(false);
    }
  });

  it('preserves full attribution for FACULTY and SUPER_ADMIN when isAnonymous=true', () => {
    for (const role of ['FACULTY', 'SUPER_ADMIN'] as const) {
      const result = serializeAuthor(authorId, displayName, true, role);
      expect(result).toEqual({ authorId, displayName, isAnonymous: true });
    }
  });

  it('returns full attribution for all roles when isAnonymous=false', () => {
    expect(serializeAuthor(authorId, displayName, false, 'STUDENT')).toEqual({
      authorId,
      displayName,
      isAnonymous: false,
    });
  });
});
