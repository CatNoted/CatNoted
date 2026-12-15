export interface InlineFormatResult {
  content: string;
  selStart: number;
  selEnd: number;
}

const CSS_NAMED_COLORS = new Set<string>([
  'aliceblue',
  'antiquewhite',
  'aqua',
  'aquamarine',
  'azure',
  'beige',
  'bisque',
  'black',
  'blanchedalmond',
  'blue',
  'blueviolet',
  'brown',
  'burlywood',
  'cadetblue',
  'chartreuse',
  'chocolate',
  'coral',
  'cornflowerblue',
  'cornsilk',
  'crimson',
  'cyan',
  'darkblue',
  'darkcyan',
  'darkgoldenrod',
  'darkgray',
  'darkgreen',
  'darkgrey',
  'darkkhaki',
  'darkmagenta',
  'darkolivegreen',
  'darkorange',
  'darkorchid',
  'darkred',
  'darksalmon',
  'darkseagreen',
  'darkslateblue',
  'darkslategray',
  'darkslategrey',
  'darkturquoise',
  'darkviolet',
  'deeppink',
  'deepskyblue',
  'dimgray',
  'dimgrey',
  'dodgerblue',
  'firebrick',
  'floralwhite',
  'forestgreen',
  'fuchsia',
  'gainsboro',
  'ghostwhite',
  'gold',
  'goldenrod',
  'gray',
  'green',
  'greenyellow',
  'grey',
  'honeydew',
  'hotpink',
  'indianred',
  'indigo',
  'ivory',
  'khaki',
  'lavender',
  'lavenderblush',
  'lawngreen',
  'lemonchiffon',
  'lightblue',
  'lightcoral',
  'lightcyan',
  'lightgoldenrodyellow',
  'lightgray',
  'lightgreen',
  'lightgrey',
  'lightpink',
  'lightsalmon',
  'lightseagreen',
  'lightskyblue',
  'lightslategray',
  'lightslategrey',
  'lightsteelblue',
  'lightyellow',
  'lime',
  'limegreen',
  'linen',
  'magenta',
  'maroon',
  'mediumaquamarine',
  'mediumblue',
  'mediumorchid',
  'mediumpurple',
  'mediumseagreen',
  'mediumslateblue',
  'mediumspringgreen',
  'mediumturquoise',
  'mediumvioletred',
  'midnightblue',
  'mintcream',
  'mistyrose',
  'moccasin',
  'navajowhite',
  'navy',
  'oldlace',
  'olive',
  'olivedrab',
  'orange',
  'orangered',
  'orchid',
  'palegoldenrod',
  'palegreen',
  'paleturquoise',
  'palevioletred',
  'papayawhip',
  'peachpuff',
  'peru',
  'pink',
  'plum',
  'powderblue',
  'purple',
  'rebeccapurple',
  'red',
  'rosybrown',
  'royalblue',
  'saddlebrown',
  'salmon',
  'sandybrown',
  'seagreen',
  'seashell',
  'sienna',
  'silver',
  'skyblue',
  'slateblue',
  'slategray',
  'slategrey',
  'snow',
  'springgreen',
  'steelblue',
  'tan',
  'teal',
  'thistle',
  'tomato',
  'turquoise',
  'violet',
  'wheat',
  'white',
  'whitesmoke',
  'yellow',
  'yellowgreen',
]);

const HEX_COLOR_RE = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/;

function isValidRgbChannel(token: string): boolean {
  if (token.endsWith('%')) {
    const num = Number(token.slice(0, -1));
    return Number.isFinite(num) && num >= 0 && num <= 100;
  }
  const num = Number(token);
  return Number.isFinite(num) && num >= 0 && num <= 255;
}

function isValidPercentage(token: string): boolean {
  if (!token.endsWith('%')) return false;
  const num = Number(token.slice(0, -1));
  return Number.isFinite(num) && num >= 0 && num <= 100;
}

function isValidAlpha(token: string): boolean {
  if (token.endsWith('%')) {
    return isValidPercentage(token);
  }
  const num = Number(token);
  return Number.isFinite(num) && num >= 0 && num <= 1;
}

function isValidHue(token: string): boolean {
  const match = /^([+-]?(?:\d+(?:\.\d+)?|\.\d+))(deg|rad|grad|turn)?$/i.exec(token);
  if (!match) return false;
  return Number.isFinite(Number(match[1]));
}

export function isValidCssColor(value: string | undefined): value is string {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  if (!trimmed) return false;

  // Reject HTML/CSS meta-characters and Tailwind-like class syntax immediately
  if (/[;"'<>\\{}]/.test(trimmed)) return false;

  if (HEX_COLOR_RE.test(trimmed)) return true;

  const lower = trimmed.toLowerCase();
  if (CSS_NAMED_COLORS.has(lower)) return true;

  // rgb(...) / rgba(...)
  const rgbMatch = /^rgba?\(([^)]+)\)$/i.exec(trimmed);
  if (rgbMatch) {
    const inner = rgbMatch[1].trim();
    const commaParts = inner.includes(',') ? inner.split(',').map((s) => s.trim()) : null;
    if (commaParts) {
      if (commaParts.length !== 3 && commaParts.length !== 4) return false;
      const [r, g, b, a] = commaParts;
      if (!r || !g || !b) return false;
      const numberOrPct = /^(?:\d+(?:\.\d+)?|\.\d+)%?$/;
      if (!numberOrPct.test(r) || !numberOrPct.test(g) || !numberOrPct.test(b)) return false;
      if (!isValidRgbChannel(r) || !isValidRgbChannel(g) || !isValidRgbChannel(b)) return false;
      if (a !== undefined) {
        if (!numberOrPct.test(a) || !isValidAlpha(a)) return false;
      }
      return true;
    }

    // Space-separated CSS Color 4 syntax: rgb(R G B [/ A])
    const slashSplit = inner.split('/');
    if (slashSplit.length > 2) return false;
    const channels = slashSplit[0].trim().split(/\s+/);
    if (channels.length !== 3) return false;
    const numberOrPct = /^(?:\d+(?:\.\d+)?|\.\d+)%?$/;
    if (!channels.every((c) => numberOrPct.test(c) && isValidRgbChannel(c))) return false;
    if (slashSplit.length === 2) {
      const alpha = slashSplit[1].trim();
      if (!numberOrPct.test(alpha) || !isValidAlpha(alpha)) return false;
    }
    return true;
  }

  // hsl(...) / hsla(...)
  const hslMatch = /^hsla?\(([^)]+)\)$/i.exec(trimmed);
  if (hslMatch) {
    const inner = hslMatch[1].trim();
    const commaParts = inner.includes(',') ? inner.split(',').map((s) => s.trim()) : null;
    if (commaParts) {
      if (commaParts.length !== 3 && commaParts.length !== 4) return false;
      const [h, s, l, a] = commaParts;
      if (!h || !s || !l) return false;
      const pctRe = /^(?:\d+(?:\.\d+)?|\.\d+)%$/;
      const alphaRe = /^(?:\d+(?:\.\d+)?|\.\d+)%?$/;
      if (!isValidHue(h) || !pctRe.test(s) || !pctRe.test(l)) return false;
      if (!isValidPercentage(s) || !isValidPercentage(l)) return false;
      if (a !== undefined && (!alphaRe.test(a) || !isValidAlpha(a))) return false;
      return true;
    }

    // Space-separated CSS Color 4 syntax: hsl(H S L [/ A])
    const slashSplit = inner.split('/');
    if (slashSplit.length > 2) return false;
    const channels = slashSplit[0].trim().split(/\s+/);
    if (channels.length !== 3) return false;
    const [h, s, l] = channels;
    const pctRe = /^(?:\d+(?:\.\d+)?|\.\d+)%$/;
    if (!isValidHue(h) || !pctRe.test(s) || !pctRe.test(l)) return false;
    if (!isValidPercentage(s) || !isValidPercentage(l)) return false;
    if (slashSplit.length === 2) {
      const alpha = slashSplit[1].trim();
      const alphaRe = /^(?:\d+(?:\.\d+)?|\.\d+)%?$/;
      if (!alphaRe.test(alpha) || !isValidAlpha(alpha)) return false;
    }
    return true;
  }

  return false;
}

const SAFE_URL_SCHEMES = new Set(['http:', 'https:', 'mailto:', 'tel:']);

export function isSafeLinkUrl(value: string | undefined): value is string {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  if (!trimmed) return false;

  // Reject whitespace or ASCII control characters inside the URL
  if (/[\s\u0000-\u001F\u007F]/.test(trimmed)) return false;

  // Reject protocol-relative or backslash-escaped paths (//evil.com, /\evil.com, \evil.com)
  if (/^(?:\/\/|\/\\|\\)/.test(trimmed)) return false;

  // Check if a URI scheme is present (scheme:...)
  const schemeMatch = /^([a-zA-Z][a-zA-Z0-9+.-]*):/.exec(trimmed);
  if (schemeMatch) {
    try {
      const parsed = new URL(trimmed);
      const proto = parsed.protocol.toLowerCase();
      if (!SAFE_URL_SCHEMES.has(proto)) return false;
      if (proto === 'http:' || proto === 'https:') {
        return parsed.hostname.length > 0;
      }
      // mailto: or tel: must have non-empty target
      return parsed.pathname.trim().length > 0;
    } catch {
      return false;
    }
  }

  // Reject malformed colon before path delimiter (e.g. non-RFC scheme attempts)
  if (/^[^/?#]*:/.test(trimmed)) return false;

  // Relative URLs starting with /, ./, ../, #, or ?
  if (
    trimmed.startsWith('/') ||
    trimmed.startsWith('./') ||
    trimmed.startsWith('../') ||
    trimmed.startsWith('#') ||
    trimmed.startsWith('?')
  ) {
    try {
      const base = 'https://catnoted.local';
      const parsed = new URL(trimmed, base);
      return parsed.origin === base;
    } catch {
      return false;
    }
  }

  return false;
}

function countTrailingChar(str: string, ch: string): number {
  let count = 0;
  for (let i = str.length - 1; i >= 0 && str[i] === ch; i--) {
    count++;
  }
  return count;
}

function countLeadingChar(str: string, ch: string): number {
  let count = 0;
  for (let i = 0; i < str.length && str[i] === ch; i++) {
    count++;
  }
  return count;
}

function toggleOrWrap(
  before: string,
  selected: string,
  after: string,
  from: number,
  prefix: string,
  suffix: string
): InlineFormatResult {
  // Special handling for '*' vs '**' vs '***' so italic doesn't unwrap bold
  if (prefix === '*' && suffix === '*') {
    const trailingStars = countTrailingChar(before, '*');
    const leadingStars = countLeadingChar(after, '*');
    if (trailingStars % 2 === 1 && leadingStars % 2 === 1) {
      const newBefore = before.slice(0, -1);
      const newAfter = after.slice(1);
      return {
        content: newBefore + selected + newAfter,
        selStart: from - 1,
        selEnd: from - 1 + selected.length,
      };
    }
    if (
      selected.length >= 2 &&
      countLeadingChar(selected, '*') % 2 === 1 &&
      countTrailingChar(selected, '*') % 2 === 1 &&
      !selected.slice(1, -1).includes('*')
    ) {
      const inner = selected.slice(1, -1);
      return {
        content: before + inner + after,
        selStart: from,
        selEnd: from + inner.length,
      };
    }
  } else if (prefix === '**' && suffix === '**') {
    const trailingStars = countTrailingChar(before, '*');
    const leadingStars = countLeadingChar(after, '*');
    if (trailingStars >= 2 && leadingStars >= 2) {
      const newBefore = before.slice(0, -2);
      const newAfter = after.slice(2);
      return {
        content: newBefore + selected + newAfter,
        selStart: from - 2,
        selEnd: from - 2 + selected.length,
      };
    }
    if (
      selected.length >= 4 &&
      selected.startsWith('**') &&
      selected.endsWith('**') &&
      !selected.slice(2, -2).includes('**')
    ) {
      const inner = selected.slice(2, -2);
      return {
        content: before + inner + after,
        selStart: from,
        selEnd: from + inner.length,
      };
    }
  } else {
    if (before.endsWith(prefix) && after.startsWith(suffix)) {
      const newBefore = before.slice(0, -prefix.length);
      const newAfter = after.slice(suffix.length);
      return {
        content: newBefore + selected + newAfter,
        selStart: from - prefix.length,
        selEnd: from - prefix.length + selected.length,
      };
    }
    if (
      selected.length >= prefix.length + suffix.length &&
      selected.startsWith(prefix) &&
      selected.endsWith(suffix)
    ) {
      const inner = selected.slice(prefix.length, selected.length - suffix.length);
      if (!inner.includes(prefix) && !inner.includes(suffix)) {
        return {
          content: before + inner + after,
          selStart: from,
          selEnd: from + inner.length,
        };
      }
    }
  }

  return {
    content: before + prefix + selected + suffix + after,
    selStart: from + prefix.length,
    selEnd: from + prefix.length + selected.length,
  };
}

export function applyInlineFormat(
  content: string,
  start: number,
  end: number,
  type: string,
  value?: string
): InlineFormatResult {
  const safeStart = Math.max(0, Math.min(content.length, Number.isFinite(start) ? Math.floor(start) : 0));
  const safeEnd = Math.max(0, Math.min(content.length, Number.isFinite(end) ? Math.floor(end) : safeStart));
  const from = Math.min(safeStart, safeEnd);
  const to = Math.max(safeStart, safeEnd);

  const before = content.slice(0, from);
  const selected = content.slice(from, to);
  const after = content.slice(to);

  switch (type) {
    case 'bold':
      return toggleOrWrap(before, selected, after, from, '**', '**');
    case 'italic':
      return toggleOrWrap(before, selected, after, from, '*', '*');
    case 'underline':
      return toggleOrWrap(before, selected, after, from, '<u>', '</u>');
    case 'strikeThrough':
      return toggleOrWrap(before, selected, after, from, '~~', '~~');
    case 'code':
      return toggleOrWrap(before, selected, after, from, '`', '`');
    case 'createLink': {
      if (!isSafeLinkUrl(value)) {
        return { content, selStart: from, selEnd: to };
      }
      const url = value.trim();
      const prefix = '[';
      const suffix = `](${url})`;
      return {
        content: before + prefix + selected + suffix + after,
        selStart: from + prefix.length,
        selEnd: from + prefix.length + selected.length,
      };
    }
    case 'backColor': {
      if (!isValidCssColor(value)) {
        return { content, selStart: from, selEnd: to };
      }
      const color = value.trim();
      const prefix = `<mark style="background:${color}">`;
      const suffix = '</mark>';
      return toggleOrWrap(before, selected, after, from, prefix, suffix);
    }
    default:
      return { content, selStart: from, selEnd: to };
  }
}
