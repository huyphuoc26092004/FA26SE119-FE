import { legacyPlaceholderKeys, legacyTemplateUsage, templatePlaceholderUsage } from '../../../utils/templatePlaceholderUsage';
import { detailListGroup, listColumns } from '../../../components/resume/powerPointFields';

const contactFields = ['fullName', 'dateOfBirth', 'phone', 'email', 'position', 'address', 'linkedin', 'github', 'website', 'photo'];

export function groupTemplateFields(fields: string[]) {
  return {
    personal: contactFields.filter((field) => fields.includes(field)),
    experience: fields.filter((field) => /^experience\d/.test(field) || listColumns(field)?.group === 'experiences'),
    education: fields.filter((field) => /^education\d/.test(field) || listColumns(field)?.group === 'education'),
    skills: fields.filter((field) => /^(skills$|skill\d+$|languages$)/.test(field)
      || detailListGroup(field) === 'languages' || ['skills', 'languages'].includes(listColumns(field)?.group ?? '')),
    summary: fields.filter((field) => field === 'professionalSummary'),
    finish: fields.filter((field) => ['projects', 'certifications'].includes(listColumns(field)?.group ?? detailListGroup(field) ?? '')
      || field.startsWith('custom:')),
  };
}

// PDF and legacy document imports save their bindings as HTML instead of office document metadata.
export function importedHtmlTemplateFields(html: string): string[] | undefined {
  const fields = new Set(templatePlaceholderUsage(html).keys());
  const document = new DOMParser().parseFromString(html, 'text/html');
  if (!fields.size && !document.querySelector('.document-body, .pdf-page, .pdf-region, .pdf-line')) return undefined;
  for (const key of legacyTemplateUsage(html).keys()) {
    for (const field of legacyPlaceholderKeys[key] ?? [key === 'headline' ? 'position' : key]) {
      fields.add(field);
    }
  }
  return [...fields];
}
