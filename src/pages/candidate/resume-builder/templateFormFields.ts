import { legacyPlaceholderKeys, legacyTemplateUsage, templatePlaceholderUsage } from '../../../utils/templatePlaceholderUsage';

const contactFields = ['fullName', 'dateOfBirth', 'phone', 'email', 'position', 'address', 'linkedin', 'github', 'website', 'photo'];

export function groupTemplateFields(fields: string[]) {
  return {
    personal: contactFields.filter((field) => fields.includes(field)),
    experience: fields.filter((field) => /^(experiences$|experience\d)/.test(field)),
    education: fields.filter((field) => /^(education$|education\d)/.test(field)),
    skills: fields.filter((field) => /^(skills$|skill\d+$|languages$)/.test(field)),
    summary: fields.filter((field) => field === 'professionalSummary'),
    finish: fields.filter((field) => field === 'projects' || field === 'certifications' || field.startsWith('custom:')),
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
