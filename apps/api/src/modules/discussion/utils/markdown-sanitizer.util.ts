/**
 * Server-side XSS sanitizer for Markdown inputs (NFR-SEC-03).
 * Preserves fenced code blocks (```...```), inline code (`...`), and LaTeX math ($...$, $$...$$)
 * while stripping dangerous HTML tags (<script>, <style>, <iframe>, <object>, <embed>, <svg>),
 * inline event handlers (on*=...), and javascript:/vbscript:/data: URIs outside code blocks.
 *
 * Also paired with safe ReactMarkdown rendering (no dangerouslySetInnerHTML) on the frontend.
 */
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

  // Strip HTML comments and high-risk paired tags along with their inner contents.
  sanitized = sanitized
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<(script|style|iframe|object|embed|svg|math)\b[^>]*>[\s\S]*?<\/\1>/gi, '')
    .replace(/<(script|style|iframe|object|embed|svg|math)\b[^>]*\/?>/gi, '');

  // Strip any remaining raw HTML tags (e.g., <img src=x onerror=...>, <a onclick=...>).
  sanitized = sanitized.replace(/<\/?[a-z][^>]*>/gi, '');

  // Neutralize javascript: / vbscript: / data: markdown link targets outside code blocks.
  sanitized = sanitized.replace(
    /\[([^\]]+)\]\(\s*(?:javascript|vbscript|data):[^)]*\)/gi,
    '[$1](#)',
  );

  // Restore protected code blocks & LaTeX verbatim.
  return sanitized.replace(/__MD_PROTECTED_(\d+)__/g, (_m, idx) => {
    return placeholders[Number(idx)] ?? '';
  });
}
