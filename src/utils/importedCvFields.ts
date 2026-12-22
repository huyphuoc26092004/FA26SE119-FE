import type { TemplateImportBlock } from '../types/resumeTemplate';

const headings: Record<string, string> = {
  summary: 'summary', 'professional summary': 'summary', profile: 'summary',
  'career objective': 'summary', 'gioi thieu ban than': 'summary', 'tom tat chuyen mon': 'summary',
  experience: 'experience', 'work experience': 'experience', employment: 'experience',
  'professional experience': 'experience', 'kinh nghiem': 'experience', 'kinh nghiem lam viec': 'experience',
  education: 'education', 'hoc van': 'education', 'trinh do hoc van': 'education',
  skills: 'skills', 'technical skills': 'skills', 'ky nang': 'skills', 'ky nang chuyen mon': 'skills',
  projects: 'projects', 'personal projects': 'projects', 'du an': 'projects', 'du an ca nhan': 'projects',
  certifications: 'certifications', certificates: 'certifications', 'chung chi': 'certifications',
  'chung chi va giai thuong': 'certifications',
};

const normalize = (text: string) => text.trim().toLowerCase().normalize('NFD')
  .replace(/\p{M}/gu, '').replace(/đ/g, 'd').replace(/[^a-z0-9]+/g, ' ').trim();

export const importedContactFields = [
  { key: 'email', label: 'Email', pattern: /[\w.+-]+@[\w.-]+\.[a-z]{2,}/i },
  { key: 'phone', label: 'Số điện thoại', pattern: /(?:^|[\s:|(])(?:\+?\d[ .()\-]*){8,15}(?:$|[\s|])/u },
  { key: 'address', label: 'Địa chỉ', pattern: /^(?:dia chi|address|location)\b/u },
] as const;

export function detectImportedContactFields(text: string) {
  return importedContactFields.filter(({ key, pattern }) => pattern.test(key === 'address' ? normalize(text) : text));
}

const isContact = (text: string) => detectImportedContactFields(text).length > 0;

export function importedPdfPositions(html: string) {
  const document = new DOMParser().parseFromString(html, 'text/html');
  const pages = [...document.querySelectorAll('.pdf-page')];
  const positions = new Map<string, { page: number; top: number; left: number }>();
  pages.forEach((page, index) => {
    page.querySelectorAll<HTMLElement>('.pdf-line[id]').forEach((line) => {
      const top = Number.parseFloat(line.style.top);
      const left = Number.parseFloat(line.style.left);
      if (Number.isFinite(top) && Number.isFinite(left)) positions.set(line.id, { page: index, top, left });
    });
  });
  return positions;
}

export function suggestImportedCvFields(blocks: TemplateImportBlock[], positions?: ReturnType<typeof importedPdfPositions>) {
  const suggestions = new Map<string, TemplateImportBlock>();
  const assigned = new Set<string>();
  const add = (key: string, block: TemplateImportBlock) => {
    if (suggestions.has(key) || assigned.has(block.id)) return;
    suggestions.set(key, block);
    assigned.add(block.id);
  };
  const lines = blocks.filter(({ text }) => text.trim());
  const keys = lines.map(({ text }) => normalize(text));
  const firstHeading = keys.findIndex((key) => Object.hasOwn(headings, key));
  const header = lines.slice(0, Math.min(firstHeading < 0 ? lines.length : firstHeading, 14));
  const explicitName = header.find(({ text }) => /^(ho va ten|ho ten|full name|candidate name) /u.test(normalize(text)));
  const contact = header.find(({ text }) => isContact(text));
  const name = explicitName ?? (contact && header.slice(0, Math.min(header.indexOf(contact), 4)).find(({ text }) =>
    /^\p{Lu}[\p{L}'’.-]*(?:\s+\p{Lu}[\p{L}'’.-]*){1,4}$/u.test(text.trim())
      && !/\b(cv|resume|curriculum vitae|developer|engineer|manager|designer|analyst|student|specialist|consultant)\b/u.test(normalize(text))
  ));
  if (name) add('fullName', name);
  for (const block of header) {
    const components = detectImportedContactFields(block.text);
    if (components.length === 1) add(components[0].key, block);
    else if (components.length > 1) add('contact', block);
  }

  keys.forEach((key, index) => {
    if (!Object.hasOwn(headings, key)) return;
    const next = lines[index + 1];
    const headingPosition = positions?.get(lines[index].id);
    const nextPosition = next && positions?.get(next.id);
    if (headingPosition && (!nextPosition || nextPosition.page !== headingPosition.page
      || nextPosition.top <= headingPosition.top || nextPosition.top - headingPosition.top > 75
      || Math.abs(nextPosition.left - headingPosition.left) > 48)) return;
    if (next && !Object.hasOwn(headings, keys[index + 1]) && !isContact(next.text)
      && Number(next.id.split('-').at(-1)) === Number(lines[index].id.split('-').at(-1)) + 1) {
      add(headings[key], next);
    }
  });
  return [...suggestions].map(([key, block]) => ({ key, block }));
}
