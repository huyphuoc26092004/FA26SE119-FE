import type { CareerReportContent } from '../../services/careerReportService';

export type Field = readonly [key: string, label: string, choices?: Readonly<Record<string, string>> | 'number'];
const levels = { INTERN: 'Intern', FRESHER: 'Fresher', JUNIOR: 'Junior', MIDDLE: 'Middle', SENIOR: 'Senior', UNKNOWN: 'Chưa đủ dữ kiện' };
const priority = { HIGH: 'Cao', MEDIUM: 'Trung bình', LOW: 'Thấp' };

export type SectionKey = 'overview' | 'application' | 'cv' | 'interview' | 'conclusion';
export const sections: Record<SectionKey, { title: string; fields: Field[] }> = {
  overview: { title: 'Tổng quan năng lực', fields: [
    ['summary', 'Nhận xét tổng quan (bắt buộc khi công bố)'],
    ['level', 'Cấp độ chuyên môn', levels], ['strengths', 'Điểm mạnh'],
    ['improvements', 'Điểm cần cải thiện'], ['readiness', 'Mức độ sẵn sàng ứng tuyển'],
  ] },
  application: { title: 'Lời khuyên ứng tuyển', fields: [
    ['strategy', 'Chiến lược ứng tuyển'], ['priorityRoles', 'Vị trí ưu tiên'],
    ['companyTypes', 'Loại hình công ty'], ['keywords', 'Từ khóa tìm việc'],
    ['negotiation', 'Thương lượng mức lương'], ['risks', 'Lưu ý và rủi ro'],
  ] },
  cv: { title: 'Đề xuất cải thiện CV', fields: [
    ['additions', 'Nội dung cần bổ sung'], ['revisions', 'Nội dung cần chỉnh sửa'],
    ['skills', 'Kỹ năng nên làm nổi bật'], ['experience', 'Kinh nghiệm và dự án'], ['avoid', 'Điểm cần tránh'],
  ] },
  interview: { title: 'Chuẩn bị phỏng vấn', fields: [
    ['knowledge', 'Kiến thức chuyên môn'], ['topics', 'Chủ đề phỏng vấn'],
    ['softSkills', 'Kỹ năng mềm'], ['tips', 'Lời khuyên khi phỏng vấn'],
  ] },
  conclusion: { title: 'Kết luận của tư vấn viên', fields: [
    ['summary', 'Tổng kết'], ['direction', 'Định hướng nghề nghiệp (bắt buộc khi công bố)'],
    ['nextSteps', 'Hành động tiếp theo'], ['message', 'Lời nhắn'],
  ] },
};

export const positionFields: Field[] = [
  ['title', 'Tên vị trí'], ['level', 'Cấp độ phù hợp', levels], ['fit', 'Mức độ phù hợp'],
  ['fitPercent', 'Tỷ lệ phù hợp (%)', 'number'], ['reason', 'Lý do đề xuất'],
  ['matchedSkills', 'Kỹ năng đáp ứng'], ['missingSkills', 'Kỹ năng cần bổ sung'],
  ['priority', 'Ưu tiên ứng tuyển', { APPLY_NOW: 'Nên ứng tuyển ngay', PREPARE: 'Cần chuẩn bị thêm', FUTURE: 'Định hướng tương lai' }],
];

export const salaryFields: Field[] = [
  ['min', 'Lương tối thiểu', 'number'], ['max', 'Lương tối đa', 'number'], ['target', 'Mức đề xuất khi thương lượng', 'number'],
  ['currency', 'Đơn vị tiền tệ (mặc định VND)'],
  ['period', 'Kỳ trả lương (mặc định tháng)', { MONTH: 'Theo tháng', YEAR: 'Theo năm', HOUR: 'Theo giờ' }],
  ['type', 'Loại lương', { GROSS: 'Gross', NET: 'Net' }], ['location', 'Khu vực làm việc'], ['basis', 'Nhận xét và cơ sở đề xuất'],
];

export const skillFields: Field[] = [
  ['name', 'Tên kỹ năng'], ['current', 'Mức hiện tại'], ['target', 'Mức cần đạt'],
  ['assessment', 'Kết quả đánh giá', { BELOW_TARGET: 'Chưa đạt yêu cầu', INSUFFICIENT_DATA: 'Chưa đủ dữ kiện' }],
  ['priority', 'Ưu tiên cải thiện', priority], ['notes', 'Nhận xét'], ['method', 'Phương pháp cải thiện'],
];

export const phaseFields: Field[] = [
  ['name', 'Tên giai đoạn'], ['duration', 'Thời gian dự kiến'], ['goal', 'Mục tiêu'],
  ['skills', 'Kỹ năng cần phát triển'], ['actions', 'Công việc cần làm'],
  ['outcome', 'Kết quả kỳ vọng'], ['resources', 'Tài liệu và nguồn học'],
];

export function publishError(content: CareerReportContent): string | undefined {
  if (!String(content.overview?.summary ?? '').trim()) return 'Cần nhập nhận xét tổng quan.';
  if (!String(content.conclusion?.direction ?? '').trim()) return 'Cần nhập định hướng nghề nghiệp.';
  if (content.positions?.some(({ title }) => !String(title ?? '').trim())) return 'Mỗi vị trí đề xuất cần có tên.';
  if (content.skillGaps?.some(({ name, assessment }) => !String(name ?? '').trim() || !assessment)) {
    return 'Mỗi kỹ năng cần có tên và kết quả đánh giá.';
  }
  if (content.roadmap?.some(({ name }) => !String(name ?? '').trim())) return 'Mỗi giai đoạn cần có tên.';
}
