import { describe, it, expect } from 'vitest';
import {
  parseMarkdown,
  exportToMarkdown,
  exportToHtml,
  exportToJson,
  BlockNode,
} from '../index.js';

describe('bridge.ts Markdown & HTML Serialization', () => {
  describe('parseMarkdown', () => {
    it('parses frontmatter, tags, backlinks, and standard block types', () => {
      const md = [
        '---',
        'title: Architecture Notes',
        'author: Alice',
        '---',
        '# Main Heading',
        '### Sub Heading',
        '- Bullet item',
        '* Star bullet',
        '1. First step',
        '- [ ] Unchecked task',
        '- [x] Checked task',
        '> Quoted insight with #architecture and [[Roadmap]]',
        '---',
        '```ts',
        'const x: number = 42;',
        '```',
        'Plain paragraph',
      ].join('\n');

      const res = parseMarkdown(md);
      expect(res.frontmatter).toEqual({
        title: 'Architecture Notes',
        author: 'Alice',
      });
      expect(res.tags).toEqual(['architecture']);
      expect(res.backlinks).toEqual(['Roadmap']);

      expect(res.blocks.map((b) => b.type)).toEqual([
        'heading',
        'heading',
        'bullet',
        'bullet',
        'ordered',
        'todo',
        'todo',
        'quote',
        'divider',
        'code',
        'text',
      ]);
      expect(res.blocks[0]).toMatchObject({ type: 'heading', content: 'Main Heading', properties: { level: 1 } });
      expect(res.blocks[1]).toMatchObject({ type: 'heading', content: 'Sub Heading', properties: { level: 3 } });
      expect(res.blocks[5]).toMatchObject({ type: 'todo', content: 'Unchecked task', properties: { checked: false } });
      expect(res.blocks[6]).toMatchObject({ type: 'todo', content: 'Checked task', properties: { checked: true } });
      expect(res.blocks[9]).toMatchObject({
        type: 'code',
        content: 'const x: number = 42;',
        properties: { language: 'ts' },
      });
    });

    it('flushes trailing unclosed code block buffer at EOF', () => {
      const withLang = parseMarkdown('```js\nconst x = 1;\nconsole.log(x);');
      expect(withLang.blocks).toHaveLength(1);
      expect(withLang.blocks[0]).toMatchObject({
        type: 'code',
        content: 'const x = 1;\nconsole.log(x);',
        properties: { language: 'js' },
      });

      const withoutLang = parseMarkdown('```\nhello\nworld');
      expect(withoutLang.blocks).toHaveLength(1);
      expect(withoutLang.blocks[0]).toMatchObject({
        type: 'code',
        content: 'hello\nworld',
      });
      expect(withoutLang.blocks[0].properties).toBeUndefined();

      const emptyUnclosedFence = parseMarkdown('```');
      expect(emptyUnclosedFence.blocks).toHaveLength(1);
      expect(emptyUnclosedFence.blocks[0]).toMatchObject({
        type: 'code',
        content: '',
      });
    });

    it('preserves empty list, todo, quote, and heading blocks instead of falling back to text', () => {
      const md = ['- ', '* ', '1. ', '- [ ] ', '- [x] ', '- [ ]', '> ', '# '].join('\n');
      const res = parseMarkdown(md);

      expect(res.blocks).toHaveLength(8);
      expect(res.blocks[0]).toMatchObject({ type: 'bullet', content: '', properties: { listType: 'bullet' } });
      expect(res.blocks[1]).toMatchObject({ type: 'bullet', content: '', properties: { listType: 'bullet' } });
      expect(res.blocks[2]).toMatchObject({ type: 'ordered', content: '', properties: { listType: 'ordered' } });
      expect(res.blocks[3]).toMatchObject({
        type: 'todo',
        content: '',
        properties: { listType: 'todo', checked: false },
      });
      expect(res.blocks[4]).toMatchObject({
        type: 'todo',
        content: '',
        properties: { listType: 'todo', checked: true },
      });
      expect(res.blocks[5]).toMatchObject({
        type: 'todo',
        content: '',
        properties: { listType: 'todo', checked: false },
      });
      expect(res.blocks[6]).toMatchObject({ type: 'quote', content: '' });
      expect(res.blocks[7]).toMatchObject({ type: 'heading', content: '', properties: { level: 1 } });
    });

    it('normalizes CRLF line endings and parses frontmatter at EOF', () => {
      const res = parseMarkdown('---\r\ntitle: CRLF\r\n---');
      expect(res.frontmatter).toEqual({ title: 'CRLF' });
      expect(res.blocks).toHaveLength(0);
    });
  });

  describe('exportToMarkdown', () => {
    it('serializes rich block properties for callout, toggle, math, table, kanban, bookmark, image, embed, and widget', () => {
      const blocks: BlockNode[] = [
        {
          id: 'b-callout',
          type: 'callout',
          content: 'Watch out\nSecond line',
          properties: { calloutIcon: '⚠️', calloutBg: 'amber' },
        },
        {
          id: 'b-toggle-open',
          type: 'toggle',
          content: 'Expanded Details',
          properties: { expanded: true },
        },
        {
          id: 'b-toggle-closed',
          type: 'toggle',
          content: 'Collapsed Details',
          properties: { expanded: false },
        },
        {
          id: 'b-math-prop',
          type: 'math',
          content: '',
          properties: { formula: 'E = mc^2' },
        },
        {
          id: 'b-math-content',
          type: 'math',
          content: '\\sum_{i=1}^n i',
        },
        {
          id: 'b-table',
          type: 'table',
          content: '',
          properties: {
            hasHeader: true,
            rows: [
              ['Name', 'Notes'],
              ['Alpha | Beta', 'Line 1\nLine 2'],
              ['Gamma'],
            ],
          },
        },
        {
          id: 'b-kanban',
          type: 'kanban',
          content: '',
          properties: {
            kanbanTitle: 'Sprint Board',
            columns: [
              {
                id: 'col-1',
                title: 'To Do',
                cards: [
                  { id: 'c-1', title: 'Write tests', description: 'Cover edge cases' },
                  { id: 'c-2', title: 'Ship PR' },
                ],
              },
              {
                id: 'col-2',
                title: 'Done',
                cards: [],
              },
            ],
          },
        },
        {
          id: 'b-bookmark',
          type: 'bookmark',
          content: '',
          properties: {
            bookmarkUrl: 'https://catnoted.com',
            bookmarkTitle: 'CatNoted',
            bookmarkDescription: 'Spatial knowledge workspace',
          },
        },
        {
          id: 'b-image',
          type: 'image',
          content: '',
          properties: {
            url: 'https://catnoted.com/logo.png',
            caption: 'CatNoted Logo',
            width: 50,
            align: 'center',
          },
        },
        {
          id: 'b-embed',
          type: 'embed',
          content: '',
          properties: { refPageId: 'page-roadmap' },
        },
        {
          id: 'b-widget',
          type: 'widget',
          content: '',
          properties: {
            widgetId: 'clock-1',
            srcDoc: '<div>12:00</div>',
          },
        },
      ];

      const md = exportToMarkdown({ blocks });

      expect(md).toContain('> ⚠️ Watch out\n> Second line');
      expect(md).toContain('<details open>\n<summary>Expanded Details</summary>\n</details>');
      expect(md).toContain('<details>\n<summary>Collapsed Details</summary>\n</details>');
      expect(md).toContain('$$\nE = mc^2\n$$');
      expect(md).toContain('$$\n\\sum_{i=1}^n i\n$$');
      expect(md).toContain('| Name | Notes |\n| --- | --- |\n| Alpha \\| Beta | Line 1<br>Line 2 |\n| Gamma |  |');
      expect(md).toContain('### Sprint Board');
      expect(md).toContain('#### To Do\n- Write tests — Cover edge cases\n- Ship PR');
      expect(md).toContain('#### Done');
      expect(md).toContain('[CatNoted](https://catnoted.com) — Spatial knowledge workspace');
      expect(md).toContain('![CatNoted Logo](https://catnoted.com/logo.png)');
      expect(md).toContain('![[page-roadmap]]');
      expect(md).toContain('**Widget: clock-1**');
      expect(md).toContain('```html\n<div>12:00</div>\n```');
    });

    it('exports table without header row when hasHeader is false', () => {
      const md = exportToMarkdown({
        blocks: [
          {
            id: 't1',
            type: 'table',
            content: '',
            properties: {
              hasHeader: false,
              rows: [['A', 'B'], ['C', 'D']],
            },
          },
        ],
      });

      expect(md).toBe('|  |  |\n| --- | --- |\n| A | B |\n| C | D |');
    });

    it('uses four-backtick fence when code or widget srcDoc contains triple backticks', () => {
      const md = exportToMarkdown({
        blocks: [
          {
            id: 'c1',
            type: 'code',
            content: 'const md = "```js\\n1\\n```";',
            properties: { language: 'ts' },
          },
          {
            id: 'w1',
            type: 'widget',
            content: '',
            properties: { widgetId: 'w-fence', srcDoc: '<pre>```</pre>' },
          },
        ],
      });

      expect(md).toContain('````ts\nconst md = "```js\\n1\\n```";\n````');
      expect(md).toContain('````html\n<pre>```</pre>\n````');
    });
  });

  describe('exportToHtml', () => {
    it('serializes all rich blocks with structured properties and closes preceding lists', () => {
      const blocks: BlockNode[] = [
        { id: 'b-1', type: 'bullet', content: 'Item 1' },
        {
          id: 'b-callout',
          type: 'callout',
          content: 'Heads up!',
          properties: { calloutIcon: '🔥', calloutBg: 'rose' },
        },
        {
          id: 'b-toggle',
          type: 'toggle',
          content: 'More info',
          properties: { expanded: false },
        },
        {
          id: 'b-math',
          type: 'math',
          content: '',
          properties: { formula: 'a^2 + b^2 = c^2' },
        },
        {
          id: 'b-table',
          type: 'table',
          content: '',
          properties: {
            rows: [
              ['Col 1', 'Col 2'],
              ['Val 1', 'Val 2'],
            ],
          },
        },
        {
          id: 'b-kanban',
          type: 'kanban',
          content: '',
          properties: {
            kanbanTitle: 'Q4 Launch',
            columns: [
              {
                id: 'c1',
                title: 'Ready',
                cards: [{ id: 'card1', title: 'QA Sign-off', description: 'Verify bridge' }],
              },
            ],
          },
        },
        {
          id: 'b-bookmark',
          type: 'bookmark',
          content: '',
          properties: {
            bookmarkUrl: 'https://catnoted.com/docs',
            bookmarkTitle: 'CatNoted Docs',
            bookmarkDescription: 'Documentation portal',
            bookmarkFavicon: 'https://catnoted.com/favicon.ico',
          },
        },
        {
          id: 'b-image',
          type: 'image',
          content: '',
          properties: {
            url: 'https://catnoted.com/preview.png',
            caption: 'Workspace preview',
            width: 75,
            align: 'right',
          },
        },
        {
          id: 'b-embed',
          type: 'embed',
          content: 'Roadmap',
          properties: { refPageId: 'page-roadmap' },
        },
        {
          id: 'b-widget',
          type: 'widget',
          content: '',
          properties: {
            widgetId: 'calc-1',
            srcDoc: '<button>Calculate</button>',
          },
        },
      ];

      const html = exportToHtml({ blocks });

      expect(html).toContain('<ul>\n<li>Item 1</li>\n</ul>\n<aside class="callout" data-callout-bg="rose">');
      expect(html).toContain('<span>🔥</span> <span>Heads up!</span>');
      expect(html).toContain('<details class="toggle"><summary>More info</summary></details>');
      expect(html).toContain('<div class="math">$$a^2 + b^2 = c^2$$</div>');
      expect(html).toContain('<table>\n<thead>\n<tr><th>Col 1</th><th>Col 2</th></tr>\n</thead>\n<tbody>\n<tr><td>Val 1</td><td>Val 2</td></tr>\n</tbody>\n</table>');
      expect(html).toContain('<h3>Q4 Launch</h3>');
      expect(html).toContain('<h4>Ready</h4>');
      expect(html).toContain('<li><strong>QA Sign-off</strong> — Verify bridge</li>');
      expect(html).toContain('<img class="bookmark-favicon" src="https://catnoted.com/favicon.ico" alt="" />');
      expect(html).toContain('<a href="https://catnoted.com/docs" target="_blank" rel="noopener noreferrer">CatNoted Docs</a>');
      expect(html).toContain('<p class="bookmark-description">Documentation portal</p>');
      expect(html).toContain('<figure style="text-align: right"><img src="https://catnoted.com/preview.png" alt="Workspace preview" style="width: 75%" /><figcaption>Workspace preview</figcaption></figure>');
      expect(html).toContain('<div class="embed" data-ref-page-id="page-roadmap"><strong>Embed:</strong> Roadmap</div>');
      expect(html).toContain('<div class="widget" data-widget-id="calc-1">');
      expect(html).toContain('<pre><code>&lt;button&gt;Calculate&lt;/button&gt;</code></pre>');
    });

    it('escapes XSS payloads across all rich block properties and blocks dangerous URL schemes', () => {
      const xss = '<script>alert("xss")</script>';
      const attrBreakout = '" onclick="alert(1)';

      const html = exportToHtml({
        blocks: [
          {
            id: 'h-bad',
            type: 'heading',
            content: xss,
            properties: { level: '1><script>alert(1)</script>' as unknown as 1 },
          },
          {
            id: 'c-xss',
            type: 'callout',
            content: xss,
            properties: { calloutIcon: xss, calloutBg: attrBreakout },
          },
          {
            id: 't-xss',
            type: 'toggle',
            content: xss,
            properties: { expanded: true },
          },
          {
            id: 'm-xss',
            type: 'math',
            content: '',
            properties: { formula: `x < y & ${xss}` },
          },
          {
            id: 'tbl-xss',
            type: 'table',
            content: '',
            properties: {
              rows: [[xss], [`<img src=x onerror=alert(1)>`]],
            },
          },
          {
            id: 'k-xss',
            type: 'kanban',
            content: '',
            properties: {
              kanbanTitle: xss,
              columns: [
                {
                  id: 'col-x',
                  title: xss,
                  cards: [{ id: 'cx', title: xss, description: xss }],
                },
              ],
            },
          },
          {
            id: 'bm-xss',
            type: 'bookmark',
            content: '',
            properties: {
              bookmarkUrl: 'javascript:alert(1)',
              bookmarkTitle: xss,
              bookmarkDescription: xss,
              bookmarkFavicon: 'javascript:alert(2)',
            },
          },
          {
            id: 'img-xss',
            type: 'image',
            content: '',
            properties: {
              url: 'data:text/html,<script>alert(1)</script>',
              caption: `${xss} ${attrBreakout}`,
              align: 'center" onclick="alert(1)' as 'center',
            },
          },
          {
            id: 'img-svg-xss',
            type: 'image',
            content: '',
            properties: {
              url: 'data:image/svg+xml,<svg onload=alert(1)>',
              caption: 'svg attempt',
            },
          },
          {
            id: 'emb-xss',
            type: 'embed',
            content: xss,
            properties: { refPageId: attrBreakout },
          },
          {
            id: 'w-xss',
            type: 'widget',
            content: '',
            properties: {
              widgetId: attrBreakout,
              srcDoc: '<div><script>alert("widget-xss")</script></div>',
            },
          },
        ],
      });

      expect(html).not.toContain('<script>');
      expect(html).not.toContain('<img src=x');
      expect(html).not.toContain('onclick="alert');
      expect(html).not.toContain('javascript:');
      expect(html).not.toContain('data:text/html');
      expect(html).not.toContain('data:image/svg+xml');
      expect(html).toContain('&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;');
      expect(html).toContain('&lt;img src=x onerror=alert(1)&gt;');
      expect(html).toContain('&quot; onclick=&quot;alert(1)');
      expect(html).toContain('&lt;div&gt;&lt;script&gt;alert(&quot;widget-xss&quot;)&lt;/script&gt;&lt;/div&gt;');
      expect(html).toContain('<h1>&lt;script&gt;');

      const parsed = new DOMParser().parseFromString(html, 'text/html');
      expect(parsed.querySelectorAll('script')).toHaveLength(0);
      expect(parsed.querySelectorAll('img')).toHaveLength(0);
      parsed.querySelectorAll('*').forEach((el) => {
        for (const attr of Array.from(el.attributes)) {
          expect(attr.name.toLowerCase().startsWith('on')).toBe(false);
          expect(attr.value.toLowerCase()).not.toContain('javascript:');
        }
      });
      expect(parsed.querySelector('h1')?.textContent).toBe(xss);
    });

    it('allows safe raster data URLs for images and renders graph/canvas metadata', () => {
      const html = exportToHtml({
        blocks: [
          {
            id: 'img-png',
            type: 'image',
            content: '',
            properties: {
              url: 'data:image/png;base64,iVBORw0KGgo=',
              caption: 'PNG pixel',
            },
          },
        ],
        graphNodes: [{ id: 'n1', label: 'Node <1>', type: 'page' }],
        graphEdges: [{ id: 'e1', source: 'n1', target: 'n2', type: 'link' }],
        canvasElements: [{ id: 'ce1', type: 'note', x: 10, y: 20, width: 100, height: 100, zIndex: 1, rotation: 0, text: 'Sticky <note>' }],
      });

      expect(html).toContain('src="data:image/png;base64,iVBORw0KGgo="');
      expect(html).toContain('Node &lt;1&gt;');
      expect(html).toContain('Sticky &lt;note&gt;');
    });

    it('blocks control characters, vbscript, and protocol-relative URLs and handles empty rich block fallbacks', () => {
      const html = exportToHtml({
        blocks: [
          { id: 't-empty', type: 'table', content: '' },
          { id: 't-nohdr', type: 'table', content: '', properties: { hasHeader: false, rows: [['A', 'B']] } },
          { id: 'w-nosrc', type: 'widget', content: '', properties: { widgetId: 'standby-1' } },
          { id: 'e-noref', type: 'embed', content: 'Standalone Embed' },
          { id: 'bm-ctrl', type: 'bookmark', content: '', properties: { bookmarkUrl: 'java\tscript:alert(1)' } },
          { id: 'bm-vbs', type: 'bookmark', content: '', properties: { bookmarkUrl: 'VBSCRIPT:msgbox(1)' } },
          { id: 'img-proto-rel', type: 'image', content: '', properties: { url: '//evil.example/a.png', caption: 'rel' } },
        ],
      });

      expect(html).toContain('<table></table>');
      expect(html).toContain('<table>\n<tbody>\n<tr><td>A</td><td>B</td></tr>\n</tbody>\n</table>');
      expect(html).toContain('<div class="widget" data-widget-id="standby-1">\n<p><strong>Widget:</strong> standby-1</p>\n</div>');
      expect(html).toContain('<div class="embed"><strong>Embed:</strong> Standalone Embed</div>');
      expect(html).not.toContain('href=');
      expect(html).not.toContain('<img');
    });
  });

  describe('exportToJson', () => {
    it('exports formatted JSON preserving blocks and metadata', () => {
      const data = {
        blocks: [{ id: '1', type: 'math' as const, content: '', properties: { formula: 'x^2' } }],
        frontmatter: { title: 'Test' },
      };
      const parsed = JSON.parse(exportToJson(data));
      expect(parsed).toEqual(data);
    });
  });
});
