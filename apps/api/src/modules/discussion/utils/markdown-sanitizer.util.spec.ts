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
