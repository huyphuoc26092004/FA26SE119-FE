import 'package:flutter/material.dart';

import '../core/i18n.dart';
import '../core/theme.dart';
import 'kit.dart';

/// Skill levels L0–L4 shared with the web (CV builder, CV fit, skill tests).
class SkillLevel {
  const SkillLevel(this.level, this.label, this.can, this.evidence);
  final int level;
  final String label, can, evidence;
  String get code => 'L$level';
}

List<SkillLevel> get skillLevels => [
      SkillLevel(0, tr('Chưa biết', 'None'), tr('Chưa học hoặc mới chỉ nghe qua.', 'Not learned yet, or only heard of it.'),
          tr('Không có dự án hay bài tập nào dùng kỹ năng này.', 'No project or exercise uses it.')),
      SkillLevel(1, tr('Cơ bản', 'Basic'), tr('Hiểu khái niệm, làm được bài tập hoặc ví dụ theo hướng dẫn.', 'Knows the concepts, can follow tutorials.'),
          tr('Khoá học, bài tập lớn, dự án môn học.', 'Courses, assignments, class projects.')),
      SkillLevel(2, tr('Trung bình', 'Intermediate'), tr('Tự làm được việc đơn giản trong dự án thật, vẫn cần người review.', 'Does simple tasks in real projects, still needs review.'),
          tr('Thực tập hoặc dự án cá nhân có sản phẩm chạy được.', 'Internship or a working personal project.')),
      SkillLevel(3, tr('Khá', 'Advanced'), tr('Làm độc lập phần việc phức tạp, tự xử lý lỗi và tối ưu.', 'Handles complex work alone, debugs and optimises.'),
          tr('Từ 1–2 năm dùng trong công việc, có kết quả đo được.', '1–2 years at work with measurable results.')),
      SkillLevel(4, tr('Thành thạo', 'Expert'), tr('Thiết kế giải pháp, đặt chuẩn cho nhóm và hướng dẫn người khác.', 'Designs solutions, sets team standards, mentors others.'),
          tr('Dẫn dắt dự án, review code, đào tạo thành viên mới.', 'Leads projects, reviews code, trains newcomers.')),
    ];

/// Test score (0–100) to a level: under 20 L0, then every 20 points one level.
SkillLevel levelFromScore(int score) => skillLevels[(score ~/ 20).clamp(0, 4)];

Future<void> showSkillRubric(BuildContext context, {int? highlight}) => showAppSheet<void>(
      context,
      title: tr('Mức kỹ năng L0 – L4', 'Skill levels L0 – L4'),
      builder: (_) => Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        for (final l in skillLevels)
          Container(
            margin: const EdgeInsets.only(bottom: 8),
            padding: const EdgeInsets.all(14),
            decoration: BoxDecoration(
              color: l.level == highlight ? AppColors.brand50 : AppColors.surface,
              borderRadius: BorderRadius.circular(14),
              border: Border.all(color: l.level == highlight ? AppColors.brand.withValues(alpha: .4) : AppColors.border),
            ),
            child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
              SizedBox(
                width: 76,
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Text(l.code, style: TextStyle(fontSize: 15, fontWeight: FontWeight.w600, color: l.level == highlight ? AppColors.brand : AppColors.ink)),
                  Text(l.label, style: const TextStyle(fontSize: 12, color: AppColors.muted)),
                ]),
              ),
              Expanded(
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  BodyText(l.can, size: 14),
                  const SizedBox(height: 4),
                  BodyText(l.evidence, size: 12, color: AppColors.muted),
                ]),
              ),
            ]),
          ),
        const SizedBox(height: 6),
        BodyText(tr('Mức kỹ năng dùng để so khớp với JD và tạo bài đánh giá. Mức này không được in lên CV.',
            'Levels are used to match the job and build tests. They are not printed on the CV.'), size: 13, color: AppColors.muted),
      ]),
    );

/// Small "i" link that opens the rubric.
class SkillRubricLink extends StatelessWidget {
  const SkillRubricLink({super.key, this.text, this.highlight});
  final String? text;
  final int? highlight;

  @override
  Widget build(BuildContext context) => TextButton.icon(
        onPressed: () => showSkillRubric(context, highlight: highlight),
        style: TextButton.styleFrom(foregroundColor: AppColors.ink, padding: EdgeInsets.zero, visualDensity: VisualDensity.compact, textStyle: const TextStyle(fontSize: 13)),
        icon: const Icon(Icons.info_outline, size: 16, color: AppColors.brand),
        label: Text(text ?? tr('Thang mức kỹ năng L0–L4', 'Skill levels L0–L4')),
      );
}
