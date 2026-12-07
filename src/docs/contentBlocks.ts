import type { ContentBlock, DocsPage, SearchResult } from './types';

/** Renders a content block to plain text for display/search */
export function blockToText(block: ContentBlock): string {
  switch (block.type) {
    case 'h1':
    case 'h2':
    case 'h3':
    case 'p':
    case 'tip':
    case 'warn':
    case 'note':
    case 'link':
      return block.text;
    case 'ol':
    case 'ul':
      return block.items.join(' ');
    case 'code':
      return block.code;
    case 'example':
      return `Example: ${block.description}`;
    case 'tryIt':
      return `${block.title} ${block.description} Expected: ${block.expectedResult}`;
    case 'table':
      return [...block.headers, ...block.rows.flat()].join(' ');
    case 'image':
    case 'diagram':
      return block.alt;
    default:
      return '';
  }
}

/** Extract all searchable text from a page */
export function pageToSearchText(page: DocsPage): string {
  const parts = [page.title, page.section];
  if (page.subsection) parts.push(page.subsection);
  if (page.keywords) parts.push(...page.keywords);
  parts.push(...page.content.map(blockToText));
  return parts.join(' ').toLowerCase();
}

/** Build a full-text search index */
export function buildSearchIndex(pages: DocsPage[]): Map<string, string> {
  const index = new Map<string, string>();
  for (const page of pages) {
    index.set(page.id, pageToSearchText(page));
  }
  return index;
}

/** Search pages (simple substring + word boundary matching) */
export function searchPages(
  query: string,
  pages: DocsPage[],
  index: Map<string, string>
): SearchResult[] {
  if (!query.trim()) return [];

  const lowerQuery = query.toLowerCase();
  const results: SearchResult[] = [];

  for (const page of pages) {
    const text = index.get(page.id) || '';
    let startIdx = 0;

    while (true) {
      const matchIdx = text.indexOf(lowerQuery, startIdx);
      if (matchIdx === -1) break;

      const endIdx = Math.min(matchIdx + lowerQuery.length + 100, text.length);
      const snippet = text.substring(Math.max(0, matchIdx - 50), endIdx);

      results.push({
        pageId: page.id,
        pageTitle: page.title,
        section: page.section,
        subsection: page.subsection,
        snippet: '...' + snippet + '...',
        matchStart: matchIdx,
        matchEnd: matchIdx + lowerQuery.length,
      });

      startIdx = matchIdx + 1;
    }
  }

  return results;
}

/** Render a content block to React JSX (simplified) */
export function renderBlockToHtml(block: ContentBlock): string {
  switch (block.type) {
    case 'h1':
      return `<h1>${escapeHtml(block.text)}</h1>`;
    case 'h2':
      return `<h2 id="${block.id || ''}">${escapeHtml(block.text)}</h2>`;
    case 'h3':
      return `<h3>${escapeHtml(block.text)}</h3>`;
    case 'p':
      return `<p>${escapeHtml(block.text)}</p>`;
    case 'ol':
      return `<ol>${block.items.map((item) => `<li>${escapeHtml(item)}</li>`).join('')}</ol>`;
    case 'ul':
      return `<ul>${block.items.map((item) => `<li>${escapeHtml(item)}</li>`).join('')}</ul>`;
    case 'code':
      return `<pre><code class="language-${block.language}">${escapeHtml(block.code)}</code></pre>`;
    case 'tip':
      return `<div class="callout callout-tip"><strong>Tip:</strong> ${escapeHtml(block.text)}</div>`;
    case 'warn':
      return `<div class="callout callout-warn"><strong>Warning:</strong> ${escapeHtml(block.text)}</div>`;
    case 'note':
      return `<div class="callout callout-note"><strong>Note:</strong> ${escapeHtml(block.text)}</div>`;
    case 'tryIt':
      return `<div class="callout callout-tryit"><strong>${escapeHtml(block.title)}:</strong> ${escapeHtml(block.description)}<br><em>Expected:</em> ${escapeHtml(block.expectedResult)}</div>`;
    case 'table':
      return `<table><thead><tr>${block.headers.map((h) => `<th>${escapeHtml(h)}</th>`).join('')}</tr></thead><tbody>${block.rows.map((row) => `<tr>${row.map((cell) => `<td>${escapeHtml(cell)}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
    case 'link':
      return `<a href="${block.href}">${escapeHtml(block.text)}</a>`;
    case 'example':
      return `<div class="example"><strong>Example:</strong> ${escapeHtml(block.description)}</div>`;
    case 'image':
      return `<figure><img src="${block.src}" alt="${escapeHtml(block.alt)}"><figcaption>${block.caption ? escapeHtml(block.caption) : ''}</figcaption></figure>`;
    case 'diagram':
      return `<figure class="diagram">${block.content}<figcaption>${escapeHtml(block.alt)}</figcaption></figure>`;
    default:
      return '';
  }
}

function escapeHtml(text: string): string {
  const map: Record<string, string> = {
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#039;',
  };
  return text.replace(/[&<>"']/g, (m) => map[m]);
}

/** Extract headings from content for "On this page" outline */
export function extractHeadings(blocks: ContentBlock[]): Array<{ text: string; id: string; level: number }> {
  const headings: Array<{ text: string; id: string; level: number }> = [];
  for (const block of blocks) {
    if (block.type === 'h2') {
      headings.push({ text: block.text, id: block.id || '', level: 2 });
    } else if (block.type === 'h3') {
      headings.push({ text: block.text, id: '', level: 3 });
    }
  }
  return headings;
}

/** Convert a page to a self-contained HTML document */
export function pageToHtml(page: DocsPage, allPages: DocsPage[]): string {
  const title = escapeHtml(page.title);
  const html = page.content.map(renderBlockToHtml).join('\n');

  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${title}</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; max-width: 900px; margin: 0 auto; padding: 20px; line-height: 1.6; color: #1b1530; }
    h1 { font-size: 2em; margin: 1em 0 0.5em 0; }
    h2 { font-size: 1.5em; margin: 1.5em 0 0.5em 0; border-bottom: 2px solid #6c3be8; padding-bottom: 0.3em; }
    h3 { font-size: 1.2em; margin: 1em 0 0.5em 0; }
    p { margin: 0.5em 0; }
    table { border-collapse: collapse; width: 100%; margin: 1em 0; }
    th, td { border: 1px solid #e4e0f0; padding: 0.5em; text-align: left; }
    th { background-color: #efeafd; }
    code { background-color: #f6f5fb; padding: 2px 6px; border-radius: 3px; font-family: 'JetBrains Mono', monospace; }
    pre { background-color: #f6f5fb; padding: 1em; border-radius: 6px; overflow-x: auto; }
    .callout { border-left: 4px solid #6c3be8; padding: 0.5em 1em; margin: 1em 0; background-color: #f6f5fb; border-radius: 4px; }
    .callout-warn { border-left-color: #d97706; background-color: #fef3c7; }
    .callout-tip { border-left-color: #1fa971; background-color: #d1fae5; }
    @media print { body { font-size: 11pt; } }
  </style>
</head>
<body>
  <h1>${title}</h1>
  <p><small>${page.section}${page.subsection ? ` > ${page.subsection}` : ''}</small></p>
  ${html}
</body>
</html>`;
}
