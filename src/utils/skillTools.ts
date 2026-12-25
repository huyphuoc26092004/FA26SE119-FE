import { foldText } from './textSearch';

/**
 * Chuẩn hoá tên kỹ năng phía FE:
 * - gộp các cách viết khác nhau của cùng một kỹ năng (ReactJS = React.js = React),
 * - tìm kỹ năng xuất hiện trong mô tả kinh nghiệm/dự án,
 * - tính số năm kinh nghiệm từ CV và đọc số năm JD yêu cầu.
 */
const SYNONYMS: Record<string, string[]> = {
  JavaScript: ['javascript', 'java script', 'javascipt', 'javscript', 'js', 'ecmascript', 'es6'],
  TypeScript: ['typescript', 'ts'],
  React: ['react', 'reactjs', 'react.js', 'react js'],
  'React Native': ['react native', 'react-native'],
  'Next.js': ['next.js', 'nextjs', 'next js'],
  'Vue.js': ['vue', 'vuejs', 'vue.js', 'vue js'],
  Angular: ['angular', 'angularjs', 'angular.js'],
  'Node.js': ['node.js', 'nodejs', 'node js', 'node'],
  'Express.js': ['express', 'expressjs', 'express.js'],
  NestJS: ['nestjs', 'nest.js', 'nest js'],
  Java: ['java'],
  Spring: ['spring'],
  'Spring Boot': ['spring boot', 'springboot', 'java spring boot'],
  Python: ['python'],
  Django: ['django'],
  FastAPI: ['fastapi'],
  Flask: ['flask'],
  'C#': ['c#', 'csharp', 'c sharp'],
  '.NET': ['.net', 'dotnet', 'asp.net', 'asp.net core', '.net core'],
  'C++': ['c++', 'cpp'],
  Go: ['golang', 'go lang'],
  PHP: ['php'],
  Laravel: ['laravel'],
  Kotlin: ['kotlin'],
  Swift: ['swift'],
  Flutter: ['flutter'],
  Dart: ['dart'],
  HTML: ['html', 'html5'],
  CSS: ['css', 'css3'],
  'Tailwind CSS': ['tailwind', 'tailwindcss', 'tailwind css'],
  Sass: ['sass', 'scss'],
  SQL: ['sql'],
  MySQL: ['mysql'],
  PostgreSQL: ['postgresql', 'postgres', 'psql'],
  'SQL Server': ['sql server', 'mssql', 'ms sql'],
  Oracle: ['oracle db', 'oracle database', 'oracle'],
  MongoDB: ['mongodb', 'mongo'],
  Redis: ['redis'],
  Elasticsearch: ['elasticsearch', 'elastic search'],
  Kafka: ['kafka', 'apache kafka'],
  RabbitMQ: ['rabbitmq'],
  Docker: ['docker'],
  Kubernetes: ['kubernetes', 'k8s'],
  AWS: ['aws', 'amazon web services'],
  Azure: ['azure', 'microsoft azure'],
  GCP: ['gcp', 'google cloud'],
  'CI/CD': ['ci/cd', 'cicd', 'ci cd', 'github actions', 'gitlab ci', 'jenkins'],
  Git: ['git', 'github', 'gitlab'],
  Linux: ['linux', 'ubuntu'],
  'REST API': ['rest api', 'restful', 'restful api', 'rest apis', 'restful apis', 'rest'],
  GraphQL: ['graphql'],
  Microservices: ['microservices', 'microservice', 'micro service'],
  'Unit Testing': ['unit test', 'unit testing', 'jest', 'junit', 'pytest'],
  Selenium: ['selenium'],
  'Machine Learning': ['machine learning', 'ml'],
  'Deep Learning': ['deep learning', 'dl'],
  TensorFlow: ['tensorflow'],
  PyTorch: ['pytorch'],
  'Data Analysis': ['data analysis', 'phan tich du lieu', 'data analytics'],
  Pandas: ['pandas'],
  'Power BI': ['power bi', 'powerbi'],
  Tableau: ['tableau'],
  Microsoft: [
    'microsoft office', 'microsoft office 365', 'microsoft 365', 'ms office', 'office 365',
    'word', 'microsoft word', 'ms word', 'excel', 'excell', 'microsoft excel', 'ms excel',
    'powerpoint', 'power point', 'microsoft powerpoint', 'ms powerpoint', 'microsoft documentation', 'microsoft docs',
  ],
  Figma: ['figma'],
  Photoshop: ['photoshop'],
  'UI/UX': ['ui/ux', 'ux/ui', 'ui ux', 'ux design', 'ui design'],
  'Agile/Scrum': ['agile', 'scrum', 'kanban'],
  Jira: ['jira'],
  SEO: ['seo'],
  'Digital Marketing': ['digital marketing', 'marketing online'],
  'Tiếng Anh': ['tieng anh', 'english', 'ielts', 'toeic'],
  'Tiếng Nhật': ['tieng nhat', 'japanese', 'jlpt'],
  'Giao tiếp': ['giao tiep', 'communication', 'communication skills'],
  'Làm việc nhóm': ['lam viec nhom', 'teamwork', 'team work'],
  'Giải quyết vấn đề': ['giai quyet van de', 'problem solving', 'problem-solving'],
  'Quản lý thời gian': ['quan ly thoi gian', 'time management'],
  'Lãnh đạo': ['lanh dao', 'leadership'],
};

const LOOKUP = new Map<string, string>();
Object.entries(SYNONYMS).forEach(([canonical, aliases]) => {
  LOOKUP.set(foldText(canonical), canonical);
  aliases.forEach((alias) => LOOKUP.set(foldText(alias), canonical));
});

/** Các bí danh dễ trùng từ thường: chỉ nhận khi đứng riêng và người dùng gõ đúng chữ đó. */
const AMBIGUOUS = new Set(['go', 'node', 'spring', 'rest', 'ml', 'dl', 'ts', 'js', 'oracle', 'swift', 'dart', 'express', 'flask', 'microsoft', 'word']);

/** Tên chuẩn của kỹ năng (không biết thì giữ nguyên, chỉ bỏ khoảng trắng thừa). */
export function canonicalSkill(name: string): string {
  const key = foldText(name).replace(/\s+/g, ' ');
  return LOOKUP.get(key) ?? name.trim();
}

export const sameSkill = (a: string, b: string) => foldText(canonicalSkill(a)) === foldText(canonicalSkill(b));

const consolidatedSkills = new Set(['Microsoft', 'JavaScript', 'Spring Boot', 'REST API']);

export function consolidatedSkillName(name: string): string {
  const canonical = canonicalSkill(name);
  return consolidatedSkills.has(canonical) ? canonical : name.trim();
}

/** Bỏ kỹ năng trùng sau khi chuẩn hoá, giữ cách viết đầu tiên người dùng nhập. */
export function dedupeSkills(skills: string[]): string[] {
  const seen = new Set<string>();
  return skills.map(consolidatedSkillName).filter((skill) => {
    const key = foldText(canonicalSkill(skill));
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

const escapeRe = (value: string) => value.replace(/[.*+?^${}()|[\]\\/#]/g, '\\$&');
const PATTERNS = [...LOOKUP.entries()]
  .filter(([alias]) => alias.length > 1 && !AMBIGUOUS.has(alias))
  .sort((a, b) => b[0].length - a[0].length)
  .map(([alias, canonical]) => ({ canonical, re: new RegExp(`(^|[^a-z0-9+#])${escapeRe(alias)}(?=$|[^a-z0-9+#])`) }));

/**
 * Kỹ năng nhắc tới trong văn bản (mô tả kinh nghiệm, dự án, JD).
 * `extra`: thêm danh sách kỹ năng đã biết (ví dụ kỹ năng của JD) để bắt cả tên ngoài từ điển.
 */
export function extractSkills(text: string, extra: string[] = []): string[] {
  const folded = ` ${foldText(text)} `;
  if (!folded.trim()) return [];
  const found: string[] = [];
  const add = (name: string) => {
    if (!found.some((f) => sameSkill(f, name))) found.push(name);
  };
  PATTERNS.forEach(({ canonical, re }) => {
    if (re.test(folded)) add(canonical);
  });
  extra.forEach((skill) => {
    const alias = foldText(skill);
    if (alias.length > 1 && new RegExp(`(^|[^a-z0-9+#])${escapeRe(alias)}(?=$|[^a-z0-9+#])`).test(folded)) add(canonicalSkill(skill));
  });
  return found;
}

// ---- Số năm kinh nghiệm ----

/** "03/2022", "2022-03", "2022", "Present" → số tháng kể từ năm 0. */
function monthIndex(value: string | undefined, fallbackNow: boolean): number | null {
  const text = foldText(value);
  if (!text) return fallbackNow ? null : null;
  if (/present|hien tai|nay|current|now/.test(text)) {
    const now = new Date();
    return now.getFullYear() * 12 + now.getMonth();
  }
  let m = text.match(/(\d{4})[-/.](\d{1,2})/);
  if (m) return +m[1] * 12 + (+m[2] - 1);
  m = text.match(/(\d{1,2})[-/.](\d{4})/);
  if (m) return +m[2] * 12 + (+m[1] - 1);
  m = text.match(/(\d{4})/);
  if (m) return +m[1] * 12;
  return null;
}

export interface ExperienceSpan {
  startDate?: string;
  endDate?: string;
  isCurrent?: boolean;
}

/** Tổng số năm kinh nghiệm, gộp các khoảng thời gian chồng nhau (làm 2 nơi cùng lúc không bị tính đôi). */
export function experienceYears(items: ExperienceSpan[] | undefined): number {
  const now = new Date();
  const nowIdx = now.getFullYear() * 12 + now.getMonth();
  const spans = (items ?? [])
    .map((item) => {
      const start = monthIndex(item.startDate, false);
      const end = item.isCurrent || !item.endDate?.trim() ? nowIdx : monthIndex(item.endDate, true);
      return start != null && end != null && end >= start ? [start, Math.min(end, nowIdx) + 1] as const : null;
    })
    .filter((span): span is readonly [number, number] => span !== null)
    .sort((a, b) => a[0] - b[0]);
  let months = 0;
  let cursor = -Infinity;
  spans.forEach(([start, end]) => {
    const from = Math.max(start, cursor);
    if (end > from) months += end - from;
    cursor = Math.max(cursor, end);
  });
  return Math.round((months / 12) * 10) / 10;
}

/**
 * Số năm JD yêu cầu: "3+ năm", "ít nhất 2 năm", "2-4 years", "minimum 5 years of experience".
 * Lấy số nhỏ nhất của khoảng (mức tối thiểu). Không thấy thì trả về null.
 */
export function requiredYearsFromText(text: string | undefined): number | null {
  const folded = foldText(text);
  if (!folded) return null;
  const re = /(\d{1,2}(?:[.,]\d)?)\s*(?:\+|-\s*\d{1,2}\s*)?\s*(?:nam|years?|yrs?)\b/g;
  const values: number[] = [];
  let m: RegExpExecArray | null;
  while ((m = re.exec(folded))) {
    const n = Number(m[1].replace(',', '.'));
    if (n > 0 && n <= 20) values.push(n);
  }
  return values.length ? Math.max(...values) : null;
}

/** Mức đáp ứng kinh nghiệm (0–100%) so với JD. */
export function experienceCoverage(have: number, need: number | null): number | null {
  if (need == null || need <= 0) return null;
  return Math.max(0, Math.min(100, Math.round((have / need) * 100)));
}
