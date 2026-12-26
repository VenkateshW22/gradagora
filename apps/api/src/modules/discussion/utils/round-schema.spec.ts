import { RoundSchema, RoundTypeSchema } from '@gradagora/contracts';

describe('RoundSchema', () => {
  it('accepts all 6 configured RoundType values', () => {
    for (const type of RoundTypeSchema.options) {
      const parsed = RoundSchema.parse({
        roundNumber: 1,
        type,
        durationMinutes: 60,
        contentMarkdown: 'Solved two graph problems.',
      });
      expect(parsed.type).toBe(type);
      expect(parsed.mediaObjectKeys).toEqual([]);
    }
  });

  it('rejects invalid roundNumber, durationMinutes, and unknown type', () => {
    expect(() =>
      RoundSchema.parse({
        roundNumber: 0,
        type: 'TECHNICAL',
        durationMinutes: 45,
        contentMarkdown: 'ok',
      }),
    ).toThrow();
    expect(() =>
      RoundSchema.parse({
        roundNumber: 1,
        type: 'UNKNOWN_TYPE',
        durationMinutes: 45,
        contentMarkdown: 'ok',
      }),
    ).toThrow();
  });
});
