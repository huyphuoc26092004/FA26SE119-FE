import 'package:html/dom.dart' as dom;
import 'package:html/parser.dart' as html_parser;

import '../../data/models.dart';

/// A4 page at 96dpi, the size every CV template is designed for (same as the web).
const a4Width = 794.0;
const a4Height = 1123.0;

/// Fills a template's `data-cv-field` / `data-cv-section` slots with sample
/// content so the candidate sees what the layout looks like before choosing it.
/// Port of renderTemplateWithSampleData in the web app (src/utils/resumeTemplatePreview.ts).
String renderTemplateSample(ResumeTemplate template) {
  final data = template.language == 'en' ? _sampleEn : _sampleVi;
  final doc = html_parser.parse(template.html);

  void setField(String key, String value) {
    for (final el in doc.querySelectorAll('[data-cv-field="$key"]')) {
      el.text = value;
    }
  }

  void fillSection(String key, String content) {
    for (final el in doc.querySelectorAll('[data-cv-section="$key"]')) {
      // Templates made by the backend keep their <h2> inside the slot.
      final heading = el.children.where((c) => const {'h1', 'h2', 'h3', 'h4'}.contains(c.localName)).firstOrNull;
      el.innerHtml = (heading?.outerHtml ?? '') + content;
    }
  }

  setField('fullName', data.fullName);
  setField('headline', data.headline);
  setField('contact', data.contact);
  for (final el in doc.querySelectorAll('.cv-avatar')) {
    el.text = data.fullName.split(' ').where((w) => w.isNotEmpty).toList().reversed.take(2).toList().reversed.map((w) => w[0]).join();
  }
  fillSection('summary', '<p class="cv-entry-text" style="margin: 0; line-height: 1.6; font-size: 13px;">${_esc(data.summary)}</p>');
  fillSection('experience', data.experience.map(_entry).join());
  fillSection('education', data.education.map(_entry).join());
  fillSection(
    'skills',
    '<div style="display: flex; flex-wrap: wrap; gap: 5px; margin-top: 4px;">${data.skills.map((s) => '<span class="cv-skill-pill" style="display: inline-flex; align-items: center; padding: 2.5px 8px; font-size: 11px; font-weight: 500; border-radius: 4px; border: 1px solid currentColor; opacity: 0.9;">${_esc(s)}</span>').join()}</div>',
  );
  fillSection('projects', data.projects.map(_entry).join());
  fillSection('certifications', data.certifications.map(_entry).join());
  return _outer(doc);
}

/// Wraps a filled template so it fits [width] logical pixels: the page is drawn at
/// its real A4 size and scaled with CSS zoom, like the iframe scaling on the web.
String fitToWidth(String filledHtml, double width) {
  final doc = html_parser.parse(filledHtml);
  final head = doc.head ?? (doc.documentElement!..insertBefore(dom.Element.tag('head'), doc.body));
  final zoom = (width / a4Width).clamp(0.05, 4.0).toStringAsFixed(4);
  head.nodes.insert(
    0,
    html_parser.parseFragment(
      '<meta charset="utf-8">'
      '<meta name="viewport" content="width=device-width, initial-scale=1, minimum-scale=1, maximum-scale=4, user-scalable=yes">'
      '<style>*, *::before, *::after { box-sizing: border-box; } html, body { margin: 0; padding: 0; } '
      'html { background: #ffffff; zoom: $zoom; } body { width: ${a4Width.toInt()}px; min-height: ${a4Height.toInt()}px; overflow-x: hidden; '
      '-webkit-font-smoothing: antialiased; text-rendering: optimizeLegibility; -webkit-text-size-adjust: 100%; }</style>',
    ),
  );
  return _outer(doc);
}

String _outer(dom.Document doc) => '<!DOCTYPE html>${doc.documentElement?.outerHtml ?? ''}';

String _esc(String v) => v.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');

String _entry(_Entry e) => '''
<div class="cv-entry" style="margin-bottom: 12px; break-inside: avoid;">
  <div style="display: flex; justify-content: space-between; align-items: baseline; gap: 8px;">
    <span class="cv-entry-title" style="font-size: 13.5px; font-weight: 700; color: inherit;">${_esc(e.title)}</span>
    ${e.period.isEmpty ? '' : '<span class="cv-entry-period" style="font-size: 11.5px; font-weight: 600; opacity: 0.8; white-space: nowrap;">${_esc(e.period)}</span>'}
  </div>
  ${e.subtitle.isEmpty ? '' : '<div class="cv-entry-subtitle" style="font-size: 12.5px; font-weight: 600; opacity: 0.85; margin: 1px 0 3px 0;">${_esc(e.subtitle)}</div>'}
  ${e.text.isEmpty ? '' : '<p class="cv-entry-text" style="margin: 0 0 4px 0; font-size: 12.5px; line-height: 1.55; opacity: 0.9;">${_esc(e.text)}</p>'}
  ${e.bullets.isEmpty ? '' : '<ul class="cv-entry-items" style="margin: 0; padding-left: 18px; font-size: 12.5px; line-height: 1.5; opacity: 0.9;">${e.bullets.map((b) => '<li style="margin-bottom: 2.5px;">${_esc(b)}</li>').join()}</ul>'}
</div>''';

class _Entry {
  const _Entry(this.title, this.subtitle, this.period, this.text, [this.bullets = const []]);
  final String title, subtitle, period, text;
  final List<String> bullets;
}

class _Sample {
  const _Sample({
    required this.fullName, required this.headline, required this.contact, required this.summary, required this.experience,
    required this.education, required this.skills, required this.projects, required this.certifications,
  });
  final String fullName, headline, contact, summary;
  final List<_Entry> experience, education, projects, certifications;
  final List<String> skills;
}

const _sampleVi = _Sample(
  fullName: 'NGUYỄN VĂN AN',
  headline: 'Senior Full-Stack Engineer / Tech Lead',
  contact: 'an.nguyen@example.com • (84) 912 345 678 • TP. Hồ Chí Minh • linkedin.com/in/an-nguyen',
  summary: 'Kỹ sư phần mềm với hơn 5 năm kinh nghiệm về kiến trúc Web quy mô lớn, vi dịch vụ và tối ưu trải nghiệm người dùng. '
      'Đã dẫn dắt đội 8 người phát triển nền tảng xử lý 2 triệu yêu cầu mỗi ngày, giảm 35% chi phí hạ tầng đám mây.',
  experience: [
    _Entry('Senior Technical Lead', 'Nexus Tech Global • TP. Hồ Chí Minh', '03/2023 – Hiện tại',
        'Thiết kế kiến trúc vi dịch vụ, tối ưu backend Spring Boot và giao diện React, giảm độ trễ API xuống dưới 80ms.', [
      'Tái cấu trúc hệ thống thanh toán và phân quyền, tăng năng lực chịu tải gấp 3 lần.',
      'Thiết lập CI/CD tự động và kiểm thử toàn diện, giảm 40% lỗi production.',
      'Hướng dẫn kỹ thuật cho 6 kỹ sư trẻ.',
    ]),
    _Entry('Full-Stack Developer', 'Innovate Solutions JSC • Hà Nội', '08/2020 – 02/2023',
        'Phát triển các sản phẩm SaaS cho doanh nghiệp bán lẻ và thương mại điện tử.', [
      'Xây dựng 12+ module phân tích dữ liệu bán hàng thời gian thực với React và Node.js.',
      'Tích hợp cổng thanh toán VNPay, Momo, Stripe.',
    ]),
  ],
  education: [
    _Entry('Cử nhân Khoa học Máy tính', 'Đại học Bách Khoa TP. Hồ Chí Minh', '2016 – 2020', 'Tốt nghiệp loại Giỏi (GPA 3.65/4.0).'),
  ],
  skills: ['React', 'TypeScript', 'Spring Boot', 'Java 21', 'PostgreSQL', 'Redis', 'Docker & K8s', 'AWS Cloud', 'REST & GraphQL', 'CI/CD', 'Quản trị đội nhóm'],
  projects: [
    _Entry('Hệ thống khớp nối ứng viên và việc làm (AI Career Agent)', 'Lead Architect', '2024',
        'Dùng Vector Search (pgvector) và mô hình ngôn ngữ lớn để đánh giá mức độ phù hợp giữa CV và JD, độ chính xác 92%.'),
    _Entry('Cổng quản trị thương mại đa kênh OmniHub', 'Senior Engineer', '2022', 'Đồng bộ tồn kho và đơn hàng trên 4 sàn TMĐT với độ trễ dưới 2 giây.'),
  ],
  certifications: [
    _Entry('AWS Certified Solutions Architect – Associate', 'Amazon Web Services', '2024', ''),
    _Entry('Professional Scrum Master I (PSM I)', 'Scrum.org', '2023', ''),
  ],
);

const _sampleEn = _Sample(
  fullName: 'ALEXANDER MORGAN',
  headline: 'Senior Full-Stack Engineer / Solutions Architect',
  contact: 'alex.morgan@example.com • +1 (415) 555-0199 • San Francisco, CA • github.com/alexmorgan',
  summary: 'Software engineer with 6+ years of experience building distributed systems, cloud-native applications and high-performance web APIs. '
      'Scaled consumer platforms to 5M+ active users.',
  experience: [
    _Entry('Staff Software Engineer', 'CloudVanguard Inc. • San Francisco, CA', '2023 – Present',
        'Lead the architecture of enterprise microservices and real-time pipelines processing 10TB of analytics daily.', [
      'Designed a multi-tenant ingestion engine that cut query latency by 55%.',
      'Moved services to Kubernetes with 99.99% uptime.',
      'Mentored 10+ engineers across product squads.',
    ]),
    _Entry('Full-Stack Software Engineer', 'Apex Global Tech • Austin, TX', '2020 – 2023',
        'Built customer dashboards with React, TypeScript and Go microservices.', [
      'Built a resume parsing engine with 90%+ extraction accuracy.',
      'Cut cloud cost by 28% through caching.',
    ]),
  ],
  education: [
    _Entry('B.S. in Computer Science', 'University of California, Berkeley', '2016 – 2020', "Graduated Magna Cum Laude. Dean's Honors List."),
  ],
  skills: ['React & Next.js', 'TypeScript', 'Java & Spring Boot', 'Go', 'PostgreSQL', 'Docker & Kubernetes', 'AWS / GCP', 'GraphQL & REST', 'System Architecture'],
  projects: [
    _Entry('AI Resume Intelligence & Job Fit Engine', 'Lead Developer', '2024',
        'Matched candidate skill graphs to job requirements with vector search in under a second.'),
  ],
  certifications: [
    _Entry('AWS Certified Solutions Architect – Professional', 'Amazon Web Services', '2024', ''),
  ],
);
