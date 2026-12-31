import type { PowerPointBindingSuggestion } from '../../services/resumeWordService';
import { detailListGroup, listColumns } from './powerPointFields';

const shortFields: Record<string, string> = {
  fullName: 'N', position: 'R', email: 'E', phone: 'P', address: 'A',
  github: 'G', linkedin: 'I', socialLinks: 'socialLinks', website: 'W', dateOfBirth: 'B', professionalSummary: 'S',
  skills: 'K', experiences: 'X', education: 'U', projects: 'J', certifications: 'C', languages: 'L',
  nameLine1: 'Na', nameLine2: 'Nb', familyName: 'Nf', givenName: 'Ng',
};

const shortDetails: Record<string, string> = {
  Company: 'C', Role: 'R', Location: 'L', StartDate: 'S', EndDate: 'E',
  Description: 'D', Highlights: 'H', School: 'S', Degree: 'B', Major: 'M', Gpa: 'G',
};

const wordDetails = {
  experience: ['Company', 'Role', 'Location', 'StartDate', 'EndDate', 'Description', 'Highlights'],
  education: ['School', 'Degree', 'Major', 'StartDate', 'EndDate', 'Gpa', 'Description', 'Highlights'],
};

export function wordFieldToken(field: string): string | undefined {
  const columns = listColumns(field);
  if (detailListGroup(field) || (columns && columns.group !== field)) return `{{${field}}}`;
  if (/^custom:[\p{L}\p{M}\p{N} _-]{1,60}$/u.test(field)) return `{{${field}}}`;
  const skill = /^skill([1-9]|1\d|20)$/.exec(field);
  if (skill) return `{{k${skill[1]}}}`;
  const bullet = /^experience(10|[1-9])Highlight(10|[1-9])$/.exec(field);
  if (bullet) return `{{x${bullet[1]}H${bullet[2]}}}`;
  const indexed = /^(experience|education)(10|[1-9])([A-Z][a-zA-Z]+)$/.exec(field);
  if (indexed && wordDetails[indexed[1] as keyof typeof wordDetails].includes(indexed[3])) {
    const isWork = indexed[1] === 'experience';
    const detail = !isWork && indexed[3] === 'StartDate' ? 'T' : shortDetails[indexed[3]];
    return `{{${isWork ? 'x' : 'u'}${indexed[2]}${detail}}}`;
  }
  if (Object.hasOwn(shortFields, field)) return `{{${shortFields[field]}}}`;
}

export function wordFieldFromToken(raw: string): string | undefined {
  const key = /^\{\{\s*([^{}]+?)\s*\}\}$/u.exec(raw)?.[1];
  if (!key) return;
  const short = Object.entries(shortFields).find(([, alias]) => alias === key);
  if (short) return short[0];
  const skill = /^k([1-9]|1\d|20)$/.exec(key);
  if (skill) return `skill${skill[1]}`;
  const bullet = /^x(10|[1-9])H(10|[1-9])$/.exec(key);
  if (bullet) return `experience${bullet[1]}Highlight${bullet[2]}`;
  const indexed = /^([xu])(10|[1-9])([A-Z])$/.exec(key);
  if (indexed) {
    const section = indexed[1] === 'x' ? 'experience' : 'education';
    const name = wordDetails[section].find((detail) =>
      wordFieldToken(`${section}${indexed[2]}${detail}`) === `{{${key}}}`);
    if (name) return `${section}${indexed[2]}${name}`;
  }
  if (wordFieldToken(key)) return key;
}

export function wordFieldAtSelection(text: string, positions: number[], from: number, to: number) {
  for (const match of text.matchAll(/\{\{[^{}\t\uFFFC]+\}\}/gu)) {
    const start = positions[match.index];
    const end = positions[match.index + match[0].length - 1] + 1;
    if (from < start || to > end) continue;
    const field = wordFieldFromToken(match[0]);
    if (field) return { field, token: match[0], from: start, to: end };
  }
}

const month = '(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)';
const date = `(?:\\d{4}-\\d{2}(?:-\\d{2})?|(?:${month}\\.?\\s+|\\d{1,2}[/.]\\s*)?\\d{4}|Present|Current|Now|Hiện tại|Nay)`;
const dateRange = new RegExp(`(${date})(\\s*[–—-]\\s*)(${date})`, 'giu');
const dateValue = new RegExp(`^${date}$`, 'iu');
const label = /^(?:[\p{L}][\p{L} .]{0,35}:\s+|[•●▪]\s*)/u;
const token = /\{\{[^}]+}}/g;
const valueBoundary = /[\t\uFFFC]+|\s*\|\s*| {2,}/g;
const emailValue = /[\p{L}\p{N}._%+-]+@[\p{L}\p{N}.-]+\.[\p{L}]{2,}/gu;
const phoneValue = /(?:\+\d{1,3}[ .-]?)?(?:\(\d{2,4}\)|\d{2,4})[ .-]?\d{2,4}[ .-]?\d{3,5}(?:\s*(?:ext\.?|x)\s*\d+)?/giu;
const otherSection = /^(?:contact|education|skills|technical skills|projects|certifications|awards|languages|references|summary|liên hệ|học vấn|kỹ năng|dự án|chứng chỉ|giải thưởng|ngoại ngữ|người tham chiếu|giới thiệu)$/iu;

export function wordColumnGap(text: string) {
  const match = /(?<=\S) {4,}(?=\S)/u.exec(text);
  if (match && !/[\t\uFFFC]| {4,}/u.test(text.slice(match.index + match[0].length))) {
    return { from: match.index, to: match.index + match[0].length };
  }
}

export function wordTextSpans(positions: number[], from: number, to: number) {
  const spans: { from: number; to: number }[] = [];
  for (let i = from; i < to; i++) {
    const position = positions[i];
    const last = spans.at(-1);
    if (last?.to === position) last.to++;
    else spans.push({ from: position, to: position + 1 });
  }
  return spans;
}

export function wordContactBindings(text: string, paragraph: number): PowerPointBindingSuggestion[] {
  return [...text.matchAll(emailValue)].map(([fragment]) => ({ slide: 0, paragraph, field: 'email', fragment }));
}

export function pairedWordDate(text: string, item: PowerPointBindingSuggestion): PowerPointBindingSuggestion[] {
  const field = /^(experience\d+|education\d+)(StartDate|EndDate)$/.exec(item.field);
  if (!field) return [];
  const from = text.indexOf(item.fragment);
  if (from < 0 || from !== text.lastIndexOf(item.fragment)) return [];
  const to = from + item.fragment.length;
  const range = [...text.matchAll(dateRange)].find((match) => match.index < to && match.index + match[0].length > from);
  if (!range) return [];
  return [
    { ...item, field: `${field[1]}StartDate`, fragment: range[1] },
    { ...item, field: `${field[1]}EndDate`, fragment: range[3] },
  ];
}

export function structuredWordBindings(paragraphs: string[]): PowerPointBindingSuggestion[] {
  const rows = paragraphs.flatMap((text, paragraph) => {
    const value = text.replace(/^[\uFFFC@\s]+/u, '').trimEnd();
    return value ? [{ value, paragraph }] : [];
  });
  const suggestions: PowerPointBindingSuggestion[] = [];
  const add = (row: typeof rows[number], field: string, fragment = row.value) => {
    suggestions.push({ slide: 0, paragraph: row.paragraph, fragment, field });
  };
  const contact = rows.findIndex(({ value }) => /^(?:contact(?: information)?|liên hệ)$/iu.test(value));
  if (contact > 0) {
    const top = rows.slice(0, contact);
    const [name, second, role] = top;
    const upperName = /^[\p{Lu}\p{M}'’-]+$/u;
    if (top.length === 3 && upperName.test(name.value) && upperName.test(second.value)) {
      add(name, 'nameLine1');
      add(second, 'nameLine2');
      add(role, 'position');
    } else if (top.length === 2 && /^[\p{L}\p{M}'’-]+(?: [\p{L}\p{M}'’-]+)+$/u.test(name.value)) {
      add(name, 'fullName');
      add(second, 'position');
    }
    for (const row of rows.slice(contact + 1)) {
      if (/^(?:education|skills|experience|học vấn|kỹ năng|kinh nghiệm)$/iu.test(row.value)) break;
      if (/^\(?\+?\d[\d().\s-]{6,}\d$/u.test(row.value)) add(row, 'phone');
      if (/^[\p{L} .'-]+,\s*[\p{L} .'-]+$/u.test(row.value)) add(row, 'address');
      if (/^(?:LinkedIn$|(?:https?:\/\/)?(?:www\.)?linkedin\.com\/.+)/iu.test(row.value)) add(row, 'linkedin');
      if (/^(?:GitHub$|(?:https?:\/\/)?(?:www\.)?github\.com\/.+)/iu.test(row.value)) add(row, 'github');
    }
  }
  const education = rows.findIndex(({ value }) => /^(?:education|học vấn)$/iu.test(value));
  if (education >= 0) {
    const [major, school, dates] = rows.slice(education + 1, education + 4);
    const range = dates && [...dates.value.matchAll(dateRange)][0];
    if (range && /\b(?:university|college|institute)\b|đại học|học viện/iu.test(school.value)) {
      add(major, 'education1Major');
      add(school, 'education1School');
      add(dates, 'education1StartDate', range[1]);
      add(dates, 'education1EndDate', range[3]);
    }
  }
  const work = rows.findIndex(({ value }) => /^(?:work experience|professional experience|kinh nghiệm làm việc)$/iu.test(value));
  const skills = rows.findIndex(({ value }) => /^(?:skills|technical skills|kỹ năng)$/iu.test(value));
  if (skills >= 0) {
    for (const [index, row] of rows.slice(skills + 1, work > skills ? work : undefined).entries()) {
      if (index >= 20 || otherSection.test(row.value) || (/^[\p{Lu}\s]{4,}$/u.test(row.value) && row.value.includes(' '))) break;
      add(row, `skill${index + 1}`);
    }
  }
  if (work >= 0) {
    let entry = 0;
    let contentStart = -1;
    let bullet = 0;
    for (const [index, row] of rows.entries()) {
      if (index <= work) continue;
      const boundHeader = /^\{\{(?:x(10|[1-9])R|experience(10|[1-9])Role)}}/.exec(row.value);
      if (boundHeader) {
        entry = Number(boundHeader[1] ?? boundHeader[2]);
        contentStart = index + 2;
        bullet = 0;
        continue;
      }
      const headings = row.value.split(/[\t\uFFFC]| {2,}/u);
      const range = headings.length === 2 && [...headings[1].matchAll(dateRange)][0];
      const company = rows[index + 1];
      const details = company?.value.split(/[\t\uFFFC]| {2,}/u);
      if (!range || range[0] !== headings[1] || details?.length !== 2
        || !/^[\p{L} .'-]+,\s*[\p{L} .'-]+$/u.test(details[1]) || entry >= 10) {
        if (otherSection.test(row.value)) break;
        if (/^[\p{Lu}\s]{4,}$/u.test(row.value) && row.value.includes(' ')) contentStart = -1;
        if (contentStart >= 0 && index >= contentStart && bullet < 10) add(row, `experience${entry}Highlight${++bullet}`);
        continue;
      }
      const key = `experience${++entry}`;
      contentStart = index + 2;
      bullet = 0;
      add(row, key + 'Role', headings[0]);
      add(row, key + 'StartDate', range[1]);
      add(row, key + 'EndDate', range[3]);
      add(company, key + 'Company', details[0]);
      add(company, key + 'Location', details[1]);
    }
  }
  return suggestions;
}

export function wordBindingRange(text: string, item: PowerPointBindingSuggestion) {
  if (!wordFieldToken(item.field) || !item.fragment) return;
  const start = text.indexOf(item.fragment);
  if (start < 0 || start !== text.lastIndexOf(item.fragment)) return;
  const end = start + item.fragment.length;
  if (/^skill\d+$|^experience\d+Highlight\d+$/.test(item.field)) {
    const from = text.length - text.trimStart().length;
    const to = text.trimEnd().length;
    if (from < to && !/[\t\uFFFC{}]/u.test(text.slice(from, to))) return { from, to };
    return;
  }
  const boundaries = [...text.matchAll(valueBoundary)];
  let from = 0;
  let to = text.length;
  for (const boundary of boundaries) {
    const offset = boundary.index;
    if (offset + boundary[0].length <= start) from = offset + boundary[0].length;
    else if (offset >= end) { to = offset; break; }
    else return;
  }
  const segment = text.slice(from, to);
  const prefix = segment.match(/^\s*/)?.[0].length ?? 0;
  from += prefix;
  from += text.slice(from, to).match(label)?.[0].length ?? 0;
  to = text.slice(0, to).trimEnd().length;
  const value = text.slice(from, to);
  const ranges = [...value.matchAll(dateRange)];
  const isDate = /(?:StartDate|EndDate)$/.test(item.field);
  const contactPattern = item.field === 'email' ? emailValue : item.field === 'phone' ? phoneValue : undefined;

  if (contactPattern) {
    const contact = [...value.matchAll(contactPattern)].find((match) =>
      from + match.index < end && from + match.index + match[0].length > start);
    if (!contact) return;
    from += contact.index;
    to = from + contact[0].length;
  } else if (isDate) {
    const range = ranges.find((match) => from + match.index < end
      && from + match.index + match[0].length > start);
    if (range) {
      from += range.index;
      if (item.field.endsWith('EndDate')) from += range[1].length + range[2].length;
      to = from + (item.field.endsWith('EndDate') ? range[3].length : range[1].length);
    } else if (dateValue.test(value)) {
      // The whole cell is a single date.
    } else {
      const besideToken = /^(\{\{[^}]+\}\})\s*[–—-]\s*|\s*[–—-]\s*(\{\{[^}]+\}\})$/u.exec(value);
      if (!besideToken) return;
      if (besideToken[1] && item.field.endsWith('EndDate')) from += besideToken[0].length;
      else if (besideToken[2] && item.field.endsWith('StartDate')) to = from + besideToken.index;
      else return;
      if (!dateValue.test(text.slice(from, to))) return;
    }
  } else if (ranges.length) {
    const after = ranges.find((range) => from + range.index >= end);
    if (!after) return;
    to = text.slice(0, from + after.index).trimEnd().length;
  }

  if (from >= to || from >= end || to <= start || [...text.matchAll(token)].some((match) =>
    from < match.index + match[0].length && to > match.index)) return;
  return { from, to };
}
