import { isEmailDomainAllowed, parseAllowedDomains } from './domain-whitelist.util';

describe('domain-whitelist.util', () => {
  it('parses comma-separated domains case-insensitively and strips leading @', () => {
    expect(parseAllowedDomains(' University.EDU, @college.ac.in , ')).toEqual([
      'university.edu',
      'college.ac.in',
    ]);
  });

  it('allows exact domain matches regardless of casing', () => {
    const allowed = ['university.edu', 'university.edu.local'];
    expect(isEmailDomainAllowed('Student@University.EDU', allowed)).toBe(true);
    expect(isEmailDomainAllowed('crc.demo@university.edu.local', allowed)).toBe(true);
  });

  it('rejects disallowed domains, spoofed suffixes, and malformed emails', () => {
    const allowed = ['university.edu'];
    expect(isEmailDomainAllowed('user@gmail.com', allowed)).toBe(false);
    expect(isEmailDomainAllowed('user@evil-university.edu', allowed)).toBe(false);
    expect(isEmailDomainAllowed('user@sub.university.edu', allowed)).toBe(false);
    expect(isEmailDomainAllowed('not-an-email', allowed)).toBe(false);
    expect(isEmailDomainAllowed('a@b@university.edu', allowed)).toBe(false);
    expect(isEmailDomainAllowed('user@university.edu', [])).toBe(false);
  });
});
