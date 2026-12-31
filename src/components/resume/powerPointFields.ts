import { decodeListColumns, encodeListColumns, type ListColumn } from './customListFields';

export const templateFields = [
  ['Thông tin cá nhân', 'Personal information', [
    ['fullName', 'Họ và tên', 'Full name', 'Ví dụ: Nguyễn Minh Anh', 'Example: Alex Nguyen'],
    ['position', 'Vị trí ứng tuyển', 'Target role', 'Ví dụ: Frontend Developer', 'Example: Frontend Developer'],
    ['email', 'Email', 'Email', 'Ví dụ: minh.anh@example.com', 'Example: alex@example.com'],
    ['github', 'GitHub', 'GitHub', 'Liên kết tới hồ sơ GitHub.', 'Link to the GitHub profile.'],
    ['linkedin', 'LinkedIn', 'LinkedIn', 'Liên kết tới hồ sơ LinkedIn.', 'Link to the LinkedIn profile.'],
    ['website', 'Website', 'Website', 'Liên kết tới website cá nhân.', 'Link to a personal website.'],
    ['phone', 'Số điện thoại', 'Phone', 'Ví dụ: 0901 234 567', 'Example: +84 901 234 567'],
    ['address', 'Địa chỉ', 'Address', 'Ví dụ: TP. Hồ Chí Minh', 'Example: Ho Chi Minh City'],
    ['dateOfBirth', 'Ngày sinh', 'Date of birth', 'Ngày sinh từ thông tin CV.', 'Date of birth from the CV.'],
    ['professionalSummary', 'Giới thiệu', 'Professional summary', 'Đoạn giới thiệu hoặc tóm tắt nghề nghiệp.', 'The career summary paragraph.'],
  ]],
  ['Danh sách từ CV', 'Lists from the CV', [
    ['skills', 'Danh sách kỹ năng', 'Skills list', 'Tất cả kỹ năng, ví dụ React, TypeScript, Git.', 'All listed skills, e.g. React, TypeScript, Git.'],
    ['experiences', 'Danh sách kinh nghiệm', 'Experience list', 'Các mục kinh nghiệm, gồm vị trí, công ty và mô tả.', 'Experience entries with role, company, and description.'],
    ['education', 'Danh sách học vấn', 'Education list', 'Các mục học vấn, gồm trường, bằng cấp và chuyên ngành.', 'Education entries with school, degree, and major.'],
    ['projects', 'Danh sách dự án', 'Project list', 'Các mục dự án, gồm tên, vai trò và mô tả.', 'Project entries with name, role, and description.'],
    ['certifications', 'Danh sách chứng chỉ', 'Certification list', 'Các chứng chỉ, gồm tên, đơn vị cấp và ngày cấp.', 'Certification entries with name, issuer, and date.'],
    ['languages', 'Danh sách ngoại ngữ', 'Language list', 'Ngoại ngữ và trình độ đã điền trong CV.', 'Languages and proficiency levels from the CV.'],
  ]],
  ['Chi tiết kinh nghiệm', 'Experience details', [
    ['experienceCompany', 'Tên công ty', 'Company', 'Ví dụ: TechCorp Solutions', 'Example: TechCorp Solutions'],
    ['experienceRole', 'Chức danh', 'Job title', 'Ví dụ: Data Analyst Intern', 'Example: Data Analyst Intern'],
    ['experienceLocation', 'Địa điểm làm việc', 'Work location', 'Ví dụ: London, UK', 'Example: London, UK'],
    ['experienceStartDate', 'Bắt đầu làm việc', 'Work start date', 'Ví dụ: 06/2024', 'Example: 06/2024'],
    ['experienceEndDate', 'Kết thúc làm việc', 'Work end date', 'Ví dụ: 08/2024 hoặc Hiện tại', 'Example: 08/2024 or Present'],
    ['experienceDescription', 'Mô tả công việc', 'Job description', 'Công việc và trách nhiệm trong mục kinh nghiệm này.', 'Duties and responsibilities for this experience.'],
    ['experienceHighlights', 'Thành tích công việc', 'Work highlights', 'Các điểm nổi bật của mục kinh nghiệm này.', 'Highlights for this experience.'],
  ]],
  ['Chi tiết học vấn', 'Education details', [
    ['educationSchool', 'Tên trường', 'School', 'Ví dụ: University of Oxford', 'Example: University of Oxford'],
    ['educationDegree', 'Bằng cấp', 'Degree', 'Ví dụ: Bachelor of Science', 'Example: Bachelor of Science'],
    ['educationMajor', 'Chuyên ngành', 'Major', 'Ví dụ: Computer Science', 'Example: Computer Science'],
    ['educationStartDate', 'Bắt đầu học', 'Study start date', 'Ví dụ: 09/2021', 'Example: 09/2021'],
    ['educationEndDate', 'Kết thúc học', 'Study end date', 'Ví dụ: 06/2025', 'Example: 06/2025'],
    ['educationGpa', 'Điểm GPA', 'GPA', 'Ví dụ: 3.7/4.0', 'Example: 3.7/4.0'],
    ['educationDescription', 'Mô tả học vấn', 'Education description', 'Thông tin bổ sung về chương trình học hoặc hoạt động học tập.', 'Additional details about the program or academic activities.'],
    ['educationHighlights', 'Thành tích học tập', 'Education highlights', 'Các điểm nổi bật của mục học vấn này.', 'Highlights for this education entry.'],
  ]],
] as const;
export const fields = templateFields.flatMap<readonly [string, string, string, string, string]>(([, , entries]) => entries);
export const boundFields = (text: string) => Array.from(text.matchAll(/\{\{([^}]+)}}/g), (match) => match[1].trim());
export const indexedFieldPattern = /^(experience|education)(\d*)([A-Z].+)$/;

export const listFieldDetails = {
  skills: [['skill', 'Tên kỹ năng theo dòng', 'Skill name by line'], ['skillLevel', 'Trình độ', 'Proficiency']],
  experiences: templateFields[2][2],
  education: templateFields[3][2],
  projects: [['projectsName', 'Tên dự án', 'Project name'], ['projectsRole', 'Vai trò dự án', 'Project role'], ['projectsDescription', 'Mô tả dự án', 'Project description']],
  certifications: [['certificationsName', 'Tên chứng chỉ', 'Certificate name'], ['certificationsIssuer', 'Đơn vị cấp', 'Issuer'], ['certificationsDate', 'Ngày cấp', 'Issue date']],
  languages: [['languagesName', 'Tên ngoại ngữ', 'Language name'], ['languagesLevel', 'Trình độ ngoại ngữ', 'Language proficiency']],
} as const;

export function listFieldOptions(field: string): readonly (readonly [string, string, string, ...string[]])[] {
  return Object.hasOwn(listFieldDetails, field) ? listFieldDetails[field as keyof typeof listFieldDetails] : [];
}

export function detailListGroup(field: string) {
  return (['projects', 'certifications', 'languages'] as const).find((group) =>
    listFieldOptions(group).some(([key]) => key === field),
  );
}

export type ConfigurableList = keyof typeof listFieldDetails;

export function listColumns(field: string | undefined) {
  const match = /^(skills|experiences|education|projects|certifications|languages)(?:List([1-9]\d{0,2})|Order([1-8]{1,8})|Spec([a-f0-9TNDCXYZ]+))?$/.exec(field ?? '');
  if (!match) return;
  const group = match[1] as ConfigurableList;
  const count = listFieldOptions(group).length;
  if (match[4]) {
    const columns = decodeListColumns(match[4], count);
    return columns && { group, columns };
  }
  if (match[3]) {
    const indexes = [...match[3]].map((digit) => Number(digit) - 1);
    if (indexes.some((index) => index >= count) || new Set(indexes).size !== indexes.length) return;
    return { group, columns: indexes as ListColumn[] };
  }
  const defaults = group === 'experiences' ? 59 : group === 'education' ? 71 : group === 'skills' ? 1 : (1 << count) - 1;
  const mask = match[2] ? Number(match[2]) : defaults;
  if (mask >= 1 << count) return;
  const indexes = Array.from({ length: count }, (_, index) => index).filter((index) => mask & (1 << index));
  return { group, columns: indexes as ListColumn[] };
}

export function listColumnsField(group: ConfigurableList, columns: ListColumn[]) {
  return columns.every((column) => typeof column === 'number')
    ? `${group}Order${columns.map((index) => index + 1).join('')}`
    : `${group}Spec${encodeListColumns(columns)}`;
}

export function powerPointFieldLabel(name: string, vi: boolean) {
  name = listColumns(name)?.group ?? name;
  if (name === 'socialLinks') return vi ? 'Liên kết mạng xã hội' : 'Social links';
  if (name.startsWith('custom:')) return name.slice(7);
  const skill = /^skill(\d+)$/.exec(name);
  if (skill) return vi ? `Kỹ năng · Dòng ${skill[1]}` : `Skill · Line ${skill[1]}`;
  const bullet = /^experience(\d+)Highlight(\d+)$/.exec(name);
  if (bullet) return vi ? `Nội dung dòng ${bullet[2]} · Kinh nghiệm ${bullet[1]}` : `Line ${bullet[2]} · Experience ${bullet[1]}`;
  if (name === 'nameLine1') return vi ? 'Họ và tên · Dòng 1' : 'Full name · Line 1';
  if (name === 'nameLine2') return vi ? 'Họ và tên · Dòng 2' : 'Full name · Line 2';
  if (name === 'familyName') return vi ? 'Họ' : 'Family name';
  if (name === 'givenName') return vi ? 'Tên (gồm tên đệm)' : 'Given name (including middle names)';
  const indexed = indexedFieldPattern.exec(name);
  const key = indexed ? indexed[1] + indexed[3] : name;
  const group = detailListGroup(key);
  const label = (group ? listFieldOptions(group) : fields).find(([id]) => id === key)?.[vi ? 1 : 2] ?? name;
  if (!indexed?.[2]) return label;
  const section = indexed[1] === 'experience' ? (vi ? 'Kinh nghiệm' : 'Experience') : (vi ? 'Học vấn' : 'Education');
  return `${label} · ${section} ${indexed[2]}`;
}
