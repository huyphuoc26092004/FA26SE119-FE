type SourceRange = { start: number; end: number };

export const legacyPlaceholderKeys: Record<string, string[]> = {
  fullName: ['fullName'],
  contact: ['email', 'phone', 'address'],
  dob: ['dateOfBirth'],
  summary: ['professionalSummary'],
  skills: ['skills'],
  experience: ['experiences'],
  education: ['education'],
  projects: ['projects'],
  certifications: ['certifications'],
};

// Skip HTML markup, comments and CSS so that only expressions in template text count.
const sourceToken = /<!--[^]*?-->|<style\b(?:"[^"]*"|'[^']*'|[^'">])*?>[^]*?<\/style\s*>|<[/!?a-z](?:"[^"]*"|'[^']*'|[^'">])*?>|(?<!\{)\{\{([^{}]*)\}\}(?!\})/gi;

export function templatePlaceholderUsage(html: string): Map<string, SourceRange[]> {
  const usage = new Map<string, SourceRange[]>();
  const loops: (SourceRange | undefined)[] = [];
  for (const token of html.matchAll(sourceToken)) {
    const expression = token[1]?.trim();
    if (!expression) continue;

    const loop = /^#each\s+([a-z][\w]*)$/i.exec(expression);
    if (expression === '/each') {
      const open = loops.pop();
      if (open) open.end = token.index + token[0].length;
      continue;
    }

    const key = loop?.[1] ?? expression;
    const isRootField = !loops.length && /^[a-z][\w]*$/i.test(key);
    const range = isRootField ? { start: token.index, end: token.index + token[0].length } : undefined;
    if (range) {
      const ranges = usage.get(key) ?? [];
      ranges.push(range);
      usage.set(key, ranges);
    }
    if (loop) loops.push(range);
  }
  return usage;
}

export function removeTemplatePlaceholder(html: string, ranges: SourceRange[]): string {
  let result = '';
  let start = 0;
  for (const range of [...ranges].sort((a, b) => a.start - b.start)) {
    if (range.start > start) result += html.slice(start, range.start);
    start = Math.max(start, range.end);
  }
  return result + html.slice(start);
}

const voidTags = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'param', 'source', 'track', 'wbr']);

const sectionKeys = new Set(['summary', 'experience', 'education', 'skills', 'projects', 'certifications']);

export function customSectionCandidates(html: string): string[] {
  const names = [...html.matchAll(sourceToken)].flatMap(([tag]) => {
    if (!/^<[a-z][\w-]*\s/i.test(tag) || /^<style\b/i.test(tag)) return [];
    const slot = [...tag.matchAll(/\s([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g)]
      .find((attribute) => attribute[1].toLowerCase() === 'data-cv-section');
    return slot ? [slot[2] ?? slot[3] ?? slot[4]] : [];
  });
  return [...new Set(names.filter((name) => !sectionKeys.has(name)))];
}

export function convertCustomSections(html: string): string {
  return html.replace(sourceToken, (tag) => {
    if (!/^<[a-z][\w-]*\s/i.test(tag) || /^<style\b/i.test(tag)) return tag;
    return tag.replace(/\s([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g, (attr, name, dq, sq, bare) => {
      const value = dq ?? sq ?? bare;
      return name.toLowerCase() === 'data-cv-section' && !sectionKeys.has(value) ? '' : attr;
    });
  });
}

export function customSectionHtml(title: string): string {
  const escaped = title.replace(/[&<>]/g, (char) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;',
  })[char] ?? char);
  return `<section class="cv-section">\n    <h2>${escaped}</h2>\n    <p></p>\n  </section>`;
}

export function legacyTemplateUsage(html: string): Map<string, SourceRange[]> {
  const usage = new Map<string, SourceRange[]>();
  const parents: { tag: string; range: SourceRange; key?: string }[] = [];
  for (const token of html.matchAll(sourceToken)) {
    const markup = token[0];
    const tag = /^<(\/?)([a-z][\w-]*)/i.exec(markup);
    if (!tag || /^<style\b/i.test(markup)) continue;
    const name = tag[2].toLowerCase();
    if (tag[1]) {
      let index = parents.length - 1;
      while (index >= 0 && parents[index].tag !== name) index--;
      if (index !== -1) {
        const [parent] = parents.splice(index);
        parent.range.end = token.index + markup.length;
      }
      continue;
    }

    const attrs = new Map<string, string>();
    for (const attribute of markup.slice(tag[0].length, -1).matchAll(/([^\s=/>]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g)) {
      attrs.set(attribute[1].toLowerCase(), attribute[2] ?? attribute[3] ?? attribute[4]);
    }
    const classes = (attrs.get('class') ?? '').split(/\s+/);
    const dobWrapper = classes.includes('cv-dob-row');
    const key = attrs.get('data-cv-field') ?? attrs.get('data-cv-section')
      ?? (classes.some((value) => value === 'cv-photo' || value === 'cv-avatar') ? 'photo' : undefined)
      ?? (dobWrapper || (classes.includes('cv-dob') && !parents.some((parent) => parent.key === 'dob')) ? 'dob' : undefined);
    const range = { start: token.index, end: token.index + markup.length };
    if (key) {
      const ranges = usage.get(key) ?? [];
      ranges.push(range);
      usage.set(key, ranges);
    }
    if (!voidTags.has(name)) parents.push({ tag: name, range, key });
  }
  return usage;
}
