/**
 * Trình tạo mẫu CV dạng form: quản trị viên chọn bố cục, màu, chữ, ảnh và thứ tự các mục,
 * FE sinh ra HTML mẫu (đúng quy tắc kiểm tra của backend: chỉ thẻ/thuộc tính cho phép, CSS
 * không url, không chú thích, không `!important`). Cấu hình được ghi vào class của <body>
 * (`cvb …`) để mở lại và sửa tiếp bằng form.
 */

export type SectionKey = 'summary' | 'experience' | 'education' | 'skills' | 'projects' | 'certifications';
export type LayoutKind = 'single' | 'sidebar' | 'banner';
export type FontKind = 'sans' | 'serif' | 'modern';
export type PhotoMode = 'none' | 'square-left' | 'square-right' | 'round-left' | 'round-right';

export interface DesignSection {
  key: SectionKey;
  enabled: boolean;
  /** Chỉ dùng với bố cục có cột bên: đặt mục ở cột bên. */
  side: boolean;
  title: string;
}

export interface TemplateDesign {
  layout: LayoutKind;
  accent: string;
  font: FontKind;
  fontSize: 12 | 13 | 14;
  photo: PhotoMode;
  showDob: boolean;
  sections: DesignSection[];
}

export const SECTION_KEYS: SectionKey[] = ['summary', 'experience', 'education', 'skills', 'projects', 'certifications'];

export const SECTION_TITLES: Record<'vi' | 'en', Record<SectionKey, string>> = {
  vi: {
    summary: 'Giới thiệu bản thân',
    experience: 'Kinh nghiệm làm việc',
    education: 'Học vấn',
    skills: 'Kỹ năng',
    projects: 'Dự án',
    certifications: 'Chứng chỉ & giải thưởng',
  },
  en: {
    summary: 'Profile',
    experience: 'Experience',
    education: 'Education',
    skills: 'Skills',
    projects: 'Projects',
    certifications: 'Certifications & awards',
  },
};

const LABELS = {
  vi: { contact: 'Liên hệ', dob: 'Ngày sinh' },
  en: { contact: 'Contact', dob: 'Date of birth' },
};

export const ACCENT_SWATCHES = ['#256b42', '#1d4e89', '#0f766e', '#b45309', '#9a3412', '#7c2d12', '#334155', '#6d28d9'];

const FONTS: Record<FontKind, string> = {
  sans: '"Segoe UI",Roboto,Arial,sans-serif',
  serif: 'Georgia,"Times New Roman",serif',
  modern: '"Helvetica Neue",Helvetica,Arial,sans-serif',
};

export function defaultDesign(lang: 'vi' | 'en' = 'vi', patch: Partial<TemplateDesign> = {}): TemplateDesign {
  return {
    layout: 'single',
    accent: '#256b42',
    font: 'sans',
    fontSize: 13,
    photo: 'square-left',
    showDob: true,
    sections: SECTION_KEYS.map((key) => ({ key, enabled: true, side: key === 'skills' || key === 'certifications', title: SECTION_TITLES[lang][key] })),
    ...patch,
  };
}

/** Đặt lại thứ tự / cột bên theo danh sách khoá (khoá có hậu tố S là cột bên). */
export function sectionsFromOrder(order: string[], lang: 'vi' | 'en'): DesignSection[] {
  const picked = order.map((token) => ({ key: token.replace(/S$/, '') as SectionKey, side: token.endsWith('S') }));
  const list: DesignSection[] = picked
    .filter((p) => SECTION_KEYS.includes(p.key))
    .map((p) => ({ key: p.key, enabled: true, side: p.side, title: SECTION_TITLES[lang][p.key] }));
  for (const key of SECTION_KEYS) {
    if (!list.some((s) => s.key === key)) list.push({ key, enabled: false, side: false, title: SECTION_TITLES[lang][key] });
  }
  return list;
}

const escapeHtml = (value: string) =>
  value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const safeAccent = (value: string) => (/^#[0-9a-f]{6}$/i.test(value) ? value.toLowerCase() : '#256b42');

/** Màu chữ trên nền màu chủ đạo: trắng, trừ khi nền quá sáng. */
function onAccent(hex: string) {
  const n = parseInt(hex.slice(1), 16);
  const lum = (((n >> 16) & 255) * 299 + ((n >> 8) & 255) * 587 + (n & 255) * 114) / 1000;
  return lum > 170 ? '#0f172a' : '#ffffff';
}

function designClass(d: TemplateDesign) {
  const order = d.sections.filter((s) => s.enabled).map((s) => s.key + (d.layout === 'sidebar' && s.side ? 'S' : ''));
  return [
    'cvb',
    `cvb-l-${d.layout}`,
    `cvb-a-${safeAccent(d.accent).slice(1)}`,
    `cvb-f-${d.font}`,
    `cvb-s-${d.fontSize}`,
    `cvb-p-${d.photo}`,
    `cvb-d-${d.showDob ? 'on' : 'off'}`,
    `cvb-o-${order.join('-')}`,
  ].join(' ');
}

/** Đọc lại cấu hình từ HTML do trình tạo mẫu sinh ra; mẫu viết tay thì trả về null. */
export function parseDesign(html: string, lang: 'vi' | 'en' = 'vi'): TemplateDesign | null {
  const match = /<body[^>]*class="([^"]*\bcvb\b[^"]*)"/i.exec(html);
  if (!match) return null;
  const tokens = match[1].split(/\s+/);
  const get = (prefix: string) => tokens.find((t) => t.startsWith(prefix))?.slice(prefix.length) ?? '';
  const layout = get('cvb-l-') as LayoutKind;
  const font = get('cvb-f-') as FontKind;
  const size = Number(get('cvb-s-'));
  const photo = get('cvb-p-') as PhotoMode;
  if (!['single', 'sidebar', 'banner'].includes(layout)) return null;
  const sections = sectionsFromOrder(get('cvb-o-').split('-').filter(Boolean), lang);
  // Tiêu đề mục đã đặt lại: đọc từ <h2> đứng cạnh từng ô.
  try {
    const doc = new DOMParser().parseFromString(html, 'text/html');
    for (const s of sections) {
      const slot = doc.querySelector(`[data-cv-section="${s.key}"]`);
      const heading = slot?.previousElementSibling?.tagName === 'H2' ? slot.previousElementSibling : slot?.parentElement?.querySelector('h2');
      if (heading?.textContent?.trim()) s.title = heading.textContent.trim();
    }
  } catch {
    // Không có DOMParser (môi trường test): giữ tiêu đề mặc định.
  }
  return {
    layout,
    accent: `#${get('cvb-a-') || '256b42'}`,
    font: (['sans', 'serif', 'modern'] as FontKind[]).includes(font) ? font : 'sans',
    fontSize: size === 12 || size === 14 ? size : 13,
    photo: (['none', 'square-left', 'square-right', 'round-left', 'round-right'] as PhotoMode[]).includes(photo) ? photo : 'square-left',
    showDob: get('cvb-d-') !== 'off',
    sections,
  };
}

/** Sinh HTML mẫu CV từ cấu hình. */
export function generateTemplateHtml(design: TemplateDesign, lang: 'vi' | 'en' = 'vi'): string {
  const d = { ...design, accent: safeAccent(design.accent) };
  const label = LABELS[lang];
  const accent = d.accent;
  const ink = onAccent(accent);
  const round = d.photo.startsWith('round');
  const photoRight = d.photo.endsWith('right');
  const enabled = d.sections.filter((s) => s.enabled);
  const sideSections = d.layout === 'sidebar' ? enabled.filter((s) => s.side) : [];
  const mainSections = d.layout === 'sidebar' ? enabled.filter((s) => !s.side) : enabled;

  const photoSize = round ? 'width:108px;height:108px;border-radius:50%' : 'width:96px;height:128px;border-radius:4px';
  const photoHtml = d.photo === 'none' ? '' : '<div class="cv-photo"></div>';
  const dobHtml = d.showDob ? `<p class="cv-dob-row">${label.dob}: <span class="cv-dob"></span></p>` : '';
  const section = (s: DesignSection) =>
    `<section class="cv-section"><h2>${escapeHtml(s.title || SECTION_TITLES[lang][s.key])}</h2><div data-cv-section="${s.key}"></div></section>`;

  let css =
    `@page{size:A4;margin:0}*{box-sizing:border-box}` +
    `body{margin:0;background:#fff;color:#1f2937;font-family:${FONTS[d.font]};font-size:${d.fontSize}px;line-height:1.55}` +
    `h1{margin:0;font-size:${d.fontSize + 16}px;line-height:1.15;letter-spacing:-0.01em}` +
    `[data-cv-field=headline]{margin:4px 0 8px;font-size:${d.fontSize + 2}px;font-weight:600}` +
    `.cv-dob-row{margin:0 0 4px;font-size:${d.fontSize - 1}px}` +
    `[data-cv-field=contact]{margin:0;font-size:${d.fontSize - 1}px}` +
    `.cv-photo{${photoSize};flex-shrink:0;background:#f1f5f9;overflow:hidden}` +
    `.cv-section h2{font-size:${d.fontSize}px;text-transform:uppercase;letter-spacing:.08em;color:${accent};border-bottom:1px solid #e2e8f0;padding-bottom:4px;margin:18px 0 10px}` +
    `.cv-skill-pill{color:${accent}}`;
  if (d.font === 'serif') css += `h1{font-weight:400;letter-spacing:.03em}`;

  let body = '';
  if (d.layout === 'single') {
    css +=
      `.cv-page{padding:40px 46px}` +
      `.cv-head{display:flex;gap:22px;align-items:center;flex-direction:${photoRight ? 'row-reverse' : 'row'};border-bottom:3px solid ${accent};padding-bottom:18px;margin-bottom:6px}` +
      `.cv-id{flex:1;min-width:0}h1{color:#0f172a}[data-cv-field=headline]{color:${accent}}.cv-dob-row,[data-cv-field=contact]{color:#475569}`;
    body =
      `<div class="cv-page"><header class="cv-head">${photoHtml}<div class="cv-id"><h1 data-cv-field="fullName"></h1>` +
      `<p data-cv-field="headline"></p>${dobHtml}<p data-cv-field="contact"></p></div></header>` +
      mainSections.map(section).join('') +
      `</div>`;
  } else if (d.layout === 'banner') {
    css +=
      `.cv-band{background:${accent};color:${ink};padding:34px 46px;display:flex;gap:24px;align-items:center;flex-direction:${photoRight ? 'row-reverse' : 'row'}}` +
      `.cv-band .cv-photo{border:3px solid ${ink}}.cv-id{flex:1;min-width:0}h1{color:${ink}}[data-cv-field=headline]{color:${ink};opacity:.9}` +
      `.cv-dob-row,[data-cv-field=contact]{color:${ink};opacity:.9}.cv-page{padding:10px 46px 40px}`;
    body =
      `<header class="cv-band">${photoHtml}<div class="cv-id"><h1 data-cv-field="fullName"></h1><p data-cv-field="headline"></p>` +
      `${dobHtml}<p data-cv-field="contact"></p></div></header><div class="cv-page">` +
      mainSections.map(section).join('') +
      `</div>`;
  } else {
    css +=
      `body{display:grid;grid-template-columns:34% 66%;min-height:1123px}` +
      `.cv-side{background:${accent};color:${ink};padding:36px 24px}.cv-main{padding:36px 32px}` +
      `.cv-side .cv-photo{margin:0 auto 20px;background:rgba(255,255,255,.15)}` +
      `.cv-side h2{font-size:${d.fontSize - 1}px;text-transform:uppercase;letter-spacing:.1em;border-bottom:1px solid rgba(255,255,255,.35);padding-bottom:4px;margin:20px 0 10px;color:${ink}}` +
      `.cv-side .cv-skill-pill{color:${ink}}.cv-side [data-cv-field=contact]{display:flex;flex-direction:column;align-items:flex-start;gap:5px}` +
      `h1{color:#0f172a}[data-cv-field=headline]{color:${accent}}.cv-main .cv-section h2{border-bottom:2px solid ${accent}}`;
    body =
      `<aside class="cv-side">${photoHtml}<h2>${label.contact}</h2>${dobHtml}<p data-cv-field="contact"></p>` +
      sideSections.map((s) => `<h2>${escapeHtml(s.title || SECTION_TITLES[lang][s.key])}</h2><div data-cv-section="${s.key}"></div>`).join('') +
      `</aside><main class="cv-main"><h1 data-cv-field="fullName"></h1><p data-cv-field="headline"></p>` +
      mainSections.map(section).join('') +
      `</main>`;
  }
  return `<!DOCTYPE html><html lang="${lang}"><head><meta charset="UTF-8"><title>CV</title><style>${css}</style></head><body class="${designClass(d)}">${body}</body></html>`;
}
