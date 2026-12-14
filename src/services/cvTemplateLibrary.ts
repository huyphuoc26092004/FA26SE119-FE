import type { ResumeTemplateAdmin } from '../types/resumeTemplate';
import { defaultDesign, generateTemplateHtml, sectionsFromOrder, type TemplateDesign } from '../utils/templateDesign';

/**
 * Bộ mẫu CV theo ngành (góp ý hội đồng 11/12). Mỗi mẫu là một cấu hình của trình tạo mẫu
 * dạng form, nên quản trị viên mở ra sửa được bằng form, không cần HTML/CSS.
 * `career_path` là danh sách từ khoá ngành để gợi ý mẫu theo JD.
 */
interface LibraryEntry {
  id: string;
  name: string;
  career_path: string;
  language: 'vi' | 'en';
  description: string;
  design: Partial<TemplateDesign>;
  order: string[];
}

const ENTRIES: LibraryEntry[] = [
  {
    id: '31000000-0000-0000-0000-000000000001',
    name: 'Công nghệ thông tin – Lập trình viên',
    career_path: 'CNTT, Software Engineer, Developer, Lập trình viên, Backend, Frontend, Fullstack, Mobile, DevOps, QA, Tester, Kỹ sư phần mềm',
    language: 'vi',
    description: 'Một cột, có ảnh và ngày sinh; kỹ năng và dự án đặt cao để nhà tuyển dụng IT đọc nhanh.',
    design: { layout: 'single', accent: '#256b42', font: 'sans', photo: 'square-left' },
    order: ['summary', 'skills', 'experience', 'projects', 'education', 'certifications'],
  },
  {
    id: '31000000-0000-0000-0000-000000000002',
    name: 'Dữ liệu & Phân tích nghiệp vụ',
    career_path: 'Data Analyst, Data Scientist, Data Engineer, Business Analyst, BA, BI, AI, Machine Learning, Phân tích dữ liệu',
    language: 'vi',
    description: 'Hai cột, cột trái gọn cho kỹ năng và chứng chỉ, cột phải cho kinh nghiệm và dự án phân tích.',
    design: { layout: 'sidebar', accent: '#1d4e89', font: 'sans', photo: 'square-left' },
    order: ['skillsS', 'certificationsS', 'summary', 'experience', 'projects', 'education'],
  },
  {
    id: '31000000-0000-0000-0000-000000000003',
    name: 'Thiết kế & Sáng tạo',
    career_path: 'Designer, UI/UX, Thiết kế đồ hoạ, Graphic Design, Product Designer, Creative, Thiết kế',
    language: 'vi',
    description: 'Hai cột nổi bật với ảnh tròn, hợp ngành thiết kế; dự án đặt trước kinh nghiệm.',
    design: { layout: 'sidebar', accent: '#7c2d12', font: 'modern', photo: 'round-left' },
    order: ['skillsS', 'educationS', 'summary', 'projects', 'experience', 'certifications'],
  },
  {
    id: '31000000-0000-0000-0000-000000000004',
    name: 'Kinh doanh & Marketing',
    career_path: 'Marketing, Digital Marketing, Content, Sales, Kinh doanh, Bán hàng, Account, PR, Chăm sóc khách hàng',
    language: 'vi',
    description: 'Đầu trang màu nổi bật, nhấn mạnh kết quả kinh doanh trong phần kinh nghiệm.',
    design: { layout: 'banner', accent: '#b45309', font: 'sans', photo: 'round-right' },
    order: ['summary', 'experience', 'skills', 'certifications', 'education', 'projects'],
  },
  {
    id: '31000000-0000-0000-0000-000000000005',
    name: 'Kế toán – Tài chính – Nhân sự',
    career_path: 'Kế toán, Kiểm toán, Accountant, Finance, Tài chính, Ngân hàng, Nhân sự, HR, Hành chính, Admin',
    language: 'vi',
    description: 'Kiểu cổ điển, chữ có chân, trang trọng cho khối văn phòng, tài chính, nhân sự.',
    design: { layout: 'single', accent: '#334155', font: 'serif', photo: 'square-right' },
    order: ['summary', 'experience', 'education', 'certifications', 'skills', 'projects'],
  },
  {
    id: '31000000-0000-0000-0000-000000000006',
    name: 'Thực tập sinh / Fresher',
    career_path: 'Thực tập sinh, Intern, Internship, Fresher, Sinh viên, Mới tốt nghiệp, Entry Level',
    language: 'vi',
    description: 'Đặt học vấn và dự án lên trước cho ứng viên ít kinh nghiệm.',
    design: { layout: 'single', accent: '#0f766e', font: 'sans', photo: 'square-left' },
    order: ['summary', 'education', 'projects', 'skills', 'experience', 'certifications'],
  },
  {
    id: '31000000-0000-0000-0000-000000000007',
    name: 'Software Engineer (English)',
    career_path: 'Software Engineer, Developer, Engineer, Backend, Frontend, Fullstack, Project Manager, Product Manager',
    language: 'en',
    description: 'English one-column layout with photo and date of birth, for international companies.',
    design: { layout: 'single', accent: '#256b42', font: 'modern', photo: 'square-left' },
    order: ['summary', 'experience', 'skills', 'projects', 'education', 'certifications'],
  },
];

export const libraryDesign = (entry: LibraryEntry): TemplateDesign =>
  defaultDesign(entry.language, { ...entry.design, sections: sectionsFromOrder(entry.order, entry.language) });

export const CV_TEMPLATE_LIBRARY: ResumeTemplateAdmin[] = ENTRIES.map((entry) => ({
  id: entry.id,
  name: entry.name,
  career_path: entry.career_path,
  language: entry.language,
  description: entry.description,
  is_active: true,
  is_trial_enabled: true,
  html_content: generateTemplateHtml(libraryDesign(entry), entry.language),
}));
