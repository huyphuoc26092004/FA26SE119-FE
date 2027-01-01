import '../core/i18n.dart';
import '../core/json.dart';

/// Domain objects read from the backend. Field choice, fallbacks and rounding
/// follow the web app (`src/services/candidateMappers.ts` and the sibling
/// services) so a candidate sees the same data on both.

// ---- Account ----

class AppUser {
  AppUser({required this.id, required this.email, required this.name, required this.role, this.avatarUrl, this.githubUrl, this.preferredLanguage, this.authProvider, this.dateOfBirth, this.phone, this.contactEmail});
  final String id;
  final String email;
  final String name;
  final String? dateOfBirth, phone, contactEmail;
  final String role; // CANDIDATE, CAREER_CONSULTANT, MANAGER, ADMIN
  final String? avatarUrl;
  final String? githubUrl;
  final String? preferredLanguage; // vi | en
  final String? authProvider; // EMAIL | GOOGLE

  bool get isCandidate => role == 'CANDIDATE';

  factory AppUser.fromJson(Json j) {
    final email = str(j, ['email']) ?? '';
    return AppUser(
      id: str(j, ['id']) ?? '',
      email: email,
      dateOfBirth: str(j, ['date_of_birth']),
      phone: str(j, ['phone']),
      contactEmail: str(j, ['contact_email']) ?? email,
      name: str(j, ['full_name', 'fullName']) ?? email.split('@').first,
      role: (str(j, ['role']) ?? '').toUpperCase().replaceFirst('ROLE_', ''),
      avatarUrl: str(j, ['avatar_url', 'avatarUrl']),
      githubUrl: str(j, ['github_url', 'githubUrl']),
      preferredLanguage: str(j, ['preferred_language', 'preferredLanguage']),
      authProvider: str(j, ['auth_provider', 'authProvider']),
    );
  }
}

/// A signed-in device (refresh token still valid), GET /me/sessions.
class LoginSession {
  LoginSession.fromJson(Json j)
      : id = str(j, ['id']) ?? '',
        createdAt = date(j, ['created_at']),
        expiresAt = date(j, ['expires_at']);
  final String id;
  final DateTime? createdAt;
  final DateTime? expiresAt;
}

class SkillOption {
  SkillOption.fromJson(Json j)
      : id = str(j, ['id']) ?? '',
        name = str(j, ['name']) ?? '',
        category = str(j, ['category']);
  final String id;
  final String name;
  final String? category;
}

// ---- Career profile ----

/// GET /me/career-profile. Fields the backend has no column for live in
/// `preferences_json.frontend`, shared with the web app.
class CareerProfile {
  CareerProfile._({
    required this.raw,
    required this.name,
    required this.headline,
    required this.location,
    required this.phone,
    required this.dateOfBirth,
    required this.email,
    required this.bio,
    required this.targetPosition,
    required this.experienceLevel,
    required this.employmentType,
    required this.expectedSalary,
    required this.salaryCurrency,
    required this.careerGoal,
    required this.skills,
    required this.skillLevels,
  });

  /// The response row; saving merges into it because PUT replaces every field.
  final Json raw;
  final String name;
  final String headline;
  final String location;
  final String phone;
  final String? dateOfBirth, email;
  final String bio;
  final String targetPosition;
  final String experienceLevel;
  final String employmentType;
  final num? expectedSalary;
  final String salaryCurrency;
  final String careerGoal;
  final List<String> skills;

  /// L0–L4 per skill: the profile's own ratings, with levels confirmed by a skill test on top (same as the web).
  final Map<String, int> skillLevels;

  factory CareerProfile.fromJson(Json row, {String userName = ''}) {
    final fe = asMap(asMap(row['preferences_json'])['frontend']);
    final personal = asMap(row['personal_profile']);
    final years = number(row, ['years_experience']);
    return CareerProfile._(
      raw: row,
      name: str(personal, ['full_name']) ?? (personal.isNotEmpty ? '' : (str(fe, ['name']) ?? userName)),
      dateOfBirth: str(personal, ['date_of_birth']),
      email: str(personal, ['email']),
      headline: str(fe, ['headline']) ??
          [str(row, ['current_job_title']), str(row, ['current_company'])].whereType<String>().join(' · '),
      location: str(row, ['preferred_location']) ?? '',
      phone: str(personal.isEmpty ? fe : personal, ['phone']) ?? '',
      bio: str(fe, ['bio']) ?? str(row, ['profile_summary']) ?? '',
      targetPosition: str(row, ['target_job_title']) ?? '',
      experienceLevel: str(fe, ['experienceLevel']) ?? (years == null ? '' : '${trimNumber(years)} năm kinh nghiệm'),
      employmentType: str(row, ['employment_type']) ?? '',
      expectedSalary: number(row, ['expected_salary']),
      salaryCurrency: str(row, ['salary_currency']) ?? 'VND',
      careerGoal: str(row, ['career_goal']) ?? '',
      skills: {...strings(fe, ['skills']), ...maps(row, ['skills']).map((s) => str(s, ['name'])).whereType<String>()}.toList(),
      skillLevels: _profileLevels(row, fe),
    );
  }

  static Map<String, int> _profileLevels(Json row, Json fe) {
    int level(String? v) => switch ((v ?? '').toUpperCase()) { 'BEGINNER' => 1, 'INTERMEDIATE' => 2, 'ADVANCED' => 3, 'EXPERT' => 4, _ => 0 };
    final stored = {
      for (final s in maps(row, ['skills']))
        if (str(s, ['name']) case final name? when level(str(s, ['proficiency_level'])) > 0) name: (level(str(s, ['proficiency_level'])), s['assessed'] == true),
    };
    final own = maps(fe, ['detailedSkills']);
    return {
      if (own.isNotEmpty)
        for (final s in own)
          if (str(s, ['name']) case final name?) name: level(str(s, ['level']))
      else
        for (final e in stored.entries) e.key: e.value.$1,
      for (final e in stored.entries)
        if (e.value.$2) e.key: e.value.$1,
    };
  }

  /// Level for [skill], matched without case or accents.
  int levelOf(String skill) {
    final key = skill.trim().toLowerCase();
    return skillLevels.entries.where((e) => e.key.trim().toLowerCase() == key).firstOrNull?.value ?? 0;
  }

  /// Same 10 fields as the web.
  int get completion {
    final filled = [
      name, headline, location, targetPosition, experienceLevel,
      expectedSalary == null || expectedSalary == 0 ? '' : 'x',
      careerGoal, bio, skills.isEmpty ? '' : 'x', phone,
    ].where((v) => v.isNotEmpty).length;
    return filled * 10;
  }

  /// The empty fields among those 10, named as on the web ("Còn thiếu …").
  List<String> get missing => [
        if (name.isEmpty) tr('họ tên', 'name'),
        if (headline.isEmpty) tr('tiêu đề hồ sơ', 'headline'),
        if (location.isEmpty) tr('địa điểm', 'location'),
        if (targetPosition.isEmpty) tr('vị trí mục tiêu', 'target role'),
        if (experienceLevel.isEmpty) tr('cấp bậc', 'level'),
        if (expectedSalary == null || expectedSalary == 0) tr('mức lương', 'salary'),
        if (careerGoal.isEmpty) tr('mục tiêu', 'goal'),
        if (bio.isEmpty) tr('giới thiệu', 'about'),
        if (skills.isEmpty) tr('kỹ năng', 'skills'),
        if (phone.isEmpty) tr('số điện thoại', 'phone'),
      ];
}

/// `2` for 2.0, `2.5` for 2.5.
String trimNumber(num v) => v == v.roundToDouble() ? v.toStringAsFixed(0) : v.toString();

// ---- Jobs ----

const _seniority = [
  ('fresher', 'Fresher'), ('intern', 'Fresher'), ('junior', 'Junior'), ('middle', 'Middle'),
  ('mid', 'Middle'), ('senior', 'Senior'), ('lead', 'Lead'),
];

const _sourceSites = {
  'ITVIEC': ('ITviec', 'https://itviec.com'),
  'TOPCV': ('TopCV', 'https://www.topcv.vn'),
};

/// Safe link to the original post: adds https:// when missing, accepts only
/// http(s), and falls back to the source's home page.
String sourceLink(String? url, String? site) {
  var value = url?.trim() ?? '';
  if (value.startsWith('//')) {
    value = 'https:$value';
  } else if (value.isNotEmpty && !RegExp(r'^[a-z][a-z0-9+.-]*:', caseSensitive: false).hasMatch(value)) {
    value = 'https://${value.replaceFirst(RegExp(r'^/+'), '')}';
  }
  final parsed = Uri.tryParse(value);
  if (parsed != null && (parsed.scheme == 'http' || parsed.scheme == 'https') && parsed.host.isNotEmpty) return parsed.toString();
  return _sourceSites[site?.trim().toUpperCase()]?.$2 ?? '';
}

List<String> _lines(dynamic value) => (value?.toString() ?? '')
    .split(RegExp(r'\r?\n'))
    .map((line) => line.replaceFirst(RegExp(r'^[\s•\-*]+'), '').trim())
    .where((line) => line.isNotEmpty)
    .toList();

class Job {
  Job.fromJson(Json j, {String? id})
      : id = id ?? str(j, ['id', 'market_job_id']) ?? '',
        status = str(j, ['status', 'job_status']),
        title = str(j, ['job_title']) ?? '',
        company = str(j, ['company_name']) ?? '',
        location = str(j, ['location']) ?? '',
        salary = str(j, ['salary_text']) ?? 'Thỏa thuận',
        salaryMin = number(j, ['monthly_salary_min_vnd']),
        salaryMax = number(j, ['monthly_salary_max_vnd']),
        type = str(j, ['employment_type', 'role_category']) ?? '',
        level = _level(str(j, ['parsed_seniority'])),
        skills = maps(j, ['skills']).map((s) => str(s, ['skill_name', 'name'])).whereType<String>().toList(),
        requiredSkills = maps(j, ['skills']).where((s) => s['is_required'] == true).map((s) => str(s, ['skill_name', 'name'])).whereType<String>().toList(),
        skillTargets = _targets(asMap(j['skill_proficiency_analysis'])),
        postedAt = date(j, ['posted_at', 'collected_at']),
        deadline = date(j, ['valid_through']),
        description = str(j, ['parsed_description', 'raw_content']) ?? '',
        contentHtml = str(j, ['original_content_format'])?.toLowerCase() == 'html' ? str(j, ['original_content']) : null,
        department = str(j, ['role_category']),
        responsibilities = _lines(j['parsed_responsibilities']),
        requirements = _lines(j['parsed_requirements']),
        benefits = _lines(j['parsed_benefits']),
        sourceName = _sourceSites[str(j, ['source_site', 'original_source_site'])?.toUpperCase()]?.$1 ??
            str(j, ['source_site', 'original_source_site']) ?? 'Nguồn tuyển dụng',
        sourceUrl = sourceLink(str(j, ['source_url', 'original_source_url']), str(j, ['source_site', 'original_source_site']));

  final String id;
  final String? status;
  final String title;
  final String company;
  final String location;
  final String salary;
  final num? salaryMin;
  final num? salaryMax;
  final String type;
  final String? level;
  final List<String> skills;

  /// Skills the posting marks as required (`skills[].is_required`).
  final List<String> requiredSkills;

  /// Level L0–L4 the JD asks for, per skill, where the backend could assess it.
  final Map<String, int> skillTargets;
  final DateTime? postedAt;
  final DateTime? deadline;
  final String description;
  final String? contentHtml;
  final String? department;
  final List<String> responsibilities;
  final List<String> requirements;
  final List<String> benefits;
  final String sourceName;
  final String sourceUrl;

  static Map<String, int> _targets(Json analysis) => {
        for (final r in maps(analysis, ['results']))
          if (r['status'] == 'ASSESSED' && r['required_level'] is num && str(r, ['skill_name']) != null)
            str(r, ['skill_name'])!: (r['required_level'] as num).round().clamp(0, 4),
      };

  static String? _level(String? raw) {
    final value = raw?.toLowerCase() ?? '';
    return _seniority.where((e) => value.contains(e.$1)).firstOrNull?.$2;
  }
}

// ---- CV from a JD ----

/// A CV-from-JD session (/resumes/generation).
class CvGeneration {
  CvGeneration.fromJson(Json j)
      : id = str(j, ['id']) ?? '',
        analysis = asMap(j['analysis']),
        language = str(j, ['language']) == 'en' ? 'en' : 'vi',
        jdText = str(j, ['jd_text']) ?? '',
        resumeId = str(j, ['resume_id']),
        templateId = str(j, ['template_id']),
        jobId = str(j, ['job_id']),
        templates = maps(j, ['templates']).map(ResumeTemplate.fromJson).toList();
  final String id;
  final Json analysis;
  final String language;
  final String jdText;
  final String? resumeId, templateId, jobId;
  final List<ResumeTemplate> templates;

  String get jobTitle => str(analysis, ['job_title']) ?? '';
  Json get experience => asMap(analysis['experience_comparison']);

  /// MATCHED, INSUFFICIENT, UNVERIFIED or NOT_SPECIFIED.
  String get experienceStatus => str(experience, ['status']) ?? '';
  num? get candidateYears => number(experience, ['candidate_years']);
  num? get requiredYears => number(experience, ['required_years']);
}

// ---- Matching ----

class EvidenceRequirement {
  EvidenceRequirement.fromJson(Json j)
      : text = str(j, ['text']) ?? '',
        importance = str(j, ['importance']) ?? '',
        status = const ['MET', 'PARTIAL', 'NOT_MET', 'MISSING_EVIDENCE', 'UNVERIFIED'].contains(j['status']) ? j['status'] as String : 'UNVERIFIED',
        reason = str(j, ['reason']) ?? '',
        quotes = maps(j, ['evidence']).map((e) => str(e, ['quote'])).whereType<String>().toList();
  final String text;
  final String importance;
  final String status;
  final String reason;
  final List<String> quotes;
}

/// One row of `results[]` from POST /matching.
class JobMatch {
  JobMatch._({
    required this.id, required this.job, required this.score, required this.scoreAvailable, required this.rank,
    required this.matchedSkills, required this.missingSkills, required this.reason, required this.requirements,
    required this.experienceStatus, required this.candidateYears, required this.requiredYears,
    this.skillMatched, this.skillTotal, this.priority, this.extra, this.positionScore,
  });
  final String id;
  final Job job;

  /// Recommendation v8 (skill coverage + title similarity): skills matched of the JD's total,
  /// split into required (priority) and extra skills when the backend sends them.
  final int? skillMatched, skillTotal;
  final (int, int)? priority, extra;

  /// Title similarity 0–100, null when not computed.
  final double? positionScore;

  /// 0–100 with one decimal, cut (not rounded) so 99.97 never reads as 100.
  final double score;
  final bool? scoreAvailable;
  final int? rank;
  final List<String> matchedSkills;
  final List<String> missingSkills;
  final String reason;
  final List<EvidenceRequirement> requirements;
  final String? experienceStatus; // MATCHED, INSUFFICIENT, UNVERIFIED, NOT_SPECIFIED
  final num? candidateYears;
  final num? requiredYears;

  String get scoreText => trimNumber(score);

  factory JobMatch.fromJson(Json j) {
    final explanation = asMap(j['match_reason_json']);
    final a = asMap(explanation['assessment']);
    final hasReport = a['version'] == 'requirement-evidence-v1' && a['requirements'] is List;
    final extraction = str(a, ['extraction_status']);
    final needsReview = hasReport ? a['coverage_complete'] != true : extraction != null && extraction != 'PARSED';
    final raw = (number(j, ['final_score']) ?? 0) * 100;
    return JobMatch._(
      id: str(j, ['id']) ?? '',
      job: Job.fromJson(j, id: str(j, ['market_job_id'])),
      score: (double.parse(raw.toStringAsFixed(8)) * 10).truncate() / 10,
      scoreAvailable: a['suitability_score_available'] is bool ? a['suitability_score_available'] as bool : null,
      rank: number(j, ['rank_position'])?.round(),
      matchedSkills: strings(j, ['strengths_json']),
      missingSkills: strings(j, ['skill_gaps_json']),
      reason: (str(explanation, ['reason']) ?? '') +
          (needsReview ? ' Còn yêu cầu chưa xác minh hoặc thiếu nguồn; điểm này không xác nhận đáp ứng toàn bộ JD.' : ''),
      requirements: hasReport ? maps(a, ['requirements']).map(EvidenceRequirement.fromJson).toList() : const [],
      experienceStatus: str(a, ['experience_status']),
      candidateYears: number(a, ['candidate_years']),
      requiredYears: number(a, ['required_years']),
      skillMatched: number(a, ['skill_match_count'])?.round(),
      skillTotal: number(a, ['skill_total'])?.round(),
      priority: a['priority_skill_total'] is num ? (integer(a, ['priority_skill_match_count']), integer(a, ['priority_skill_total'])) : null,
      extra: a['non_priority_skill_total'] is num ? (integer(a, ['non_priority_skill_match_count']), integer(a, ['non_priority_skill_total'])) : null,
      positionScore: number(a, ['position_similarity']) == null ? null : number(a, ['position_similarity'])!.toDouble() * 100,
    );
  }
}

/// POST /matching in recommendation mode.
class Recommendations {
  Recommendations({required this.jobs, required this.basis, this.semanticStatus, this.activeJobs});

  factory Recommendations.fromJson(Json run, String basis) {
    final snapshot = asMap(run['profile_snapshot']);
    final info = asMap(run['recommendation'] ?? snapshot['recommendation']);
    return Recommendations(
      basis: basis,
      jobs: maps(run, ['results'])
          .where((row) => (str(row, ['job_status']) ?? 'ACTIVE') == 'ACTIVE')
          .map(JobMatch.fromJson)
          .toList(),
      semanticStatus: str(info, ['semantic_status']),
      activeJobs: number(info, ['active_jobs'])?.round(),
    );
  }

  final List<JobMatch> jobs;
  final String basis; // SELECTED_CV, ALL_CVS, CAREER_PROFILE
  final String? semanticStatus;
  final int? activeJobs;

  /// The job list has no vectors yet, so nothing can be recommended.
  bool get notIndexed => semanticStatus == 'NO_COMPATIBLE_VECTORS';

  /// What the Jobs page shows: scored jobs in rank order, at most 10.
  List<JobMatch> get scored {
    final list = jobs.where((m) => m.scoreAvailable == true).toList()
      ..sort((a, b) => (a.rank ?? 1 << 30).compareTo(b.rank ?? 1 << 30));
    return list.take(10).toList();
  }
}

// ---- ATS and salary ----

class AtsSkill {
  AtsSkill({required this.name, required this.required, required this.status});
  final String name;
  final bool required;
  final String status; // matched, partial, missing
}

/// One rubric group of the ats-v1 score (HARD_SKILLS, SECTIONS, ...).
class AtsDimension {
  const AtsDimension({required this.code, required this.label, required this.score, this.weight});
  final String code;
  final String label;
  final int score;

  /// Rubric weight; the overall score is the weighted mean of assessed groups.
  final num? weight;
}

class AtsGap {
  AtsGap({required this.title, required this.description, required this.impact});
  final String title;
  final String description;
  final int impact; // 0 critical, 1 moderate, 2 minor
}

const _atsTopics = {
  'FORMAT': 'Định dạng CV',
  'IMPACT': 'Thành tích có số liệu',
  'JOB_TITLE': 'Chức danh mục tiêu',
  'KEYWORDS': 'Từ khoá trong JD',
  'LENGTH': 'Độ dài CV',
  'SECTIONS': 'Các mục của CV',
  'SKILLS': 'Mục kỹ năng',
  'SOFT_SKILLS': 'Kỹ năng mềm',
};

/// POST /jobs/{id}/ats: one CV scored against one job description.
class AtsResult {
  AtsResult._({required this.score, required this.targetScore, required this.verdict, required this.dimensions, required this.strengths, required this.skills, required this.gaps, required this.tips});
  final int score;
  final int? targetScore;
  final String verdict;
  final List<AtsDimension> dimensions;
  final List<String> strengths;
  final List<AtsSkill> skills;
  final List<AtsGap> gaps;
  final List<String> tips;

  String get grade => gradeOf(score);

  factory AtsResult.fromJson(Json j) {
    final report = asMap(j['ats_report']);
    final strengths = strings(j, ['strengths_json']);
    final tips = strings(j, ['improvement_suggestions_json']);
    final score = integer(j, ['ats_score']);
    if (report.isEmpty) {
      final missing = strings(j, ['missing_skills_json']);
      return AtsResult._(
        score: score, targetScore: null, verdict: tips.firstOrNull ?? '', dimensions: const [], strengths: strengths, tips: tips,
        skills: [
          for (final s in strengths) AtsSkill(name: s, required: true, status: 'matched'),
          for (final s in missing) AtsSkill(name: s, required: true, status: 'missing'),
        ],
        gaps: [for (final s in missing) AtsGap(title: s, description: 'CV chưa thể hiện $s mà JD yêu cầu.', impact: 1)],
      );
    }
    final missing = maps(report, ['missing_skills']);
    final rules = maps(report, ['suggestions']);
    final ruleTexts = rules.map((r) => str(r, ['explanation'])).toSet();
    final gaps = [
      for (final s in missing)
        AtsGap(
          title: str(s, ['name']) ?? '',
          description: s['required'] == true
              ? 'JD yêu cầu bắt buộc ${s['name']} nhưng CV chưa nhắc đến.'
              : 'JD ưu tiên ứng viên biết ${s['name']}, CV chưa nhắc đến.',
          impact: s['required'] == true ? 0 : 1,
        ),
      // Skill suggestions are already covered by the missing-skill rows above.
      for (final r in rules)
        if (!const ['KEYWORDS', 'SKILLS'].contains(r['category']))
          AtsGap(
            title: _atsTopics[r['category']] ?? 'Nội dung CV',
            description: str(r, ['explanation']) ?? '',
            impact: switch (r['severity']) { 'HIGH' => 0, 'MEDIUM' => 1, _ => 2 },
          ),
    ];
    return AtsResult._(
      score: score,
      targetScore: switch (integer(report, ['target_score'])) { 0 => null, final t => t },
      verdict: strings(report, ['issues']).take(2).join(' '),
      dimensions: [
        for (final c in maps(report, ['categories']))
          if (c['status'] == 'ASSESSED')
            AtsDimension(code: str(c, ['code']) ?? '', label: str(c, ['label']) ?? '', score: integer(c, ['score']), weight: number(c, ['weight'])),
      ],
      strengths: strengths.isEmpty ? strings(report, ['strengths']) : strengths,
      skills: [
        for (final s in maps(report, ['matched_skills']))
          AtsSkill(name: str(s, ['name']) ?? '', required: s['required'] == true, status: s['evidence'] == 'SKILLS_ONLY' ? 'partial' : 'matched'),
        for (final s in missing) AtsSkill(name: str(s, ['name']) ?? '', required: s['required'] == true, status: 'missing'),
      ],
      gaps: _stableSort(gaps, (g) => g.impact),
      tips: tips.where((t) => !ruleTexts.contains(t)).toList(),
    );
  }
}

List<T> _stableSort<T>(List<T> items, int Function(T) key) {
  final indexed = items.indexed.toList()
    ..sort((a, b) => key(a.$2) != key(b.$2) ? key(a.$2).compareTo(key(b.$2)) : a.$1.compareTo(b.$1));
  return [for (final e in indexed) e.$2];
}

String gradeOf(int score) => score >= 90 ? 'A+' : score >= 80 ? 'A' : score >= 65 ? 'B' : 'C';

class SalaryEstimate {
  SalaryEstimate.fromJson(Json j)
      : targetJobTitle = str(j, ['target_job_title']) ?? '',
        min = number(j, ['estimated_min']) ?? 0,
        max = number(j, ['estimated_max']) ?? 0,
        currency = str(j, ['currency']) ?? 'VND',
        reasoning = j['reasoning'] is String ? [j['reasoning'] as String] : strings(j, ['reasoning']);
  final String targetJobTitle;
  final num min;
  final num max;
  final String currency;
  final List<String> reasoning;
}

// ---- Application letters ----

/// GET /application-drafts. An email is stored as "subject\n\nbody"; a cover
/// letter is only a body. Ids starting with `local-` are letters the person
/// wrote alone: the backend has no create API, so they stay on the device.
class ApplicationDraft {
  ApplicationDraft({required this.id, required this.isEmail, required this.subject, required this.body, required this.jobId, this.resumeId, this.updatedAt});

  factory ApplicationDraft.fromJson(Json j) {
    final isEmail = str(j, ['draft_type']) == 'APPLICATION_EMAIL';
    final content = j['content']?.toString() ?? '';
    final parts = content.split('\n\n');
    final hasSubject = isEmail && parts.length > 1 && parts.first.trim().isNotEmpty;
    return ApplicationDraft(
      id: str(j, ['id']) ?? '',
      isEmail: isEmail,
      subject: hasSubject ? parts.first.trim() : '',
      body: hasSubject ? parts.skip(1).join('\n\n') : content,
      jobId: str(j, ['market_job_id']) ?? '',
      resumeId: str(j, ['resume_id']),
      updatedAt: date(j, ['updated_at', 'created_at']),
    );
  }

  final String id;
  final bool isEmail;
  final String subject;
  final String body;
  final String jobId;
  final String? resumeId;
  final DateTime? updatedAt;

  bool get isLocal => id.startsWith('local-');
  String get content => isEmail && subject.trim().isNotEmpty ? '${subject.trim()}\n\n$body' : body;

  Json toLocalJson() => {
        'id': id, 'draft_type': isEmail ? 'APPLICATION_EMAIL' : 'COVER_LETTER', 'content': content,
        'market_job_id': jobId, 'resume_id': resumeId, 'updated_at': (updatedAt ?? DateTime.now()).toUtc().toIso8601String(),
      };
}

// ---- CV ----

final _present = RegExp(r'hiện tại|present|now|current', caseSensitive: false);

/// '01/2023', '2023-01', '2023' or a full ISO date to 'YYYY-MM-DD'; else null.
String? toIsoDate(String? value) {
  final text = (value ?? '').trim();
  var m = RegExp(r'^(\d{1,2})/(\d{4})$').firstMatch(text);
  if (m != null) return '${m[2]}-${m[1]!.padLeft(2, '0')}-01';
  m = RegExp(r'^(\d{4})-(\d{2})$').firstMatch(text);
  if (m != null) return '${m[1]}-${m[2]}-01';
  if (RegExp(r'^\d{4}$').hasMatch(text)) return '$text-01-01';
  return RegExp(r'^\d{4}-\d{2}-\d{2}$').hasMatch(text) ? text : null;
}

/// What the person typed if it was kept, else 'YYYY-MM-DD' as 'MM/YYYY'.
String _displayDate(dynamic display, dynamic iso) {
  final shown = display?.toString() ?? '';
  if (shown.isNotEmpty) return shown;
  final m = RegExp(r'^(\d{4})-(\d{2})').firstMatch(iso?.toString() ?? '');
  return m == null ? '' : '${m[2]}/${m[1]}';
}

Json _range(String start, String end, {bool current = false}) {
  final startIso = toIsoDate(start);
  final isCurrent = current || _present.hasMatch(end);
  final endIso = isCurrent ? null : toIsoDate(end);
  return {
    'start_date': startIso,
    'end_date': endIso != null && (startIso == null || endIso.compareTo(startIso) >= 0) ? endIso : null,
    'display_start_date': start.isEmpty ? null : start,
    'display_end_date': end.isEmpty ? null : end,
  };
}

/// Editable CV sections. [raw] keeps fields this app has no input for, so an
/// edit here never drops what the web or the parser stored.
class CvExperience {
  CvExperience({this.raw = const {}, this.role = '', this.company = '', this.location = '', this.start = '', this.end = '', this.current = false, this.description = '', this.highlights = const []});
  factory CvExperience.fromJson(Json e) => CvExperience(
        raw: e,
        role: str(e, ['job_title']) ?? '',
        company: str(e, ['company_name']) ?? '',
        location: str(e, ['location']) ?? '',
        start: _displayDate(e['display_start_date'], e['start_date']),
        end: e['is_current'] == true
            ? switch (_displayDate(e['display_end_date'], '')) { '' => 'Hiện tại', final shown => shown }
            : _displayDate(e['display_end_date'], e['end_date']),
        current: e['is_current'] == true,
        description: str(e, ['description']) ?? '',
        highlights: strings(e, ['highlights']),
      );
  final Json raw;
  final String role, company, location, start, end, description;
  final bool current;
  final List<String> highlights;

  String get period => [start, end].where((s) => s.isNotEmpty).join(' – ');
  Json toJson() => {
        ...raw,
        'job_title': _blank(role), 'company_name': _blank(company), 'location': _blank(location),
        ..._range(start, end, current: current),
        'is_current': current || _present.hasMatch(end),
        'description': _blank(description),
        'highlights': highlights,
      };
}

class CvEducation {
  CvEducation({this.raw = const {}, this.school = '', this.degree = '', this.major = '', this.gpa = '', this.start = '', this.end = ''});
  factory CvEducation.fromJson(Json e) => CvEducation(
        raw: e,
        school: str(e, ['school_name']) ?? '',
        degree: str(e, ['degree']) ?? '',
        major: str(e, ['major']) ?? '',
        gpa: str(e, ['gpa']) ?? '',
        start: _displayDate(e['display_start_date'], e['start_date']),
        end: _displayDate(e['display_end_date'], e['end_date']),
      );
  final Json raw;
  final String school, degree, major, gpa, start, end;

  String get period => [start, end].where((s) => s.isNotEmpty).join(' – ');
  Json toJson() => {
        ...raw, 'school_name': _blank(school), 'degree': _blank(degree), 'major': _blank(major), 'gpa': _blank(gpa),
        ..._range(start, end),
      };
}

class CvProject {
  CvProject({this.raw = const {}, this.name = '', this.role = '', this.technologies = const [], this.link = '', this.description = ''});
  factory CvProject.fromJson(Json p) => CvProject(
        raw: p,
        name: str(p, ['project_name']) ?? '',
        role: str(p, ['role']) ?? '',
        technologies: strings(p, ['technologies']),
        link: str(p, ['project_url']) ?? '',
        description: str(p, ['description']) ?? '',
      );
  final Json raw;
  final String name, role, link, description;
  final List<String> technologies;

  Json toJson() => {
        ...raw, 'project_name': _blank(name), 'role': _blank(role), 'technologies': technologies,
        'project_url': _blank(link), 'description': _blank(description),
      };
}

class CvCertification {
  CvCertification({this.raw = const {}, this.name = '', this.issuer = '', this.date = '', this.link = ''});
  factory CvCertification.fromJson(Json c) => CvCertification(
        raw: c,
        name: str(c, ['name']) ?? '',
        issuer: str(c, ['issuer']) ?? '',
        date: _displayDate(c['display_date'], c['issue_date']),
        link: str(c, ['credential_url']) ?? '',
      );
  final Json raw;
  final String name, issuer, date, link;

  Json toJson() => {
        ...raw, 'name': _blank(name), 'issuer': _blank(issuer), 'issue_date': toIsoDate(date),
        'display_date': _blank(date), 'credential_url': _blank(link),
      };
}

String? _blank(String v) => v.trim().isEmpty ? null : v.trim();

/// A CV from GET /resumes/{id}, or a row of GET /resumes (no content).
class Resume {
  Resume({
    this.id = '', this.name = '', this.status = 'DRAFT', this.isPrimary = false, this.language = 'vi', this.templateId,
    this.updatedAt, this.atsScore, this.position = '', this.fullName = '', this.email = '', this.phone = '', this.dob = '', this.location = '',
    this.summary = '', this.website = '', this.linkedin = '', this.github = '', this.skills = const [],
    this.experience = const [], this.education = const [], this.projects = const [], this.certifications = const [],
    this.softSkills = const [], this.languages = const [], this.structured = const {}, this.source,
    this.hasDocument = false, this.originalFormat,
  });

  factory Resume.fromJson(Json row) {
    final data = asMap(row['structured_data']);
    final fe = asMap(data['frontend_fields']);
    final experience = maps(data, ['experience']);
    final dataSkills = maps(data, ['skills']);
    return Resume(
      id: str(row, ['id']) ?? '',
      name: str(row, ['title']) ?? '',
      status: str(row, ['status']) ?? 'DRAFT',
      isPrimary: flag(row, ['is_primary']),
      language: str(row, ['language'])?.startsWith('en') == true ? 'en' : 'vi',
      templateId: str(row, ['template_id']),
      updatedAt: date(row, ['updated_at', 'created_at']),
      atsScore: number(row, ['ats_score'])?.round(),
      source: str(row, ['source']),
      hasDocument: row['has_word_document'] == true,
      originalFormat: str(row, ['original_document_format']),
      position: str(data, ['position']) ?? (experience.isEmpty ? null : str(experience.first, ['job_title'])) ?? '',
      fullName: str(data, ['full_name']) ?? '',
      email: str(data, ['email']) ?? '',
      phone: str(data, ['phone']) ?? '',
      dob: str(fe, ['dob']) ?? '',
      location: str(data, ['location']) ?? '',
      summary: str(data, ['summary']) ?? '',
      website: str(fe, ['website']) ?? '',
      linkedin: str(fe, ['linkedin']) ?? '',
      github: str(fe, ['github']) ?? '',
      skills: (dataSkills.isEmpty ? maps(row, ['skills']) : dataSkills).map((s) => str(s, ['name'])).whereType<String>().toList(),
      experience: experience.map(CvExperience.fromJson).toList(),
      education: maps(data, ['education']).map(CvEducation.fromJson).toList(),
      projects: maps(data, ['projects']).map(CvProject.fromJson).toList(),
      certifications: maps(data, ['certifications']).map(CvCertification.fromJson).toList(),
      softSkills: strings(fe, ['softSkills']),
      languages: maps(fe, ['languages'])
          .map((l) => [str(l, ['name']), str(l, ['level'])].whereType<String>().join(' · '))
          .where((l) => l.isNotEmpty)
          .toList(),
      structured: data,
    );
  }

  final String id;
  final String name;
  final String status; // DRAFT, PARSING, REVIEW_REQUIRED, INVALID, READY
  final bool isPrimary;
  final String language;
  final String? templateId;
  final DateTime? updatedAt;
  final int? atsScore;
  final String position, fullName, email, phone, dob, location, summary, website, linkedin, github;
  final List<String> skills;
  final List<CvExperience> experience;
  final List<CvEducation> education;
  final List<CvProject> projects;
  final List<CvCertification> certifications;
  final List<String> softSkills;
  final List<String> languages;

  /// The stored `structured_data`, merged into when saving.
  final Json structured;
  final String? source;

  /// The CV has a Word/PowerPoint document (document template or uploaded file) that can be opened and edited.
  final bool hasDocument;
  final String? originalFormat;

  /// Values typed into a document template's own fields (`frontend_fields.powerPointFields[templateId]`).
  Map<String, String> documentValues(String templateId) => {
        for (final e in asMap(asMap(asMap(structured['frontend_fields'])['powerPointFields'])[templateId]).entries)
          if (e.value is String) e.key: e.value as String,
      };

  /// Skill levels L1–L4 kept with the CV (`frontend_fields.detailedSkills`), by skill name.
  Map<String, int> get skillLevels => {
        for (final s in maps(asMap(structured['frontend_fields']), ['detailedSkills']))
          ?str(s, ['name']): _itemLevels.indexOf(str(s, ['level']) ?? '') + 1,
      };

  Resume copyWith({Json? structured, String? templateId, List<String>? skills, String? language, String? name}) => Resume(
        id: id, name: name ?? this.name, status: status, isPrimary: isPrimary, language: language ?? this.language, templateId: templateId ?? this.templateId,
        updatedAt: updatedAt, atsScore: atsScore, position: position, fullName: fullName, email: email, phone: phone, dob: dob,
        location: location, summary: summary, website: website, linkedin: linkedin, github: github, skills: skills ?? this.skills,
        experience: experience, education: education, projects: projects, certifications: certifications, softSkills: softSkills,
        languages: languages, structured: structured ?? this.structured, source: source, hasDocument: hasDocument, originalFormat: originalFormat,
      );

  bool get isReady => status == 'READY';
  bool get needsReview => status == 'REVIEW_REQUIRED' || status == 'INVALID';

  /// Body of POST/PATCH /resumes.
  Json toWriteJson() {
    final oldSkills = {for (final s in maps(structured, ['skills'])) str(s, ['name']): s};
    final fe = {...asMap(structured['frontend_fields'])};
    for (final (key, value) in [('website', website), ('linkedin', linkedin), ('github', github), ('dob', dob)]) {
      value.trim().isEmpty ? fe.remove(key) : fe[key] = value.trim();
    }
    final levels = skillLevels;
    return {
      'title': name.trim().isNotEmpty ? name.trim() : position.trim().isNotEmpty ? position.trim() : 'CV mới',
      'language': language,
      'template_id': ?templateId,
      'structured_data': withoutNulls({
        ...structured,
        'full_name': _blank(fullName), 'email': _blank(email), 'phone': _blank(phone), 'location': _blank(location),
        'summary': _blank(summary), 'position': _blank(position),
        'frontend_fields': fe,
        'experience': [for (final e in experience) e.toJson()],
        'education': [for (final e in education) e.toJson()],
        'projects': [for (final p in projects) p.toJson()],
        'certifications': [for (final c in certifications) c.toJson()],
        'skills': [
          for (final s in skills)
            {...?oldSkills[s], 'name': s, if ((levels[s] ?? 0) > 0) 'proficiency_level': _itemLevels[levels[s]! - 1].toLowerCase()},
        ],
      }),
    };
  }
}

/// Web SkillItem levels; L0 means no level.
const _itemLevels = ['Beginner', 'Intermediate', 'Advanced', 'Expert'];

/// `frontend_fields` with [skills] levels (L0–L4) stored as the web does.
Json withSkillLevels(Json structured, Map<String, int> levels) {
  final fe = {...asMap(structured['frontend_fields'])};
  fe['detailedSkills'] = [
    for (final e in levels.entries) {'name': e.key, if (e.value > 0) 'level': _itemLevels[e.value.clamp(1, 4) - 1]},
  ];
  return {...structured, 'frontend_fields': fe};
}

/// `frontend_fields.powerPointFields[templateId]` set to [values].
Json withDocumentValues(Json structured, String templateId, Map<String, String> values) {
  final fe = {...asMap(structured['frontend_fields'])};
  fe['powerPointFields'] = {...asMap(fe['powerPointFields']), templateId: values};
  return {...structured, 'frontend_fields': fe};
}

/// Drops null values, as JSON.stringify does with undefined on the web.
Json withoutNulls(Json source) => {
      for (final e in source.entries)
        if (e.value != null)
          e.key: switch (e.value) {
            final Map m => withoutNulls(Json.from(m)),
            final List l => [for (final x in l) x is Map ? withoutNulls(Json.from(x)) : x],
            final v => v,
          },
    };

class ResumeTemplate {
  ResumeTemplate.fromJson(Json j)
      : id = str(j, ['id']) ?? '',
        name = str(j, ['name']) ?? '',
        description = str(j, ['description']) ?? '',
        language = switch (str(j, ['language'])) { 'both' => 'both', final l? when l.startsWith('en') => 'en', _ => 'vi' },
        html = str(j, ['html_content']) ?? '',
        css = str(j, ['css_content']),
        canUse = j['can_use'] != false,
        requiresPaidPlan = j['requires_paid_plan'] == true,
        hasDocument = j['has_word_document'] == true,
        allowedTiers = strings(j, ['allowed_tier_codes']),
        careerMatch = number(j, ['career_match_score']),
        updatedAt = str(j, ['updated_at']) ?? '';
  final String id;
  final String name;
  final String description;

  /// vi, en or both.
  final String language;
  final String html;
  final String? css;

  /// False when the current plan does not include this template (GET /resumes/templates/access).
  final bool canUse;
  final bool requiresPaidPlan;

  /// The template was made from a Word or PowerPoint file: the document, not [html], is what the CV looks like.
  final bool hasDocument;
  final List<String> allowedTiers;

  /// How well the template's career path fits the job (higher is better; 0 = no match), on ranked lists only.
  final num? careerMatch;
  final String updatedAt;

  bool fitsLanguage(String lang) => language == 'both' || language == lang;

  /// Handlebars templates, imported PDF layouts and templates with their own CSS are drawn by the backend
  /// (same rule as needsServerTemplateRender on the web).
  bool get serverRendered => html.contains('{{') || html.contains('pdf-document') || (css?.isNotEmpty ?? false);

  /// Plan names for the lock note, e.g. "PRO, PREMIUM".
  String get tiersLabel => allowedTiers.join(', ');
}

/// GET /resumes/templates/{id}/document-fields: the fields a Word/PowerPoint template is bound to.
class DocumentFields {
  DocumentFields.fromJson(Json j)
      : format = str(j, ['format']) == 'pptx' ? 'pptx' : 'docx',
        fields = strings(j, ['fields']),
        slideCount = integer(j, ['slideCount']);
  final String format;
  final List<String> fields;
  final int slideCount;
  bool get isPowerPoint => format == 'pptx';
}

/// One PowerPoint slide drawn by the backend (POST /resumes/powerpoint/preview).
class SlideImage {
  SlideImage.fromJson(Json j)
      : image = str(j, ['image']) ?? '',
        width = number(j, ['width']) ?? 0,
        height = number(j, ['height']) ?? 0;
  final String image;
  final num width, height;
}

class CvSuggestion {
  CvSuggestion.fromJson(Json j)
      : section = str(j, ['category']) ?? '',
        priority = RegExp('high|critical').hasMatch((str(j, ['severity']) ?? '').toLowerCase())
            ? 0
            : (str(j, ['severity']) ?? '').toLowerCase().contains('low') ? 2 : 1,
        explanation = str(j, ['explanation']) ?? '',
        original = str(j, ['original_content']),
        suggested = str(j, ['suggested_content']);
  final String section;
  final int priority; // 0 high, 1 medium, 2 low
  final String explanation;
  final String? original;
  final String? suggested;
}

/// GET /resumes/{id}/analyses/{analysisId}.
class ResumeAnalysis {
  ResumeAnalysis.fromJson(Json j)
      : id = str(j, ['id']) ?? '',
        score = integer(j, ['overall_score']),
        ats = integer(j, ['ats_score', 'overall_score']),
        content = integer(j, ['content_score', 'overall_score']),
        summary = str(j, ['summary']) ?? '',
        strengths = strings(j, ['strengths_json']),
        issues = strings(j, ['issues_json']),
        suggestions = maps(j, ['suggestions']).map(CvSuggestion.fromJson).toList(),
        limitations = strings(asMap(j['writing_quality'] ?? j['writing_quality_json']), ['limitations']),
        createdAt = date(j, ['created_at']);
  final String id;

  /// Notes on what could not be judged, e.g. the ATS criteria that need the original file
  /// ("ATS: điểm được quy đổi từ 73/100 trọng số chấm được; chưa chấm: …").
  final List<String> limitations;
  final int score;
  final int ats;
  final int content;
  final String summary;
  final List<String> strengths;
  final List<String> issues;
  final List<CvSuggestion> suggestions;
  final DateTime? createdAt;

  String get grade => gradeOf(score);
}

const alignmentLabels = {
  'TARGET_ROLE': 'Vị trí mục tiêu',
  'CAREER_GOAL': 'Mục tiêu nghề nghiệp',
  'SKILLS': 'Kỹ năng',
  'EXPERIENCE': 'Kinh nghiệm',
  'LOCATION': 'Địa điểm',
  'WORKPLACE': 'Hình thức làm việc',
  'EMPLOYMENT_TYPE': 'Loại hợp đồng',
};

const alignmentStatus = {
  'MISSING_CV_EVIDENCE': 'CV chưa thể hiện',
  'INSUFFICIENT_EVIDENCE': 'Chưa đủ dữ kiện',
  'NOT_APPLICABLE': 'Không áp dụng',
};

class AlignmentCriterion {
  AlignmentCriterion.fromJson(Json j)
      : code = str(j, ['code']) ?? '',
        status = str(j, ['status']) ?? '',
        score = number(j, ['score'])?.round(),
        feedback = str(j, ['feedback']) ?? '',
        suggestions = strings(j, ['suggestions']);
  final String code;
  final String status;
  final int? score;
  final String feedback;
  final List<String> suggestions;
}

/// CV compared with the career profile (/resumes/{id}/profile-alignments).
class ProfileAlignment {
  ProfileAlignment.fromJson(Json j)
      : score = number(j, ['result_json.score'])?.round(),
        criteria = maps(j, ['result_json.criteria']).map(AlignmentCriterion.fromJson).where((c) => c.code != 'SALARY_EXPECTATION').toList(),
        isStale = flag(j, ['is_stale']),
        createdAt = date(j, ['created_at']);
  final int? score;
  final List<AlignmentCriterion> criteria;
  final bool isStale;
  final DateTime? createdAt;
}

// ---- Skill tests ----

/// The backend treats a skill below this score as needing practice.
const skillPassScore = 70;

class AssessmentQuestion {
  AssessmentQuestion.fromJson(Json j)
      : id = str(j, ['id']) ?? '',
        order = integer(j, ['sequence_order']),
        text = str(j, ['question_text']) ?? '',
        options = asMap(j['options']).entries.map((e) => (e.key, e.value.toString())).toList()..sort((a, b) => a.$1.compareTo(b.$1)),
        multipleAnswers = flag(j, ['multiple_answers']),
        correctOption = str(j, ['correct_option']),
        explanation = str(j, ['explanation']) ?? '',
        skill = str(j, ['related_skill_name']) ?? '';
  final String id;
  final int order;
  final String text;
  final List<(String, String)> options;
  final bool multipleAnswers;

  String selectOption(String previous, String option) {
    if (!multipleAnswers) return option;
    if (previous.contains(option)) return previous.replaceFirst(option, '');
    final labels = [...previous.split(''), option]..sort();
    return labels.join();
  }

  /// Only present after the test is submitted.
  final String? correctOption;
  final String explanation;
  final String skill;
}

class SkillScore {
  SkillScore.fromJson(Json j)
      : skill = str(j, ['skill']) ?? '',
        score = integer(j, ['score']),
        correct = integer(j, ['correct']),
        total = integer(j, ['total']),
        assessedLevel = number(j, ['assessed_level'])?.round(),
        profileStatus = str(j, ['profile_status']),
        previousLevel = number(j, ['previous_profile_level'])?.round();
  final String skill;
  final int score;
  final int correct;
  final int total;

  /// Level L0–L4 the test showed, when the backend graded it.
  final int? assessedLevel;

  /// Whether the level is on the career profile yet (e.g. PENDING, UPDATED, UNCHANGED).
  final String? profileStatus;
  final int? previousLevel;
}

class Assessment {
  Assessment._({required this.id, required this.completed, required this.title, required this.jobId, required this.resumeId, required this.questions, required this.answers, required this.skillScores, required this.createdAt, required this.expiresAt, required this.timeLimitSeconds, this.coverage, this.evidence = const []});

  factory Assessment.fromJson(Json j) {
    final questions = maps(j, ['questions']).map(AssessmentQuestion.fromJson).toList()..sort((a, b) => a.order.compareTo(b.order));
    return Assessment._(
      id: str(j, ['id']) ?? '',
      completed: j['status'] == 'completed',
      title: str(j, ['target_job_title']) ?? '—',
      jobId: str(j, ['market_job_id']),
      resumeId: str(j, ['resume_id']),
      questions: questions,
      answers: {for (final a in maps(j, ['answers'])) if (str(a, ['selected_option']) != null) a['question_id'].toString(): a['selected_option'].toString()},
      skillScores: maps(j, ['skill_scores']).map(SkillScore.fromJson).toList(),
      createdAt: date(j, ['created_at']),
      expiresAt: date(j, ['expires_at']),
      timeLimitSeconds: integer(j, ['time_limit_seconds'], questions.length * 90),
      coverage: j['skill_coverage'] is Map ? SkillCoverage.fromJson(asMap(j['skill_coverage'])) : null,
      evidence: maps(j, ['skill_evidence']).map(SkillEvidence.fromJson).toList(),
    );
  }

  /// How many JD skills the questions covered (tests made with a chosen mode).
  final SkillCoverage? coverage;

  /// Per JD skill: questions asked, levels estimated/confirmed and how that compares with the JD (after submit).
  final List<SkillEvidence> evidence;

  final String id;
  final bool completed;
  final String title;

  /// Null when the test was made from a pasted job description.
  final String? jobId;
  final String? resumeId;
  final List<AssessmentQuestion> questions;
  final Map<String, String> answers;
  final List<SkillScore> skillScores;
  final DateTime? createdAt;
  final DateTime? expiresAt;
  final int timeLimitSeconds;

  int get correct => skillScores.fold(0, (sum, s) => sum + s.correct);
  int get total {
    final n = skillScores.fold(0, (sum, s) => sum + s.total);
    return n == 0 ? questions.length : n;
  }

  int? get score => completed && total > 0 ? (correct / total * 100).round() : null;
}

/// `skill_coverage` of a test: JD skills asked directly, only as a side skill, or not at all.
class SkillCoverage {
  SkillCoverage.fromJson(Json j)
      : total = integer(j, ['total_skills']),
        direct = integer(j, ['directly_covered_skills']),
        supporting = integer(j, ['supporting_only_skills']),
        unassessed = integer(j, ['unassessed_skills']),
        mandatory = integer(j, ['mandatory_skills']),
        mandatoryDirect = integer(j, ['directly_covered_mandatory_skills']);
  final int total, direct, supporting, unassessed, mandatory, mandatoryDirect;
}

/// One row of `skill_evidence` after a test is submitted.
class SkillEvidence {
  SkillEvidence.fromJson(Json j)
      : skill = str(j, ['skill_name']) ?? '',
        required = number(j, ['required_level'])?.round(),
        estimated = number(j, ['estimated_level'])?.round(),
        confirmed = number(j, ['confirmed_level'])?.round(),
        direct = integer(j, ['direct_question_count']),
        correct = integer(j, ['direct_correct_count']),
        supporting = integer(j, ['supporting_question_count']),
        supportingCorrect = integer(j, ['supporting_correct_count']),
        status = str(j, ['evidence_status']) ?? 'NOT_ASSESSED',
        match = str(j, ['requirement_match_status']) ?? 'NOT_ASSESSED',
        alternative = flag(j, ['mandatory_alternative']);
  final String skill;
  final int? required, estimated, confirmed;
  final int direct, correct, supporting, supportingCorrect;

  /// NOT_ASSESSED, SUPPORTING_ONLY, INSUFFICIENT_EVIDENCE, LIMITED_EVIDENCE, SUFFICIENT_EVIDENCE.
  final String status;

  /// REQUIREMENT_UNKNOWN, BELOW_REQUIREMENT, MEETS_REQUIREMENT, EXCEEDS_REQUIREMENT, INSUFFICIENT_EVIDENCE, NOT_ASSESSED.
  final String match;

  /// The JD accepts this skill as an alternative to another mandatory one.
  final bool alternative;
}

/// POST /assessments/generations/budget: how many questions a JD needs for each mode.
class AssessmentBudget {
  AssessmentBudget.fromJson(Json j)
      : totalSkills = integer(j, ['total_skills']),
        mandatorySkills = integer(j, ['mandatory_skills']),
        minimum = integer(j, ['minimum_coverage_question_count']),
        recommended = integer(j, ['recommended_question_count']),
        recommendedFoundation = integer(j, ['recommended_foundation_count']),
        recommendedPractical = integer(j, ['recommended_practical_count']),
        deep = integer(j, ['deep_assessment_question_count']),
        deepFoundation = integer(j, ['deep_foundation_count']),
        configured = integer(j, ['configured_question_count']),
        configuredFoundation = integer(j, ['configured_foundation_count']),
        warnings = strings(j, ['warnings']);
  final int totalSkills, mandatorySkills, minimum, recommended, recommendedFoundation, recommendedPractical, deep, deepFoundation;
  final int configured, configuredFoundation;

  /// INDEPENDENT_COVERAGE_LIMITED, PROFICIENCY_EVIDENCE_LIMITED, PART_BUDGET_LIMITED.
  final List<String> warnings;

  /// Question counts of the three modes, same rules as the web (2–80 questions, each part at least one).
  AssessmentMode mode(String code) {
    final (total, foundation) = switch (code) {
      'quick' => (minimum, (minimum.clamp(2, 80)) ~/ 2),
      'deep' => (deep, deepFoundation),
      _ => (recommended, recommendedFoundation),
    };
    final count = total.clamp(2, 80);
    return AssessmentMode(code, count, foundation.clamp(1, count - 1));
  }
}

/// A chosen test size: total questions and how many are foundation (part 1).
class AssessmentMode {
  const AssessmentMode(this.code, this.questionCount, this.foundationCount);
  final String code; // quick, standard, deep
  final int questionCount, foundationCount;
  int get practicalCount => questionCount - foundationCount;
}

/// Background AI work, GET /ai-tasks.
class AiTask {
  AiTask.fromJson(Json j)
      : id = str(j, ['id']) ?? '',
        kind = str(j, ['kind']) ?? 'AI',
        status = str(j, ['status']) ?? 'QUEUED',
        resultId = str(j, ['result_id']),
        message = str(j, ['message']),
        completedAt = date(j, ['completed_at']);
  final String id;
  final String kind; // ROADMAP, ASSESSMENT, AI
  final String status; // QUEUED, RUNNING, SUCCEEDED, FAILED, CANCELLED
  final String? resultId;
  final String? message;
  final DateTime? completedAt;

  bool get active => status == 'QUEUED' || status == 'RUNNING';
}

// ---- Learning roadmap ----

class LearningResource {
  LearningResource.fromJson(Json row) : this._(row['resource_snapshot'] is Map ? asMap(row['resource_snapshot']) : row);
  LearningResource._(Json r)
      : title = str(r, ['title']) ?? str(r, ['url']) ?? '',
        url = str(r, ['url']) ?? '',
        provider = str(r, ['provider']) ?? '',
        duration = str(r, ['metadata_json.duration']) ?? '',
        isFree = r['is_free'] != false;
  final String title;
  final String url;
  final String provider;
  final String duration;
  final bool isFree;
}

class RoadmapNode {
  RoadmapNode.fromJson(Json j)
      : id = str(j, ['id']) ?? '',
        skill = str(j, ['skill_name']) ?? '',
        description = str(j, ['description']) ?? '',
        hours = number(j, ['estimated_hours']) ?? 0,
        order = number(j, ['sequence_order']) ?? 0,
        status = const ['in_progress', 'completed'].contains(j['status']) ? j['status'] as String : 'not_started',
        prerequisiteIds = maps(j, ['prerequisites']).map((p) => str(p, ['prerequisite_node_id'])).whereType<String>().toList(),
        resources = maps(j, ['resources']).map(LearningResource.fromJson).toList();
  final String id;
  final String skill;
  final String description;
  final num hours;
  final num order;
  final String status;
  final List<String> prerequisiteIds;
  final List<LearningResource> resources;
}

class SkillGap {
  SkillGap.fromJson(Json j)
      : skill = str(j, ['skill_name']) ?? '',
        status = const ['OPTIONAL_REVIEW', 'NEEDS_PRACTICE'].contains(j['gap_status']) ? j['gap_status'] as String : 'MISSING_EVIDENCE',
        reasoning = str(j, ['reasoning']) ?? '',
        score = number(j, ['assessment_score'])?.round();
  final String skill;
  final String status;
  final String reasoning;
  final int? score;
}

class Roadmap {
  Roadmap._({required this.id, required this.title, required this.targetRole, required this.progress, required this.totalHours, required this.jobId, required this.createdAt, required this.outdated, required this.fromCatalog, required this.nodes, required this.missing, required this.unverified});

  factory Roadmap.fromJson(Json j) {
    final nodes = maps(j, ['nodes']).map(RoadmapNode.fromJson).toList();
    return Roadmap._(
      id: str(j, ['id']) ?? '',
      title: str(j, ['title']) ?? 'Lộ trình học',
      targetRole: str(j, ['target_job_title']) ?? '',
      progress: integer(j, ['progress_percent']).clamp(0, 100),
      totalHours: switch (number(j, ['estimated_total_hours'])) { null || 0 => nodes.fold<num>(0, (s, n) => s + n.hours), final h => h },
      jobId: str(j, ['market_job_id']),
      createdAt: date(j, ['created_at']),
      outdated: flag(j, ['is_outdated']),
      fromCatalog: j['generation_source'] == 'CATALOG_FALLBACK',
      nodes: orderLearningNodes(nodes),
      missing: asList(j['missing_skills'] ?? j['skill_gaps']).map(SkillGap.fromJson).toList(),
      unverified: maps(j, ['unverified_requirements']).map((r) => str(r, ['text'])).whereType<String>().toList(),
    );
  }

  final String id;
  final String title;
  final String targetRole;
  final int progress;
  final num totalHours;
  final String? jobId;
  final DateTime? createdAt;

  /// The CV, profile or test changed after this roadmap was made.
  final bool outdated;
  final bool fromCatalog;
  final List<RoadmapNode> nodes;
  final List<SkillGap> missing;
  final List<String> unverified;
}

/// Base skills first, then what builds on them; never a skill before its
/// prerequisite, even when `sequence_order` is off. Port of learningOrder.ts.
List<RoadmapNode> orderLearningNodes(List<RoadmapNode> nodes) {
  final sorted = nodes.indexed.toList()
    ..sort((a, b) => a.$2.order != b.$2.order ? a.$2.order.compareTo(b.$2.order) : a.$1.compareTo(b.$1));
  final list = [for (final e in sorted) e.$2];
  final known = {for (final n in list) n.id};
  final placed = <RoadmapNode>{};
  final placedIds = <String>{};
  bool ready(RoadmapNode n) => n.prerequisiteIds.every((id) => !known.contains(id) || placedIds.contains(id));
  void place(RoadmapNode n) {
    placed.add(n);
    placedIds.add(n.id);
    for (final next in list) {
      if (!placed.contains(next) && next.prerequisiteIds.contains(n.id) && ready(next)) place(next);
    }
  }

  var progressed = true;
  while (placed.length < list.length && progressed) {
    progressed = false;
    for (final n in list) {
      if (!placed.contains(n) && ready(n)) {
        place(n);
        progressed = true;
      }
    }
  }
  // A dependency cycle is bad data; keep those nodes instead of hiding them.
  return [...placed, ...list.where((n) => !placed.contains(n))];
}

// ---- Consultation ----

class ConsultationService {
  ConsultationService.fromJson(Json j)
      : id = str(j, ['id']) ?? '',
        name = str(j, ['display_name']) ?? '',
        description = str(j, ['description']) ?? '',
        price = number(j, ['price']) ?? 0,
        sessions = integer(j, ['sessions_count'], 1),
        isSessionPack = flag(j, ['is_session_pack']);
  final String id;
  final String name;
  final String description;
  final num price;
  final int sessions;
  final bool isSessionPack;
}

class ConsultationOrder {
  ConsultationOrder.fromJson(Json j)
      : id = str(j, ['id']) ?? '',
        serviceName = str(j, ['service_name']) ?? '',
        status = str(j, ['status']) ?? '',
        amount = number(j, ['amount']) ?? 0,
        paymentOrderId = str(j, ['payment_order_id']),
        sessionsTotal = integer(j, ['sessions_total']),
        sessionsRemaining = integer(j, ['sessions_remaining']),
        isSessionPack = flag(j, ['is_session_pack']),
        createdAt = date(j, ['created_at']);
  final String id;
  final String serviceName;
  final String status; // PENDING_PAYMENT, PAID, COMPLETED, CANCELLED
  final num amount;
  final String? paymentOrderId;
  final int sessionsTotal;
  final int sessionsRemaining;
  final bool isSessionPack;
  final DateTime? createdAt;

  bool get hasCredit => isSessionPack && status == 'PAID' && sessionsRemaining > 0;
}

class Consultant {
  Consultant.fromJson(Json j)
      : id = str(j, ['id']) ?? '',
        name = str(j, ['full_name']) ?? '',
        bio = str(j, ['bio']) ?? '',
        roles = strings(j, ['target_roles']),
        rating = number(j, ['average_rating']) ?? 0,
        ratingCount = integer(j, ['rating_count']),
        completedCount = integer(j, ['completed_count']);
  final String id;
  final String name;
  final String bio;
  final List<String> roles;
  final num rating;
  final int ratingCount;
  final int completedCount;
}

/// A free hour, with everyone who can take it.
class OpenSlot {
  OpenSlot(this.startsAt, this.endsAt, this.consultantIds);
  final DateTime startsAt;
  final DateTime endsAt;
  final Set<String> consultantIds;
}

/// Only Google links made by the server may be opened (bookingMeeting.ts).
String? googleLink(String? value, {required bool meet}) {
  final url = value == null ? null : Uri.tryParse(value);
  if (url == null || url.scheme != 'https' || url.userInfo.isNotEmpty || url.hasPort) return null;
  if (meet) return url.host == 'meet.google.com' && RegExp(r'^/[a-z]{3}-[a-z]{4}-[a-z]{3}/?$').hasMatch(url.path) ? value : null;
  return (url.host == 'calendar.google.com' || url.host == 'www.google.com') && url.path.startsWith('/calendar/') ? value : null;
}

class Booking {
  Booking.fromJson(Json j)
      : id = str(j, ['id']) ?? '',
        threadId = str(j, ['thread_id']) ?? '',
        consultantName = str(j, ['consultant_name']) ?? '',
        targetRole = str(j, ['target_role']) ?? '',
        subject = str(j, ['subject']) ?? '',
        description = str(j, ['description']) ?? '',
        resumeTitle = str(j, ['resume_title']),
        jobTitle = str(j, ['job_title']),
        companyName = str(j, ['company_name']),
        startsAt = date(j, ['starts_at']) ?? DateTime(1970),
        endsAt = date(j, ['ends_at']) ?? DateTime(1970),
        durationMinutes = integer(j, ['duration_minutes']),
        status = str(j, ['status']) ?? 'PENDING',
        meetingStatus = str(j, ['meeting_status']) ?? 'NOT_REQUESTED',
        meetingUrl = str(j, ['meeting_url']),
        calendarUrl = str(j, ['calendar_event_url']),
        meetingOpenedAt = date(j, ['meeting_opened_at']),
        meetingEndedAt = date(j, ['meeting_ended_at']),
        creditRefunded = flag(j, ['credit_refunded']),
        rating = number(j, ['rating'])?.round(),
        ratingComment = str(j, ['rating_comment']);
  final String id, threadId, consultantName, targetRole, subject, description;
  final String? resumeTitle, jobTitle, companyName;
  final DateTime startsAt, endsAt;
  final int durationMinutes;
  final String status; // PENDING, ACCEPTED, DECLINED, CANCELLED, COMPLETED
  final String meetingStatus; // NOT_REQUESTED, PENDING, READY, FAILED, CANCELLED, ENDED
  final String? meetingUrl, calendarUrl;
  final DateTime? meetingOpenedAt, meetingEndedAt;
  final bool creditRefunded;
  final int? rating;
  final String? ratingComment;

  bool get validWindow => const [30, 60].contains(durationMinutes) && endsAt.difference(startsAt).inMinutes == durationMinutes;

  /// Visible from READY until the hour ends; Google admits people when the room opens.
  String? joinLink(DateTime now) =>
      status == 'ACCEPTED' && meetingStatus == 'READY' && meetingEndedAt == null && validWindow && now.isBefore(endsAt)
          ? googleLink(meetingUrl, meet: true)
          : null;

  String? get calendarLink =>
      const ['ACCEPTED', 'COMPLETED'].contains(status) && const ['READY', 'ENDED'].contains(meetingStatus) && validWindow
          ? googleLink(calendarUrl, meet: false)
          : null;

  bool canRetryMeeting(DateTime now) =>
      status == 'ACCEPTED' && meetingStatus == 'FAILED' && meetingEndedAt == null && validWindow && now.isBefore(endsAt);

  bool canCancel(DateTime now) => const ['PENDING', 'ACCEPTED'].contains(status) && now.isBefore(startsAt);
  bool canRate(DateTime now) => status == 'COMPLETED' && !now.isBefore(endsAt) && rating == null;

  /// The meeting is about to change state, so poll faster.
  bool get meetingChanging =>
      status == 'ACCEPTED' && (meetingStatus == 'PENDING' || (meetingStatus == 'READY' && meetingOpenedAt == null));
}

/// Older chat-based consultation; read only.
class LegacyConsultation {
  LegacyConsultation.fromJson(Json j)
      : id = str(j, ['id']) ?? '',
        topic = str(j, ['subject', 'request_type']) ?? '—',
        status = str(j, ['status']) ?? '',
        requestType = str(j, ['request_type']),
        description = str(j, ['request_description']) ?? '',
        consultantName = str(j, ['consultant_name']),
        createdAt = date(j, ['created_at']);
  final String id, topic, status, description;
  final String? requestType, consultantName;
  final DateTime? createdAt;
}

class ConsultationMessage {
  ConsultationMessage.fromJson(Json j)
      : content = str(j, ['content']) ?? '',
        senderId = str(j, ['sender_user_id']) ?? '',
        senderName = str(j, ['full_name']),
        sentAt = date(j, ['sent_at', 'created_at']);
  final String content, senderId;
  final String? senderName;
  final DateTime? sentAt;
}

/// Published career report and legacy advice displayed in the same reader.
class ConsultationAdvice {
  ConsultationAdvice.fromJson(Json j)
      : published = j['status'] == 'PUBLISHED',
        publishedAt = date(j, ['publishedAt']),
        consultationAt = date(j, ['consultationAt']),
        updatedAt = date(j, ['updatedAt']),
        consultantName = str(j, ['consultantName']) ?? str(asMap(j['legacyAdvice'] ?? j['advice']), ['consultantName']),
        jobs = j['status'] == 'PUBLISHED' ? maps(asMap(j['content']), ['jobs']) : const [],
        sections = j['status'] != 'PUBLISHED'
            ? const []
            : j['content'] is Map
                ? _careerSections(asMap(j['content']))
                : _sections(asMap(j['legacyAdvice'] ?? j['advice']));
  final bool published;
  final DateTime? publishedAt, consultationAt, updatedAt;
  final String? consultantName;
  final List<AdviceSection> sections;
  final List<Json> jobs;

  static List<AdviceSection> _careerSections(Json content) {
    const labels = {
      'APPLY_NOW': 'Nên ứng tuyển ngay',
      'PREPARE': 'Cần chuẩn bị thêm',
      'FUTURE': 'Định hướng tương lai',
      'INSUFFICIENT_DATA': 'Chưa đủ dữ kiện',
      'BELOW_TARGET': 'Chưa đạt yêu cầu',
      'HIGH': 'Cao',
      'MEDIUM': 'Trung bình',
      'LOW': 'Thấp',
      'UNKNOWN': 'Chưa đủ dữ kiện',
      'MONTH': 'Theo tháng',
      'YEAR': 'Theo năm',
      'HOUR': 'Theo giờ',
      'GROSS': 'Gross',
      'NET': 'Net',
    };
    List<(String, List<String>)> fields(Json data, Map<String, String> names) => [
      for (final MapEntry(key: key, value: label) in names.entries)
        if (str(data, [key]) case final value?)
          (label, [const {'level', 'assessment', 'priority'}.contains(key) ? labels[value] ?? value : value]),
    ];
    AdviceSection? section(String key, String title, Map<String, String> names) {
      final groups = fields(asMap(content[key]), names);
      return groups.isEmpty ? null : AdviceSection(title, null, groups);
    }

    final positions = <AdviceSection>[];
    for (final position in maps(content, ['positions'])) {
      final salary = asMap(position['salary']);
      final currency = str(salary, ['currency']) ?? 'VND';
      final fit = number(position, ['fitPercent']);
      positions.add(AdviceSection(str(position, ['title']) ?? 'Vị trí phù hợp', null, [
        ...fields(position, {
          'level': 'Cấp độ phù hợp', 'fit': 'Mức độ phù hợp', 'reason': 'Lý do đề xuất',
          'matchedSkills': 'Kỹ năng đáp ứng', 'missingSkills': 'Kỹ năng cần bổ sung', 'priority': 'Ưu tiên ứng tuyển',
        }),
        if (fit != null && fit >= 0 && fit <= 100) ('Tỷ lệ phù hợp', ['${trimNumber(fit)}%']),
        if (salary.isNotEmpty) ('Mức lương kỳ vọng (tham khảo)', [
          for (final (key, label) in [('min', 'Tối thiểu'), ('max', 'Tối đa'), ('target', 'Khi thương lượng')])
            if (number(salary, [key]) case final amount?) '$label: ${money(amount, currency)}',
          if (str(salary, ['period']) case final period?) labels[period] ?? period,
          if (str(salary, ['type']) case final type?) labels[type] ?? type,
          ?str(salary, ['location']), ?str(salary, ['basis']),
        ]),
      ]));
    }
    return [
      ?section('overview', 'Tổng quan năng lực', {
        'summary': 'Nhận xét', 'level': 'Cấp độ chuyên môn', 'strengths': 'Điểm mạnh',
        'improvements': 'Điểm cần cải thiện', 'readiness': 'Mức độ sẵn sàng',
      }),
      ...positions,
      for (final skill in maps(content, ['skillGaps']))
        AdviceSection(str(skill, ['name']) ?? 'Khoảng cách kỹ năng', null, fields(skill, {
          'current': 'Mức hiện tại', 'target': 'Mức cần đạt', 'assessment': 'Kết quả đánh giá',
          'priority': 'Ưu tiên cải thiện', 'notes': 'Nhận xét', 'method': 'Phương pháp cải thiện',
        })),
      ?section('application', 'Lời khuyên ứng tuyển', {
        'strategy': 'Chiến lược', 'priorityRoles': 'Vị trí ưu tiên', 'companyTypes': 'Loại hình công ty',
        'keywords': 'Từ khóa', 'negotiation': 'Thương lượng lương', 'risks': 'Lưu ý và rủi ro',
      }),
      for (final phase in maps(content, ['roadmap']))
        AdviceSection(str(phase, ['name']) ?? 'Lộ trình phát triển', null, fields(phase, {
          'duration': 'Thời gian', 'goal': 'Mục tiêu', 'skills': 'Kỹ năng cần phát triển',
          'actions': 'Công việc cần làm', 'outcome': 'Kết quả kỳ vọng', 'resources': 'Tài liệu',
        })),
      ?section('cv', 'Đề xuất cải thiện CV', {
        'additions': 'Nội dung bổ sung', 'revisions': 'Nội dung chỉnh sửa', 'skills': 'Kỹ năng cần làm nổi bật',
        'experience': 'Kinh nghiệm và dự án', 'avoid': 'Điểm cần tránh',
      }),
      ?section('interview', 'Chuẩn bị phỏng vấn', {
        'knowledge': 'Kiến thức chuyên môn', 'topics': 'Chủ đề', 'softSkills': 'Kỹ năng mềm', 'tips': 'Lời khuyên',
      }),
      ?section('conclusion', 'Kết luận của tư vấn viên', {
        'summary': 'Tổng kết', 'direction': 'Định hướng', 'nextSteps': 'Hành động tiếp theo', 'message': 'Lời nhắn',
      }),
    ];
  }

  static List<AdviceSection> _sections(Json a) {
    final cv = asMap(a['cvAdvice']), career = asMap(a['careerAdvice']), salary = asMap(a['salaryAdvice']);
    final interview = asMap(a['interviewAdvice']), application = asMap(a['applicationAdvice']);
    final money = [
      for (final (label, key) in [('Tối thiểu', 'minSalary'), ('Mục tiêu', 'targetSalary'), ('Tối đa', 'maxSalary')])
        if ((number(salary, [key]) ?? 0) > 0) '$label: ${groupDigits(number(salary, [key])!)} ${str(salary, ['currency']) ?? 'VND'}',
    ];
    final all = [
      AdviceSection('Nhận xét CV', str(cv, ['summary']), [
        ('Trình bày', strings(cv, ['formattingTips'])),
        ('Viết lại theo STAR', [
          for (final s in maps(cv, ['starImprovements']))
            ['Trước: ${s['before'] ?? ''}', 'Sau: ${s['afterStar'] ?? ''}', ?str(s, ['note'])].join('\n'),
        ]),
        ('Từ khoá nên thêm', strings(cv, ['missingKeywordsToInject'])),
        ('Việc cần làm', strings(cv, ['actionItems'])),
      ]),
      AdviceSection('Định hướng nghề nghiệp', str(career, ['recommendedPositioning']), [
        ('Cấp độ', [for (final s in [(str(career, ['currentLevel']), 'Hiện tại'), (str(career, ['targetLevel']), 'Mục tiêu')]) if (s.$1 != null) '${s.$2}: ${s.$1}']),
        ('Kế hoạch ngắn hạn', strings(career, ['shortTermRoadmap'])),
        ('Kế hoạch dài hạn', strings(career, ['longTermRoadmap'])),
        ('Khuyến nghị', strings(career, ['strategicRecommendations'])),
      ]),
      AdviceSection('Lương', str(salary, ['marketPercentile']), [
        ('Khoảng lương', money),
        ('Cách đàm phán', strings(salary, ['negotiationTactics'])),
        ('Phúc lợi', strings(salary, ['compensationPackageTips'])),
        ('Câu nói mẫu', [?str(salary, ['sampleScript'])]),
      ]),
      AdviceSection('Phỏng vấn', null, [
        ('Mức sẵn sàng', [if ((number(interview, ['overallReadiness']) ?? 0) > 0) '${trimNumber(number(interview, ['overallReadiness'])!)}%']),
        ('Câu hỏi hành vi', strings(interview, ['behavioralTips'])),
        ('Câu hỏi chuyên môn', strings(interview, ['technicalTips'])),
        ('Nhận xét phỏng vấn thử', strings(interview, ['mockInterviewFeedback'])),
        ('Câu nên hỏi lại nhà tuyển dụng', strings(interview, ['reverseQuestions'])),
        ('Lỗi nên tránh', strings(interview, ['pitfallsToAvoid'])),
      ]),
      AdviceSection('Ứng tuyển', str(application, ['summary']), [
        ('Thư xin việc', strings(application, ['coverLetterTips'])),
        ('Email', strings(application, ['emailTips'])),
        ('Danh sách kiểm tra', strings(application, ['applicationChecklist'])),
      ]),
    ];
    return all.where((s) => s.summary != null || s.groups.isNotEmpty).toList();
  }
}

class AdviceSection {
  AdviceSection(this.title, this.summary, List<(String, List<String>)> groups) : groups = groups.where((g) => g.$2.isNotEmpty).toList();
  final String title;
  final String? summary;
  final List<(String, List<String>)> groups;
}

// ---- Plans and payments ----

/// 1234567 → 1.234.567, as vi-VN formats it.
String groupDigits(num v) => v.round().toString().replaceAllMapped(RegExp(r'(\d)(?=(\d{3})+$)'), (m) => '${m[1]}.');

/// '99.000 ₫', or '1.500 USD' for other currencies.
String money(num v, [String currency = 'VND']) => currency.trim() == 'VND' ? '${groupDigits(v)} ₫' : '${groupDigits(v)} ${currency.trim()}';

const featureLabels = {
  'CV_AI_SUPPORT': 'Hỗ trợ sửa CV',
  'AI_TOTAL_TOKENS': 'Tổng token AI',
  'CV_PARSE': 'Bóc tách CV tải lên',
  'CV_BUILD': 'Tạo CV bằng AI',
  'CV_ANALYZE': 'Phân tích chất lượng CV',
  'CV_PROFILE_ALIGNMENT': 'So CV với hồ sơ nghề nghiệp',
  'JOB_MATCH_RERANK': 'Gợi ý việc làm phù hợp',
  'JOB_ATS': 'Chấm điểm CV theo JD (ATS)',
  'ASSESSMENT_GENERATE': 'Tạo bài kiểm tra kỹ năng',
  'ROADMAP_GENERATE': 'Tạo lộ trình học',
  'APPLICATION_EMAIL': 'Soạn thư ứng tuyển',
  'CAREER_CHAT': 'Trợ lý nghề nghiệp',
  'SALARY_ESTIMATE': 'Ước tính lương',
  'EMBEDDING': 'Tạo vector tìm kiếm',
};

String featureLabel(String code) => featureLabels[code] ?? code;

/// /subscriptions/tiers sends camelCase, /subscriptions/me sends snake_case.
int _totalTokens(Json j) {
  for (final q in maps(j, ['quotas'])) {
    if (str(q, ['featureCode', 'feature_code']) == 'AI_TOTAL_TOKENS') return integer(q, ['quotaValue', 'quota_value']);
  }
  return 0;
}

class PlanTier {
  PlanTier.fromJson(Json j)
      : id = str(j, ['id']) ?? '',
        code = str(j, ['tier_code']) ?? '',
        name = str(j, ['display_name', 'tier_code']) ?? '',
        price = number(j, ['price_monthly']) ?? 0,
        tokens = _totalTokens(j),
        features = [
          for (final q in maps(j, ['quotas']))
            if (str(q, ['featureCode', 'feature_code']) case final code? when code != 'AI_TOTAL_TOKENS')
              (featureLabel(code), integer(q, ['quotaValue', 'quota_value'])),
        ];
  final String id;
  final String code;
  final String name;

  /// VND for 30 days.
  final num price;
  final int tokens;
  final List<(String, int)> features;
}

/// GET /subscriptions/me joined with the matching ACTIVE history row.
class Subscription {
  Subscription.fromJson(Json me, List<Json> history)
      : tierCode = str(me, ['tier.tier_code']) ?? 'FREE',
        planName = str(me, ['tier.display_name']) ?? 'Free',
        tokensUsed = integer(me, ['tokensUsedThisMonth']),
        tokenLimit = _totalTokens(me),
        wallet = integer(me, ['tokenWalletBalance']),
        _active = history.where((h) => h['status'] == 'ACTIVE' && h['tier_id'] == str(me, ['tier.id'])).firstOrNull ?? const {};
  final String tierCode;
  final String planName;
  final int tokensUsed;
  final int tokenLimit;
  final int wallet;
  final Json _active;

  String? get subscriptionId => str(_active, ['id']);
  DateTime? get expiresAt => date(_active, ['expires_at']);

  /// What is left of the plan plus tokens bought separately.
  int get available => (tokenLimit - tokensUsed).clamp(0, tokenLimit) + wallet;
  double get usedPercent => tokenLimit == 0 ? 0 : (tokensUsed / tokenLimit * 100).clamp(0, 100).toDouble();
}

class TokenPack {
  TokenPack.fromJson(Json j)
      : id = str(j, ['id']) ?? '',
        name = str(j, ['display_name']) ?? '',
        tokens = integer(j, ['token_amount']),
        price = number(j, ['price']) ?? 0;
  final String id;
  final String name;
  final int tokens;
  final num price;
}

class PaymentOrder {
  PaymentOrder.fromJson(Json j, {List<PlanTier> plans = const []})
      : id = str(j, ['id']) ?? '',
        code = str(j, ['provider_order_id']) ?? '',
        type = str(j, ['order_type']) ?? 'SUBSCRIPTION',
        status = str(j, ['status']) ?? 'PENDING',
        amount = number(j, ['amount']) ?? 0,
        name = _name(j, plans),
        consultationOrderId = str(j, ['consultation_order_id']),
        createdAt = date(j, ['created_at']),
        completedAt = date(j, ['completed_at']);
  final String id;
  final String code;
  final String type; // SUBSCRIPTION, CONSULTATION, TOKEN_TOPUP
  final String status; // PENDING, COMPLETED, FAILED, CANCELLED
  final num amount;
  final String name;
  final String? consultationOrderId;
  final DateTime? createdAt;
  final DateTime? completedAt;

  static String _name(Json j, List<PlanTier> plans) => switch (j['order_type']) {
        'CONSULTATION' => str(j, ['service_name']) ?? 'Dịch vụ tư vấn',
        'TOKEN_TOPUP' => '${str(j, ['tier_display_name']) ?? 'Gói token'} · nạp ${groupDigits(number(j, ['token_amount']) ?? 0)} token',
        _ => '${plans.where((p) => p.id == j['tier_id']).firstOrNull?.name ?? str(j, ['tier_display_name']) ?? 'Gói'} · ${integer(j, ['duration_months'], 1) * 30} ngày',
      };
}

/// Signed form to open SePay. The fields must be sent in this order.
class SePayCheckout {
  SePayCheckout.fromJson(Json j)
      : orderId = str(j, ['order.id']) ?? '',
        url = str(j, ['checkoutUrl']) ?? '',
        fields = maps(j, ['formFields']).map((f) => (f['name'].toString(), f['value']?.toString() ?? '')).toList();
  final String orderId;
  final String url;
  final List<(String, String)> fields;
}

class Invoice {
  Invoice.fromJson(Json j)
      : id = str(j, ['id']) ?? '',
        number_ = str(j, ['invoice_number']) ?? '',
        orderId = str(j, ['payment_order_id']) ?? '',
        subtotal = number(j, ['subtotal']) ?? 0,
        tax = number(j, ['tax_amount']) ?? 0,
        total = number(j, ['total_amount']) ?? 0,
        currency = str(j, ['currency']) ?? 'VND',
        paidAt = date(j, ['paid_at', 'issued_at']);
  final String id, number_, orderId, currency;
  final num subtotal, tax, total;
  final DateTime? paidAt;
}

class PaymentReport {
  PaymentReport.fromJson(Json j)
      : orderId = str(j, ['payment_order_id']) ?? '',
        subject = str(j, ['subject']) ?? '',
        status = str(j, ['status']) ?? '',
        resolution = str(j, ['resolution']);
  final String orderId, subject, status;
  final String? resolution;
}

class AiUsage {
  AiUsage.fromJson(Json j)
      : feature = featureLabel(str(j, ['feature_code']) ?? ''),
        tokens = integer(j, ['total_tokens']),
        success = j['success'] != false,
        createdAt = date(j, ['created_at']);
  final String feature;
  final int tokens;
  final bool success;
  final DateTime? createdAt;
}

// ---- Notifications, support, assistant ----

class AppNotification {
  AppNotification.fromJson(Json j)
      : id = str(j, ['id']) ?? '',
        type = str(j, ['type']) ?? '',
        title = str(j, ['title']) ?? '',
        content = str(j, ['content']) ?? '',
        isRead = flag(j, ['is_read']),
        referenceType = str(j, ['reference_type'])?.toUpperCase(),
        referenceId = str(j, ['reference_id']),
        createdAt = date(j, ['created_at']);
  final String id, type, title, content;
  final bool isRead;
  final String? referenceType, referenceId;
  final DateTime? createdAt;
}

class Announcement {
  Announcement.fromJson(Json j)
      : title = str(j, ['title']) ?? '',
        content = str(j, ['content']) ?? '',
        publishedAt = date(j, ['publish_at', 'created_at']);
  final String title, content;
  final DateTime? publishedAt;
}

class TicketMessage {
  TicketMessage({required this.content, required this.mine, this.senderName, this.createdAt});
  final String content;
  final bool mine;
  final String? senderName;
  final DateTime? createdAt;
}

/// The web writes the related feature as the first line of the description.
const ticketFeaturePrefix = 'Tính năng liên quan: ';

class SupportTicket {
  SupportTicket._({required this.id, required this.subject, required this.status, required this.category, required this.createdAt, required this.feature, required this.messages});

  factory SupportTicket.fromJson(Json j) {
    final owner = str(j, ['user_id']);
    var body = str(j, ['description']) ?? '';
    String? feature;
    if (body.startsWith(ticketFeaturePrefix)) {
      final lines = body.split('\n');
      feature = lines.first.substring(ticketFeaturePrefix.length).trim();
      body = lines.skip(1).join('\n').trim();
    }
    return SupportTicket._(
      id: str(j, ['id']) ?? '',
      subject: str(j, ['subject']) ?? '',
      status: str(j, ['status']) ?? 'OPEN',
      category: str(j, ['category']) ?? 'other',
      createdAt: date(j, ['created_at']),
      feature: feature,
      messages: [
        if (body.isNotEmpty) TicketMessage(content: body, mine: true, createdAt: date(j, ['created_at'])),
        for (final m in maps(j, ['messages']))
          TicketMessage(content: str(m, ['content']) ?? '', mine: str(m, ['sender_user_id']) == owner, senderName: str(m, ['full_name']) ?? 'CCV', createdAt: date(m, ['created_at'])),
      ],
    );
  }

  final String id, subject, category;
  final String status; // OPEN, IN_PROGRESS, RESOLVED, CLOSED
  final DateTime? createdAt;
  final String? feature;
  final List<TicketMessage> messages;

  bool get isClosed => status == 'CLOSED';
}

class ChatMessage {
  ChatMessage({required this.id, required this.text, required this.fromUser, this.createdAt, this.feedback, this.sources = const []});

  factory ChatMessage.fromJson(Json j, [List<Json> sources = const []]) => ChatMessage(
        id: str(j, ['id']) ?? '',
        text: str(j, ['message_text']) ?? '',
        fromUser: j['sender_type'] == 'USER',
        createdAt: date(j, ['created_at']),
        feedback: str(j, ['feedback']),
        sources: [
          for (final s in j['sources'] is List ? maps(j, ['sources']) : sources)
            if (str(s, ['source_url']) case final url? when url.startsWith('http')) (str(s, ['source_label']) ?? url, url),
        ],
      );
  final String id;
  final String text;
  final bool fromUser;
  final DateTime? createdAt;
  final String? feedback; // like | dislike
  final List<(String, String)> sources;
}

class ChatConversation {
  ChatConversation._({required this.id, required this.title, required this.status, required this.jobId, required this.resumeId, required this.updatedAt, required this.messages});

  factory ChatConversation.fromJson(Json j) {
    final sources = maps(j, ['sources']);
    return ChatConversation._(
      id: str(j, ['id']) ?? '',
      title: str(j, ['title']) ?? 'Tư vấn nghề nghiệp',
      status: str(j, ['status']) ?? 'ACTIVE',
      jobId: str(j, ['related_job_id']),
      resumeId: str(j, ['related_resume_id']),
      updatedAt: date(j, ['last_message_at', 'updated_at']),
      messages: [
        for (final m in maps(j, ['messages']))
          if (m['sender_type'] != 'SYSTEM') ChatMessage.fromJson(m, sources.where((s) => s['message_id'] == m['id']).toList()),
      ],
    );
  }

  final String id, title, status;
  final String? jobId, resumeId;
  final DateTime? updatedAt;
  final List<ChatMessage> messages;
}

/// Readable form of the backend's employment codes; free text stays as it is.
String employmentLabel(String value, {required bool vi}) => switch (value.trim().toUpperCase().replaceAll('-', '_').replaceAll(' ', '_')) {
      'FULL_TIME' => vi ? 'Toàn thời gian' : 'Full-time',
      'PART_TIME' => vi ? 'Bán thời gian' : 'Part-time',
      'CONTRACT' || 'CONTRACTOR' => vi ? 'Hợp đồng' : 'Contract',
      'INTERN' || 'INTERNSHIP' => vi ? 'Thực tập' : 'Internship',
      'HYBRID' => 'Hybrid',
      'REMOTE' => vi ? 'Làm từ xa' : 'Remote',
      _ => value,
    };
