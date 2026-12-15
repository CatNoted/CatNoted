import { BlockNode } from './block.js';
import { CanvasElement } from './canvas.js';
import { GraphNode, GraphEdge } from './graph.js';

export interface ImportResult {
  blocks: BlockNode[];
  frontmatter: Record<string, any>;
  tags: string[];
  backlinks: string[];
}

export interface ExportData {
  blocks: BlockNode[];
  canvasElements?: CanvasElement[];
  graphNodes?: GraphNode[];
  graphEdges?: GraphEdge[];
  frontmatter?: Record<string, any>;
}

export function parseMarkdown(markdown: string): ImportResult {
  const result: ImportResult = {
    blocks: [],
    frontmatter: {},
    tags: [],
    backlinks: []
  };

  let content = markdown.replace(/\r/g, '');

  // Extract frontmatter
  const frontmatterRegex = /^---\n([\s\S]*?)\n---(?:\n|$)/;
  const match = content.match(frontmatterRegex);
  if (match && match[1] !== undefined) {
    const yaml = match[1];
    yaml.split('\n').forEach((line: string) => {
      const colonIndex = line.indexOf(':');
      if (colonIndex !== -1) {
        const key = line.slice(0, colonIndex).trim();
        const value = line.slice(colonIndex + 1).trim();
        result.frontmatter[key] = value;
      }
    });
    content = content.replace(frontmatterRegex, '');
  }

  // Extract tags and backlinks
  const tagRegex = /#([a-zA-Z0-9_-]+)/g;
  const backlinkRegex = /\[\[(.*?)\]\]/g;

  let tagMatch;
  while ((tagMatch = tagRegex.exec(content)) !== null) {
    if (tagMatch[1] && !result.tags.includes(tagMatch[1])) {
      result.tags.push(tagMatch[1]);
    }
  }

  let backlinkMatch;
  while ((backlinkMatch = backlinkRegex.exec(content)) !== null) {
    if (backlinkMatch[1] && !result.backlinks.includes(backlinkMatch[1])) {
      result.backlinks.push(backlinkMatch[1]);
    }
  }

  // Very basic block parsing
  const lines = content.split('\n');
  let currentBlockId = 1;
  let inCodeBlock = false;
  let codeContent: string[] = [];
  let codeLanguage = '';

  const flushCodeBlock = () => {
    result.blocks.push({
      id: `block-${currentBlockId++}`,
      type: 'code',
      content: codeContent.join('\n'),
      ...(codeLanguage ? { properties: { language: codeLanguage } } : {}),
    });
    inCodeBlock = false;
    codeContent = [];
    codeLanguage = '';
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    if (line === undefined) continue;

    if (line.startsWith('```')) {
      if (inCodeBlock) {
        flushCodeBlock();
      } else {
        inCodeBlock = true;
        codeLanguage = line.slice(3).trim();
      }
      continue;
    }

    if (inCodeBlock) {
      codeContent.push(line);
      continue;
    }

    if (line.trim() === '---') {
      result.blocks.push({
        id: `block-${currentBlockId++}`,
        type: 'divider',
        content: '---'
      });
      continue;
    }

    const headingMatch = line.match(/^(#{1,6})\s+(.*)/);
    if (headingMatch && headingMatch[1] !== undefined && headingMatch[2] !== undefined) {
      result.blocks.push({
        id: `block-${currentBlockId++}`,
        type: 'heading',
        content: headingMatch[2],
        properties: { level: headingMatch[1].length as 1|2|3|4|5|6 }
      });
      continue;
    }

    const todoMatch = line.match(/^-\s+\[([ xX])\](?:\s+(.*))?$/);
    if (todoMatch && todoMatch[1] !== undefined) {
      result.blocks.push({
        id: `block-${currentBlockId++}`,
        type: 'todo',
        content: todoMatch[2] ?? '',
        properties: { listType: 'todo', checked: todoMatch[1].toLowerCase() === 'x' }
      });
      continue;
    }

    const bulletMatch = line.match(/^[-*]\s+(.*)/);
    if (bulletMatch && bulletMatch[1] !== undefined) {
      result.blocks.push({
        id: `block-${currentBlockId++}`,
        type: 'bullet',
        content: bulletMatch[1],
        properties: { listType: 'bullet' }
      });
      continue;
    }

    const orderedMatch = line.match(/^\d+\.\s+(.*)/);
    if (orderedMatch && orderedMatch[1] !== undefined) {
      result.blocks.push({
        id: `block-${currentBlockId++}`,
        type: 'ordered',
        content: orderedMatch[1],
        properties: { listType: 'ordered' }
      });
      continue;
    }

    const quoteMatch = line.match(/^>\s+(.*)/);
    if (quoteMatch && quoteMatch[1] !== undefined) {
      result.blocks.push({
        id: `block-${currentBlockId++}`,
        type: 'quote',
        content: quoteMatch[1]
      });
      continue;
    }

    if (line.trim() !== '') {
      result.blocks.push({
        id: `block-${currentBlockId++}`,
        type: 'text',
        content: line
      });
    }
  }

  if (inCodeBlock) {
    flushCodeBlock();
  }

  return result;
}

export function exportToMarkdown(data: ExportData): string {
  let md = '';

  if (data.frontmatter && Object.keys(data.frontmatter).length > 0) {
    md += '---\n';
    for (const [key, value] of Object.entries(data.frontmatter)) {
      md += `${key}: ${value}\n`;
    }
    md += '---\n\n';
  }

  for (const block of data.blocks) {
    switch (block.type) {
      case 'heading': {
        const rawLevel = Number(block.properties?.level);
        const level = Number.isInteger(rawLevel) && rawLevel >= 1 && rawLevel <= 6 ? rawLevel : 1;
        md += `${'#'.repeat(level)} ${block.content}\n\n`;
        break;
      }
      case 'bullet':
        md += `- ${block.content}\n`;
        break;
      case 'ordered':
        md += `1. ${block.content}\n`;
        break;
      case 'todo':
        md += `- [${block.properties?.checked ? 'x' : ' '}] ${block.content}\n`;
        break;
      case 'quote':
        md += `> ${block.content}\n\n`;
        break;
      case 'code': {
        const lang = block.properties?.language || '';
        const fence = block.content.includes('```') ? '````' : '```';
        md += `${fence}${lang}\n${block.content}\n${fence}\n\n`;
        break;
      }
      case 'divider':
        md += `---\n\n`;
        break;
      case 'callout': {
        const icon = block.properties?.calloutIcon || '💡';
        const lines = (block.content || '').split('\n');
        const formatted = lines.map((line, idx) => (idx === 0 ? `> ${icon} ${line}` : `> ${line}`)).join('\n');
        md += `${formatted}\n\n`;
        break;
      }
      case 'toggle': {
        const isExpanded = block.properties?.expanded !== false;
        md += `<details${isExpanded ? ' open' : ''}>\n<summary>${block.content}</summary>\n</details>\n\n`;
        break;
      }
      case 'math': {
        const formula = block.properties?.formula || block.content || '';
        md += `$$\n${formula}\n$$\n\n`;
        break;
      }
      case 'table': {
        const rows = block.properties?.rows;
        if (Array.isArray(rows) && rows.length > 0) {
          const colCount = Math.max(1, ...rows.map((row) => (Array.isArray(row) ? row.length : 0)));
          const formatRow = (row: string[]) => {
            const cells: string[] = [];
            for (let c = 0; c < colCount; c++) {
              const raw = row[c] ?? '';
              cells.push(String(raw).replace(/\|/g, '\\|').replace(/\r?\n/g, '<br>'));
            }
            return `| ${cells.join(' | ')} |`;
          };
          const hasHeader = block.properties?.hasHeader !== false;
          const separator = `| ${Array(colCount).fill('---').join(' | ')} |`;
          const mdRows: string[] = [];
          if (hasHeader) {
            mdRows.push(formatRow(rows[0] || []));
            mdRows.push(separator);
            for (let r = 1; r < rows.length; r++) {
              mdRows.push(formatRow(rows[r] || []));
            }
          } else {
            mdRows.push(formatRow([]));
            mdRows.push(separator);
            for (let r = 0; r < rows.length; r++) {
              mdRows.push(formatRow(rows[r] || []));
            }
          }
          md += `${mdRows.join('\n')}\n\n`;
        } else if (block.content) {
          md += `${block.content}\n\n`;
        }
        break;
      }
      case 'kanban': {
        const title = block.properties?.kanbanTitle || block.content || 'Kanban Board';
        const columns = Array.isArray(block.properties?.columns) ? block.properties.columns : [];
        const lines: string[] = [`### ${title}`];
        for (const col of columns) {
          lines.push('');
          lines.push(`#### ${col.title || 'Untitled Column'}`);
          for (const card of Array.isArray(col.cards) ? col.cards : []) {
            const desc = card.description ? ` — ${card.description}` : '';
            lines.push(`- ${card.title}${desc}`);
          }
        }
        md += `${lines.join('\n')}\n\n`;
        break;
      }
      case 'bookmark': {
        const url = block.properties?.bookmarkUrl || block.content || '';
        const title = block.properties?.bookmarkTitle || url || 'Bookmark';
        const desc = block.properties?.bookmarkDescription;
        if (url) {
          md += `[${title}](${url})${desc ? ` — ${desc}` : ''}\n\n`;
        } else if (title) {
          md += `${title}${desc ? ` — ${desc}` : ''}\n\n`;
        }
        break;
      }
      case 'image': {
        const url = block.properties?.url || block.content || '';
        const caption = block.properties?.caption || '';
        if (url || caption) {
          md += `![${caption}](${url})\n\n`;
        }
        break;
      }
      case 'embed': {
        const refPageId = block.properties?.refPageId;
        if (refPageId) {
          md += block.content
            ? `![[${refPageId}|${block.content}]]\n\n`
            : `![[${refPageId}]]\n\n`;
        } else if (block.content) {
          md += `![[${block.content}]]\n\n`;
        }
        break;
      }
      case 'widget': {
        const widgetId = block.properties?.widgetId || block.content || 'unassigned';
        const srcDoc = block.properties?.srcDoc;
        md += `**Widget: ${widgetId}**\n\n`;
        if (srcDoc) {
          const fence = srcDoc.includes('```') ? '````' : '```';
          md += `${fence}html\n${srcDoc}\n${fence}\n\n`;
        }
        break;
      }
      default:
        md += `${block.content}\n\n`;
    }
  }

  if (data.graphNodes && data.graphNodes.length > 0) {
    md += `\n## Graph Nodes\n\n`;
    for (const node of data.graphNodes) {
      md += `- ${node.label} (${node.type})\n`;
    }
    md += `\n`;
  }

  if (data.graphEdges && data.graphEdges.length > 0) {
    md += `## Graph Edges\n\n`;
    for (const edge of data.graphEdges) {
      md += `- ${edge.source} -> ${edge.target} (${edge.type})\n`;
    }
    md += `\n`;
  }

  if (data.canvasElements && data.canvasElements.length > 0) {
    md += `## Canvas Elements\n\n`;
    for (const element of data.canvasElements) {
      if (element.type === 'note' && element.text) {
        md += `- Note: ${element.text}\n`;
      } else {
        md += `- ${element.type} at (${element.x}, ${element.y})\n`;
      }
    }
    md += `\n`;
  }

  return md.trim();
}

export function exportToJson(data: ExportData): string {
  return JSON.stringify(data, null, 2);
}

export function exportToHtml(data: ExportData): string {
  let html = '<!DOCTYPE html>\n<html>\n<head>\n<meta charset="utf-8">\n<style>\n';
  html += 'body { font-family: system-ui, sans-serif; line-height: 1.6; max-width: 800px; margin: 0 auto; padding: 2rem; }\n';
  html += 'img { max-width: 100%; }\n';
  html += 'blockquote { border-left: 4px solid #ccc; margin-left: 0; padding-left: 1rem; }\n';
  html += 'code { background: #f4f4f4; padding: 0.2rem 0.4rem; border-radius: 4px; }\n';
  html += 'pre code { display: block; padding: 1rem; overflow-x: auto; }\n';
  html += 'ul { list-style-type: disc; }\n';
  html += 'ol { list-style-type: decimal; }\n';
  html += 'table { border-collapse: collapse; width: 100%; margin: 1rem 0; }\n';
  html += 'th, td { border: 1px solid #d4d4d8; padding: 0.5rem 0.75rem; text-align: left; }\n';
  html += 'th { background: #f4f4f5; font-weight: 600; }\n';
  html += '.callout { display: flex; gap: 0.75rem; padding: 0.875rem 1rem; border-radius: 0.75rem; background: #f4f4f5; border: 1px solid #e4e4e7; margin: 0.75rem 0; }\n';
  html += '.bookmark, .embed, .widget, .kanban { border: 1px solid #e4e4e7; border-radius: 0.75rem; padding: 0.875rem 1rem; margin: 0.75rem 0; }\n';
  html += '.math { text-align: center; padding: 0.75rem; background: #fafafa; border-radius: 0.5rem; margin: 0.75rem 0; }\n';
  html += 'figure { margin: 1rem 0; }\n';
  html += 'figcaption { font-size: 0.875rem; color: #71717a; margin-top: 0.375rem; }\n';
  html += '</style>\n</head>\n<body>\n';

  let inList: 'ul' | 'ol' | null = null;
  const closeListIfOpen = (currentType: 'ul' | 'ol' | null) => {
    if (inList && inList !== currentType) {
      html += `</${inList}>\n`;
      inList = null;
    }
  };

  for (const block of data.blocks) {
    const blockListType = block.type === 'bullet' || block.type === 'todo' ? 'ul' : block.type === 'ordered' ? 'ol' : null;

    closeListIfOpen(blockListType);

    if (blockListType && !inList) {
      html += `<${blockListType}>\n`;
      inList = blockListType;
    }

    switch (block.type) {
      case 'heading': {
        const rawLevel = Number(block.properties?.level);
        const level = Number.isInteger(rawLevel) && rawLevel >= 1 && rawLevel <= 6 ? rawLevel : 1;
        html += `<h${level}>${escapeHtml(block.content)}</h${level}>\n`;
        break;
      }
      case 'bullet':
        html += `<li>${escapeHtml(block.content)}</li>\n`;
        break;
      case 'ordered':
        html += `<li>${escapeHtml(block.content)}</li>\n`;
        break;
      case 'todo':
        html += `<li><input type="checkbox" ${block.properties?.checked ? 'checked' : ''} disabled> ${escapeHtml(block.content)}</li>\n`;
        break;
      case 'quote':
        html += `<blockquote>${escapeHtml(block.content)}</blockquote>\n`;
        break;
      case 'code': {
        const lang = block.properties?.language;
        const langAttr = lang ? ` class="language-${escapeHtml(String(lang))}"` : '';
        html += `<pre><code${langAttr}>${escapeHtml(block.content)}</code></pre>\n`;
        break;
      }
      case 'divider':
        html += `<hr />\n`;
        break;
      case 'callout': {
        const icon = String(block.properties?.calloutIcon || '💡');
        const bg = block.properties?.calloutBg;
        const dataBg = bg ? ` data-callout-bg="${escapeHtml(String(bg))}"` : '';
        html += `<aside class="callout"${dataBg}><span>${escapeHtml(icon)}</span> <span>${escapeHtml(block.content)}</span></aside>\n`;
        break;
      }
      case 'toggle': {
        const isExpanded = block.properties?.expanded !== false;
        html += `<details class="toggle"${isExpanded ? ' open' : ''}><summary>${escapeHtml(block.content)}</summary></details>\n`;
        break;
      }
      case 'math': {
        const formula = String(block.properties?.formula || block.content || '');
        html += `<div class="math">$$${escapeHtml(formula)}$$</div>\n`;
        break;
      }
      case 'table': {
        const rows = block.properties?.rows;
        if (Array.isArray(rows) && rows.length > 0) {
          const colCount = Math.max(1, ...rows.map((row) => (Array.isArray(row) ? row.length : 0)));
          const hasHeader = block.properties?.hasHeader !== false;
          const renderCells = (row: string[], tag: 'th' | 'td') => {
            let cells = '';
            for (let c = 0; c < colCount; c++) {
              cells += `<${tag}>${escapeHtml(String(row[c] ?? ''))}</${tag}>`;
            }
            return `<tr>${cells}</tr>\n`;
          };
          html += `<table>\n`;
          if (hasHeader) {
            html += `<thead>\n${renderCells(rows[0] || [], 'th')}</thead>\n`;
            if (rows.length > 1) {
              html += `<tbody>\n`;
              for (let r = 1; r < rows.length; r++) {
                html += renderCells(rows[r] || [], 'td');
              }
              html += `</tbody>\n`;
            }
          } else {
            html += `<tbody>\n`;
            for (let r = 0; r < rows.length; r++) {
              html += renderCells(rows[r] || [], 'td');
            }
            html += `</tbody>\n`;
          }
          html += `</table>\n`;
        } else if (block.content) {
          html += `<p>${escapeHtml(block.content)}</p>\n`;
        } else {
          html += `<table></table>\n`;
        }
        break;
      }
      case 'kanban': {
        const title = String(block.properties?.kanbanTitle || block.content || 'Kanban Board');
        const columns = Array.isArray(block.properties?.columns) ? block.properties.columns : [];
        html += `<div class="kanban">\n<h3>${escapeHtml(title)}</h3>\n`;
        if (columns.length > 0) {
          html += `<div class="kanban-columns">\n`;
          for (const col of columns) {
            html += `<div class="kanban-column">\n<h4>${escapeHtml(String(col.title || ''))}</h4>\n<ul>\n`;
            for (const card of Array.isArray(col.cards) ? col.cards : []) {
              const desc = card.description ? ` — ${escapeHtml(String(card.description))}` : '';
              html += `<li><strong>${escapeHtml(String(card.title || ''))}</strong>${desc}</li>\n`;
            }
            html += `</ul>\n</div>\n`;
          }
          html += `</div>\n`;
        }
        html += `</div>\n`;
        break;
      }
      case 'bookmark': {
        const rawUrl = String(block.properties?.bookmarkUrl || block.content || '');
        const safeUrl = sanitizeLinkUrl(rawUrl);
        const title = String(block.properties?.bookmarkTitle || safeUrl || 'Bookmark');
        const description = block.properties?.bookmarkDescription
          ? String(block.properties.bookmarkDescription)
          : '';
        const safeFavicon = block.properties?.bookmarkFavicon
          ? sanitizeImageUrl(String(block.properties.bookmarkFavicon))
          : '';
        html += `<div class="bookmark">\n`;
        if (safeFavicon) {
          html += `<img class="bookmark-favicon" src="${escapeHtml(safeFavicon)}" alt="" />\n`;
        }
        if (safeUrl) {
          html += `<a href="${escapeHtml(safeUrl)}" target="_blank" rel="noopener noreferrer">${escapeHtml(title)}</a>\n`;
        } else {
          html += `<span class="bookmark-title">${escapeHtml(title)}</span>\n`;
        }
        if (description) {
          html += `<p class="bookmark-description">${escapeHtml(description)}</p>\n`;
        }
        if (safeUrl && title !== safeUrl) {
          html += `<span class="bookmark-url">${escapeHtml(safeUrl)}</span>\n`;
        }
        html += `</div>\n`;
        break;
      }
      case 'image': {
        const rawUrl = String(block.properties?.url || block.content || '');
        const safeUrl = sanitizeImageUrl(rawUrl);
        const caption = String(block.properties?.caption || '');
        const align = block.properties?.align;
        const width = block.properties?.width;
        const height = block.properties?.height;
        const figureStyles: string[] = [];
        if (align === 'left' || align === 'center' || align === 'right') {
          figureStyles.push(`text-align: ${align}`);
        }
        const imgStyles: string[] = [];
        if (typeof width === 'number' && Number.isFinite(width) && width > 0) {
          imgStyles.push(width <= 100 ? `width: ${width}%` : `width: ${width}px`);
        }
        if (typeof height === 'number' && Number.isFinite(height) && height > 0) {
          imgStyles.push(`height: ${height}px`);
        }
        const figureStyleAttr = figureStyles.length > 0 ? ` style="${figureStyles.join('; ')}"` : '';
        const imgStyleAttr = imgStyles.length > 0 ? ` style="${imgStyles.join('; ')}"` : '';
        html += `<figure${figureStyleAttr}>`;
        if (safeUrl) {
          html += `<img src="${escapeHtml(safeUrl)}" alt="${escapeHtml(caption)}"${imgStyleAttr} />`;
        }
        if (caption) {
          html += `<figcaption>${escapeHtml(caption)}</figcaption>`;
        }
        html += `</figure>\n`;
        break;
      }
      case 'embed': {
        const refPageId = block.properties?.refPageId ? String(block.properties.refPageId) : '';
        const label = String(block.content || refPageId || 'Embedded Page');
        const dataRef = refPageId ? ` data-ref-page-id="${escapeHtml(refPageId)}"` : '';
        html += `<div class="embed"${dataRef}><strong>Embed:</strong> ${escapeHtml(label)}</div>\n`;
        break;
      }
      case 'widget': {
        const widgetId = String(block.properties?.widgetId || block.content || 'unassigned');
        const srcDoc = block.properties?.srcDoc ? String(block.properties.srcDoc) : '';
        html += `<div class="widget" data-widget-id="${escapeHtml(widgetId)}">\n`;
        html += `<p><strong>Widget:</strong> ${escapeHtml(widgetId)}</p>\n`;
        if (srcDoc) {
          html += `<pre><code>${escapeHtml(srcDoc)}</code></pre>\n`;
        }
        html += `</div>\n`;
        break;
      }
      default:
        html += `<p>${escapeHtml(block.content)}</p>\n`;
    }
  }

  closeListIfOpen(null);

  if (data.graphNodes && data.graphNodes.length > 0) {
    html += `<h2>Graph Nodes</h2>\n<ul>\n`;
    for (const node of data.graphNodes) {
      html += `<li>${escapeHtml(node.label)} (${escapeHtml(node.type)})</li>\n`;
    }
    html += `</ul>\n`;
  }

  if (data.graphEdges && data.graphEdges.length > 0) {
    html += `<h2>Graph Edges</h2>\n<ul>\n`;
    for (const edge of data.graphEdges) {
      html += `<li>${escapeHtml(edge.source)} -&gt; ${escapeHtml(edge.target)} (${escapeHtml(edge.type)})</li>\n`;
    }
    html += `</ul>\n`;
  }

  if (data.canvasElements && data.canvasElements.length > 0) {
    html += `<h2>Canvas Elements</h2>\n<ul>\n`;
    for (const element of data.canvasElements) {
      if (element.type === 'note' && element.text) {
        html += `<li>Note: ${escapeHtml(element.text)}</li>\n`;
      } else {
        html += `<li>${escapeHtml(element.type)} at (${element.x}, ${element.y})</li>\n`;
      }
    }
    html += `</ul>\n`;
  }

  html += '</body>\n</html>';
  return html;
}

function hasControlChar(value: string): boolean {
  for (let i = 0; i < value.length; i++) {
    const code = value.charCodeAt(i);
    if (code <= 0x1f || code === 0x7f) return true;
  }
  return false;
}

function sanitizeLinkUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed || hasControlChar(trimmed)) return '';
  if (trimmed.startsWith('//')) return '';
  try {
    const parsed = new URL(trimmed, 'https://catnoted.invalid');
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:' || parsed.protocol === 'mailto:') {
      return trimmed;
    }
    return '';
  } catch {
    return '';
  }
}

function sanitizeImageUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed || hasControlChar(trimmed)) return '';
  if (trimmed.startsWith('//')) return '';
  try {
    const parsed = new URL(trimmed, 'https://catnoted.invalid');
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:' || parsed.protocol === 'blob:') {
      return trimmed;
    }
    if (parsed.protocol === 'data:') {
      return /^data:image\/(?:png|jpe?g|gif|webp|avif|bmp|ico);/i.test(trimmed) ? trimmed : '';
    }
    return '';
  } catch {
    return '';
  }
}

function escapeHtml(unsafe: string): string {
  return unsafe
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}
