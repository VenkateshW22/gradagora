/**
 * Hardened server-side XSS sanitizer for Markdown inputs (NFR-SEC-03).
 * Preserves fenced code blocks (```...```), inline code (`...`), and LaTeX math ($...$, $$...$$)
 * while stripping dangerous/mixed-case HTML tags (<script>, <style>, <iframe>, <object>, <embed>,
 * <svg>, <math>), inline event handlers (on*=...), and obfuscated/entity-encoded
 * javascript:/vbscript:/data: URIs outside code blocks.
 *
 * Zero external ESM dependencies for Jest 29 CJS compatibility.
 * Paired with safe ReactMarkdown rendering (no dangerouslySetInnerHTML) on the frontend.
 */

const NAMED_ENTITIES: Record<string, string> = {
  colon: ':',
  tab: '\t',
  newline: '\n',
  nbsp: ' ',
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
};

function decodeHtmlEntities(input: string): string {
  // Decode iteratively (max 2 passes) to defeat double-encoding attacks.
  let current = input;
  for (let pass = 0; pass < 2; pass++) {
    const next = current
      .replace(/&#x([0-9a-f]+);?/gi, (_m, hex: string) => {
        const code = Number.parseInt(hex, 16);
        return Number.isFinite(code) && code >= 0 && code <= 0x10ffff
          ? String.fromCodePoint(code)
          : '';
      })
      .replace(/&#([0-9]+);?/g, (_m, dec: string) => {
        const code = Number.parseInt(dec, 10);
        return Number.isFinite(code) && code >= 0 && code <= 0x10ffff
          ? String.fromCodePoint(code)
          : '';
      })
      .replace(/&([a-z]+);/gi, (match, name: string) => {
        return NAMED_ENTITIES[name.toLowerCase()] ?? match;
      });
    if (next === current) break;
    current = next;
  }
  return current;
}

function isDangerousUriScheme(rawUrl: string): boolean {
  const decoded = decodeHtmlEntities(rawUrl);
  // Remove ASCII control characters, tabs, newlines, and whitespace used to evade regex checks.
  let normalized = '';
  for (const ch of decoded) {
    const code = ch.charCodeAt(0);
    if (code > 0x20 && code !== 0x7f) {
      normalized += ch.toLowerCase();
    }
  }
  return (
    normalized.startsWith('javascript:') ||
    normalized.startsWith('vbscript:') ||
    normalized.startsWith('data:')
  );
}

export function sanitizeMarkdown(input: string): string {
  const placeholders: string[] = [];
  const stash = (match: string): string => {
    const token = `__MD_PROTECTED_${placeholders.length}__`;
    placeholders.push(match);
    return token;
  };

  // Protect fenced code blocks, inline code, display math, and inline math.
  let sanitized = input
    .replace(/```[\s\S]*?```/g, stash)
    .replace(/`[^`\n]+`/g, stash)
    .replace(/\$\$[\s\S]*?\$\$/g, stash)
    .replace(/\$[^$\n]+\$/g, stash);

  // Strip HTML comments and high-risk paired tags (case-insensitive) including inner contents.
  sanitized = sanitized
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<(script|style|iframe|object|embed|svg|math)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, '')
    .replace(/<(script|style|iframe|object|embed|svg|math)\b[\s\S]*?(?:\/?>|$)/gi, '');

  // Strip any remaining raw HTML tags (including self-closing / quote-wrapped attributes).
  sanitized = sanitized.replace(/<\/?[a-z][a-z0-9:-]*(?:\s+(?:"[^"]*"|'[^']*'|[^'">])*)?\/?>/gi, '');

  // Strip standalone inline event handlers left behind by malformed tags (e.g. `<svg/onload=alert(1)`).
  sanitized = sanitized.replace(/\bon[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '');

  // Neutralize obfuscated, whitespace-split, or HTML-entity-encoded dangerous link targets.
  // Supports nested parens inside payloads such as javascript:alert(1).
  sanitized = sanitized.replace(
    /\[([^\]]*)\]\(((?:[^()]|\([^)]*\))*)\)/g,
    (match, label: string, url: string) => {
      const trimmedUrl = url.trim();
      if (isDangerousUriScheme(trimmedUrl)) {
        return `[${label}](#)`;
      }
      return match;
    },
  );

  // Restore protected code blocks & LaTeX verbatim.
  return sanitized.replace(/__MD_PROTECTED_(\d+)__/g, (_m, idx) => {
    return placeholders[Number(idx)] ?? '';
  });
}
