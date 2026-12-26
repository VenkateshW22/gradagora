import { sanitizeMarkdown } from './markdown-sanitizer.util';

describe('sanitizeMarkdown', () => {
  it('strips script tags, inline event handlers, and javascript: links', () => {
    const dirty =
      'Hello <script>alert(1)</script><img src=x onerror=alert(2)> [click](javascript:alert(3))';
    const clean = sanitizeMarkdown(dirty);
    expect(clean).not.toContain('<script');
    expect(clean).not.toContain('onerror');
    expect(clean).not.toContain('javascript:');
    expect(clean).toContain('Hello');
    expect(clean).toContain('[click](#)');
  });

  it('strips mixed-case script, SVG onload, and MathML payloads', () => {
    const dirty = [
      'A <ScRiPt>alert(1)</sCrIpT>',
      'B <SVG/onload=alert(2)>',
      'C <math><mtext><img src=x onerror=alert(3)></mtext></math>',
      'D <IfRaMe src="https://evil.test"></iFrAmE>',
    ].join(' ');
    const clean = sanitizeMarkdown(dirty);
    expect(clean).not.toMatch(/script|svg|math|iframe|onload|onerror|alert/i);
  });

  it('neutralizes data:text/html, HTML-entity-encoded, and whitespace-split javascript: URIs', () => {
    expect(sanitizeMarkdown('[x](data:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg==)')).toBe(
      '[x](#)',
    );
    expect(sanitizeMarkdown('[x](&#106;&#97;&#118;&#97;&#115;&#99;&#114;&#105;&#112;&#116;:alert(1))')).toBe(
      '[x](#)',
    );
    expect(sanitizeMarkdown('[x](&#x6A;avascript&colon;alert(1))')).toBe('[x](#)');
    expect(sanitizeMarkdown('[x](java\tscript:alert(1))')).toBe('[x](#)');
    expect(sanitizeMarkdown('[safe](https://example.com/guide)')).toBe(
      '[safe](https://example.com/guide)',
    );
  });

  it('preserves fenced code blocks, inline code, and LaTeX math verbatim', () => {
    const input = [
      'Solve using DP with time $O(n^2)$ and space:',
      '$$dp[i] = \\max(dp[i-1], a[i])$$',
      '```cpp',
      'if (a < b && c > d) { cout << "ok"; }',
      '```',
      'Use `std::vector<int>` carefully.',
    ].join('\n');

    const clean = sanitizeMarkdown(input);
    expect(clean).toContain('$O(n^2)$');
    expect(clean).toContain('$$dp[i] = \\max(dp[i-1], a[i])$$');
    expect(clean).toContain('if (a < b && c > d) { cout << "ok"; }');
    expect(clean).toContain('`std::vector<int>`');
  });
});
