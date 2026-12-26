export function parseAllowedDomains(rawValue?: string): string[] {
  if (!rawValue) {
    return [];
  }
  return rawValue
    .split(',')
    .map((domain) => domain.trim().toLowerCase().replace(/^@/, ''))
    .filter((domain) => domain.length > 0);
}

export function extractEmailDomain(email: string): string | null {
  const trimmed = email.trim().toLowerCase();
  const atIndex = trimmed.lastIndexOf('@');
  if (atIndex <= 0 || atIndex === trimmed.length - 1) {
    return null;
  }
  if (trimmed.indexOf('@') !== atIndex) {
    return null;
  }
  const domain = trimmed.slice(atIndex + 1);
  if (!domain.includes('.') || domain.startsWith('.') || domain.endsWith('.')) {
    return null;
  }
  return domain;
}

export function isEmailDomainAllowed(email: string, allowedDomains: string[]): boolean {
  if (allowedDomains.length === 0) {
    return false;
  }
  const domain = extractEmailDomain(email);
  if (!domain) {
    return false;
  }
  return allowedDomains.some((allowed) => domain === allowed.toLowerCase().replace(/^@/, ''));
}
