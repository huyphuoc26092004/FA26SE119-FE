import '../core/json.dart';

/// Domain objects read from the backend. Each `fromJson` accepts a few
/// alternative key names so a renamed DTO field degrades to an empty value
/// instead of a crash; the first key in each list is the expected one.

class AppUser {
  AppUser({
    required this.id,
    required this.email,
    required this.name,
    required this.role,
    this.avatarUrl,
    this.githubUrl,
    this.preferredLanguage,
    this.authProvider,
  });
  final String id;
  final String email;
  final String name;
  final String role; // CANDIDATE, CAREER_CONSULTANT, MANAGER, ADMIN
  final String? avatarUrl;
  final String? githubUrl;
  final String? preferredLanguage; // vi | en
  final String? authProvider; // EMAIL | GOOGLE

  bool get isCandidate => role == 'CANDIDATE' || role == 'USER' || role.isEmpty;

  factory AppUser.fromJson(Json j) {
    var role = str(j, ['role', 'roleName', 'userRole']) ?? '';
    final roles = strings(j, ['roles', 'authorities']);
    if (role.isEmpty && roles.isNotEmpty) role = roles.first;
    role = role.toUpperCase().replaceFirst('ROLE_', '');
    final email = str(j, ['email']) ?? '';
    return AppUser(
      id: str(j, ['id', 'userId']) ?? '',
      email: email,
      name: str(j, ['full_name', 'fullName', 'name']) ?? email.split('@').first,
      role: role,
      avatarUrl: str(j, ['avatar_url', 'avatarUrl']),
      githubUrl: str(j, ['github_url', 'githubUrl']),
      preferredLanguage: str(j, ['preferred_language', 'preferredLanguage']),
      authProvider: str(j, ['auth_provider', 'authProvider']),
    );
  }
}

class SkillOption {
  SkillOption({required this.id, required this.name, this.category});
  final String id;
  final String name;
  final String? category;

  factory SkillOption.fromJson(Json j) => SkillOption(
        id: str(j, ['id']) ?? '',
        name: str(j, ['name']) ?? '',
        category: str(j, ['category']),
      );
}

class ProfileSkillItem {
  ProfileSkillItem({required this.skillId, required this.name, this.proficiencyLevel = 'INTERMEDIATE'});
  final String skillId;
  final String name;
  final String proficiencyLevel;
}

class CareerProfile {
  CareerProfile({
    this.headline,
    this.currentCompany,
    this.targetPosition,
    this.careerGoal,
    this.yearsExperience,
    this.expectedSalary,
    this.salaryCurrency = 'VND',
    this.preferredLocation,
    this.workplacePreference,
    this.employmentType,
    this.profileSummary,
    this.skills = const [],
    this.skillItems = const [],
    this.completion,
  });

  final String? headline;
  final String? currentCompany;
  final String? targetPosition;
  final String? careerGoal;
  final num? yearsExperience;
  final num? expectedSalary;
  final String salaryCurrency;
  final String? preferredLocation;
  final String? workplacePreference;
  final String? employmentType;
  final String? profileSummary;
  final List<String> skills;
  final List<ProfileSkillItem> skillItems;
  final int? completion;

  factory CareerProfile.fromJson(Json j) {
    final skillMaps = maps(j, ['skills']);
    final parsedItems = skillMaps
        .where((s) => str(s, ['skill_id', 'id']) != null)
        .map((s) => ProfileSkillItem(
              skillId: str(s, ['skill_id', 'id'])!,
              name: str(s, ['name', 'skill_name']) ?? '',
              proficiencyLevel: str(s, ['proficiency_level']) ?? 'INTERMEDIATE',
            ))
        .toList();
    return CareerProfile(
      headline: str(j, ['current_job_title', 'headline']),
      currentCompany: str(j, ['current_company']),
      targetPosition: str(j, ['target_job_title', 'targetPosition']),
      careerGoal: str(j, ['career_goal']),
      yearsExperience: number(j, ['years_experience']),
      expectedSalary: number(j, ['expected_salary']),
      salaryCurrency: str(j, ['salary_currency']) ?? 'VND',
      preferredLocation: str(j, ['preferred_location']),
      workplacePreference: str(j, ['workplace_preference']),
      employmentType: str(j, ['employment_type']),
      profileSummary: str(j, ['profile_summary', 'preferences_json.frontend.summary']),
      skills: strings(j, ['skills']),
      skillItems: parsedItems,
      completion: number(j, ['completion'])?.round(),
    );
  }

  /// Matches Web's 10-field completion calculation.
  int get completionOrGuess {
    if (completion != null) return completion!.clamp(0, 100);
    var filled = 0;
    if (headline != null && headline!.isNotEmpty) filled++;
    if (targetPosition != null && targetPosition!.isNotEmpty) filled++;
    if (careerGoal != null && careerGoal!.isNotEmpty) filled++;
    if (yearsExperience != null) filled++;
    if (expectedSalary != null && expectedSalary! > 0) filled++;
    if (preferredLocation != null && preferredLocation!.isNotEmpty) filled++;
    if (workplacePreference != null && workplacePreference!.isNotEmpty) filled++;
    if (employmentType != null && employmentType!.isNotEmpty) filled++;
    if (profileSummary != null && profileSummary!.isNotEmpty) filled++;
    if (skills.isNotEmpty) filled++;
    return (filled / 10 * 100).round();
  }
}

class Job {
  Job({
    required this.id,
    required this.title,
    required this.company,
    this.location,
    this.salary,
    this.skills = const [],
    this.description,
    this.responsibilities = const [],
    this.requirements = const [],
    this.benefits = const [],
    this.postedAt,
    this.deadline,
    this.jobType,
    this.level,
    this.sourceName,
    this.sourceUrl,
  });

  final String id;
  final String title;
  final String company;
  final String? location;
  final String? salary;
  final List<String> skills;
  final String? description;
  final List<String> responsibilities;
  final List<String> requirements;
  final List<String> benefits;
  final DateTime? postedAt;
  final DateTime? deadline;
  final String? jobType;
  final String? level;
  final String? sourceName;
  final String? sourceUrl;

  factory Job.fromJson(Json j) {
    var salary = str(j, ['salary_text', 'salaryText', 'salary']);
    if (salary == null) {
      final min = number(j, ['monthly_salary_min_vnd', 'salaryMin', 'minSalary']);
      final max = number(j, ['monthly_salary_max_vnd', 'salaryMax', 'maxSalary']);
      final cur = str(j, ['salaryCurrency', 'currency']) ?? (pick(j, ['monthly_salary_min_vnd', 'monthly_salary_max_vnd']) != null ? 'VND' : '');
      if (min != null || max != null) {
        salary = [min, max].whereType<num>().map(_money).join(' – ') + (cur.isEmpty ? '' : ' $cur');
      }
    }
    return Job(
      id: str(j, ['id', 'market_job_id']) ?? '',
      title: str(j, ['job_title', 'title']) ?? '—',
      company: str(j, ['company_name', 'companyName']) ?? '—',
      location: str(j, ['location']),
      salary: salary,
      skills: strings(j, ['skills']),
      description: str(j, ['parsed_description', 'description', 'original_content']),
      responsibilities: strings(j, ['parsed_responsibilities', 'responsibilities']),
      requirements: strings(j, ['parsed_requirements', 'requirements']),
      benefits: strings(j, ['parsed_benefits', 'benefits']),
      postedAt: date(j, ['posted_at', 'collected_at']),
      deadline: date(j, ['valid_through']),
      jobType: str(j, ['employment_type']),
      level: str(j, ['parsed_seniority', 'role_category']),
      sourceName: str(j, ['source_site', 'original_source_site']),
      sourceUrl: str(j, ['source_url', 'original_source_url']),
    );
  }

  String get initial => company.isEmpty || company == '—' ? '?' : company.characters0;
}

String _money(num v) {
  if (v >= 1000000) return '${(v / 1000000).toStringAsFixed(v % 1000000 == 0 ? 0 : 1)}tr';
  return v.toStringAsFixed(0);
}

extension on String {
  String get characters0 => substring(0, 1).toUpperCase();
}

class EvidenceRequirement {
  EvidenceRequirement({required this.requirement, required this.status, this.evidence, this.requiredFlag = true});
  final String requirement;
  final String status; // MET, PARTIAL, NOT_MET, MISSING_EVIDENCE, UNVERIFIED
  final String? evidence;
  final bool requiredFlag;
}

/// One job inside a matching run.
class JobMatch {
  JobMatch({
    required this.id,
    required this.job,
    required this.score,
    this.scoreAvailable = true,
    this.matchedSkills = const [],
    this.missingSkills = const [],
    this.explanation,
    this.evidenceItems = const [],
    this.experienceStatus,
    this.skillCoverage,
    this.requirementCoverage,
    this.verificationStatus,
  });
  final String id;
  final Job job;
  final int score;
  final bool scoreAvailable;
  final List<String> matchedSkills;
  final List<String> missingSkills;
  final String? explanation;
  final List<EvidenceRequirement> evidenceItems;
  final String? experienceStatus;
  final num? skillCoverage;
  final num? requirementCoverage;
  final String? verificationStatus;

  factory JobMatch.fromJson(Json j) {
    final jobJson = pick(j, ['job']) is Map ? Json.from(pick(j, ['job']) as Map) : j;
    final method = str(j, ['match_reason_json.method']);
    final extractionStatus = str(j, ['match_reason_json.assessment.extraction_status']);
    final score = number(j, ['final_score', 'llm_rerank_score', 'vector_similarity_score', 'score']);
    final evRaw = maps(j, ['match_reason_json.assessment.requirements']);
    final evItems = evRaw
        .map((r) => EvidenceRequirement(
              requirement: str(r, ['requirement', 'clause', 'text']) ?? '—',
              status: (str(r, ['status']) ?? 'UNVERIFIED').toUpperCase(),
              evidence: str(r, ['evidence', 'cv_evidence', 'quote']),
              requiredFlag: pick(r, ['required']) != false,
            ))
        .toList();
    return JobMatch(
      id: str(j, ['id']) ?? '',
      job: Job.fromJson({...jobJson, 'id': str(j, ['market_job_id', 'job_id']) ?? jobJson['id']}),
      score: score != null && score < 1 ? percent(score).clamp(0, 99) : percent(score),
      scoreAvailable: score != null &&
          pick(j, ['match_reason_json.assessment.requirement_coverage_available']) != false &&
          pick(j, ['match_reason_json.assessment.suitability_score_available']) != false &&
          !(method?.startsWith('SKILL_OVERLAP') == true &&
              (extractionStatus == 'MISSING_SOURCE' || extractionStatus == 'TRUNCATED')),
      matchedSkills: strings(j, ['strengths_json', 'strengths']),
      missingSkills: strings(j, ['skill_gaps_json', 'skill_gaps']),
      explanation: str(j, ['match_reason_json.reason', 'explanation.reason']),
      evidenceItems: evItems,
      experienceStatus: str(j, ['match_reason_json.assessment.experience_status']),
      skillCoverage: number(j, ['match_reason_json.assessment.skill_coverage']),
      requirementCoverage: number(j, ['match_reason_json.assessment.requirement_coverage']),
      verificationStatus: str(j, ['match_reason_json.assessment.verification_status']),
    );
  }
}

class SalaryEstimate {
  SalaryEstimate.fromJson(Json json)
      : min = number(json, ['estimated_min']) ?? 0,
        max = number(json, ['estimated_max']) ?? 0,
        currency = str(json, ['currency']) ?? 'VND',
        reasoning = strings(json, ['reasoning']);

  final num min;
  final num max;
  final String currency;
  final List<String> reasoning;
}

class ApplicationDraft {
  ApplicationDraft.fromJson(Json json)
      : id = str(json, ['id']) ?? '',
        isEmail = str(json, ['draft_type']) == 'APPLICATION_EMAIL',
        content = str(json, ['content']) ?? '';

  final String id;
  final bool isEmail;
  final String content;
}

class ResumeEntry {
  ResumeEntry({required this.title, this.subtitle, this.period, this.description});
  final String title;
  final String? subtitle;
  final String? period;
  final String? description;
}

class Resume {
  Resume({
    required this.id,
    required this.name,
    required this.status,
    this.isPrimary = false,
    this.position,
    this.updatedAt,
    this.score,
    this.fullName,
    this.email,
    this.phone,
    this.location,
    this.summary,
    this.skills = const [],
    this.experience = const [],
    this.education = const [],
    this.language,
  });

  final String id;
  final String name;
  final String status; // DRAFT, PROCESSING, NEEDS_REVIEW, READY, ARCHIVED…
  final bool isPrimary;
  final String? position;
  final DateTime? updatedAt;
  final int? score;
  final String? fullName;
  final String? email;
  final String? phone;
  final String? location;
  final String? summary;
  final List<String> skills;
  final List<ResumeEntry> experience;
  final List<ResumeEntry> education;
  final String? language;

  factory Resume.fromJson(Json j) {
    // CV content may be flat or nested under content / parsedData / data.
    Json c = j;
    for (final k in const ['structured_data']) {
      if (j[k] is Map) {
        c = {...Json.from(j[k] as Map), ...j};
        break;
      }
    }
    final s = number(c, ['ats_score', 'overall_score', 'latest_score']);
    return Resume(
      id: str(j, ['id', 'resumeId']) ?? '',
      name: str(j, ['title', 'file_name']) ?? 'CV',
      status: (str(j, ['status']) ?? 'DRAFT').toUpperCase(),
      isPrimary: flag(j, ['is_primary']),
      position: str(c, ['target_job_title', 'headline', 'job_title']),
      updatedAt: date(j, ['updated_at', 'created_at']),
      score: s == null ? null : percent(s),
      fullName: str(c, ['full_name']),
      email: str(c, ['email']),
      phone: str(c, ['phone']),
      location: str(c, ['location']),
      summary: str(c, ['summary']),
      skills: strings(c, ['skills']),
      experience: maps(c, ['experiences', 'experience'])
          .map((e) => ResumeEntry(
                title: str(e, ['job_title', 'role']) ?? '',
                subtitle: str(e, ['company_name']),
                period: _period(e),
                description: str(e, ['description']),
              ))
          .toList(),
      education: maps(c, ['educations', 'education'])
          .map((e) => ResumeEntry(
                title: str(e, ['school_name']) ?? '',
                subtitle: [str(e, ['degree']), str(e, ['major'])]
                    .whereType<String>()
                    .join(' · '),
                period: _period(e),
              ))
          .toList(),
      language: str(c, ['language']),
    );
  }
}

String? _period(Json e) {
  final a = str(e, ['start_date']);
  final b = str(e, ['end_date']);
  final current = flag(e, ['is_current']);
  if (a == null && b == null) return null;
  return '${a ?? ''} – ${current ? 'nay' : (b ?? '')}';
}

class ResumeAnalysis {
  ResumeAnalysis({
    required this.id,
    required this.score,
    this.summary,
    this.strengths = const [],
    this.weaknesses = const [],
    this.suggestions = const [],
    this.createdAt,
  });
  final String id;
  final int score;
  final String? summary;
  final List<String> strengths;
  final List<String> weaknesses;
  final List<String> suggestions;
  final DateTime? createdAt;

  factory ResumeAnalysis.fromJson(Json j) {
    Json r = j;
    if (j['result'] is Map) r = {...Json.from(j['result'] as Map), ...j};
    final sugRaw = pick(r, ['suggestions']);
    final sugList = <String>[];
    if (sugRaw is List) {
      for (final item in sugRaw) {
        if (item is Map) {
          final m = Json.from(item);
          final cat = str(m, ['category', 'section']) ?? '';
          final orig = str(m, ['original_content', 'original']);
          final next = str(m, ['suggested_content', 'suggestion', 'message', 'description']);
          if (next != null) {
            sugList.add(cat.isNotEmpty ? '[$cat] $next${orig != null ? ' (← $orig)' : ''}' : next);
          }
        } else if (item != null && item.toString().isNotEmpty) {
          sugList.add(item.toString());
        }
      }
    }
    return ResumeAnalysis(
      id: str(j, ['id']) ?? '',
      score: percent(number(r, ['overall_score', 'ats_score'])),
      summary: str(r, ['summary']),
      strengths: strings(r, ['strengths_json', 'strengths']),
      weaknesses: strings(r, ['issues_json', 'issues']),
      suggestions: sugList.isNotEmpty ? sugList : strings(r, ['suggestions']),
      createdAt: date(j, ['created_at']),
    );
  }
}

class Consultation {
  Consultation({
    required this.id,
    required this.topic,
    required this.status,
    this.goal,
    this.consultantName,
    this.consultantId,
    this.createdAt,
  });
  final String id;
  final String topic;
  final String status; // PENDING, ASSIGNED, IN_PROGRESS, CLOSED…
  final String? goal;
  final String? consultantName;
  final String? consultantId;
  final DateTime? createdAt;

  bool get isClosed => const ['CLOSED', 'COMPLETED', 'CANCELLED'].contains(status);

  factory Consultation.fromJson(Json j) => Consultation(
        id: str(j, ['id']) ?? '',
        topic: str(j, ['subject', 'request_type']) ?? '—',
        status: (str(j, ['status']) ?? 'PENDING').toUpperCase(),
        goal: str(j, ['request_description']),
        consultantName: str(j, ['consultant_name']),
        consultantId: str(j, ['consultant_user_id']),
        createdAt: date(j, ['created_at']),
      );
}

class ConsultationMessage {
  ConsultationMessage({required this.id, required this.content, required this.senderId, this.senderRole, this.senderName, this.createdAt});
  final String id;
  final String content;
  final String senderId;
  final String? senderRole;
  final String? senderName;
  final DateTime? createdAt;

  factory ConsultationMessage.fromJson(Json j) => ConsultationMessage(
        id: str(j, ['id']) ?? '',
        content: str(j, ['content']) ?? '',
        senderId: str(j, ['sender_user_id']) ?? '',
        senderRole: str(j, ['role'])?.toUpperCase(),
        senderName: str(j, ['full_name']),
        createdAt: date(j, ['sent_at']),
      );
}

class SubscriptionInfo {
  SubscriptionInfo({required this.planName, this.tokenLimit, this.tokensUsed, this.expiresAt});
  final String planName;
  final int? tokenLimit;
  final int? tokensUsed;
  final DateTime? expiresAt;

  /// GET /subscriptions/me → { tier: {...}, quotas: [{feature_code, quota_value}], tokensUsedThisMonth, expires_at }.
  factory SubscriptionInfo.fromJson(Json j) {
    final quotas = maps(j, ['quotas']);
    final tokens = quotas.where((q) => q['feature_code'] == 'AI_TOTAL_TOKENS').firstOrNull;
    return SubscriptionInfo(
      planName: str(j, ['tier.display_name', 'tier.tier_code']) ?? 'FREE',
      tokenLimit: tokens == null ? null : number(tokens, ['quota_value'])?.round(),
      tokensUsed: number(j, ['tokensUsedThisMonth'])?.round(),
      expiresAt: date(j, ['expires_at', 'subscription.expires_at', 'tier.expires_at']),
    );
  }
}

/// GET /subscriptions/tiers: active plans with their monthly AI token quota.
class PlanTier {
  PlanTier({required this.id, required this.code, required this.name, required this.monthlyPrice, this.currency = 'VND', this.tokenQuota});
  final String id;
  final String code;
  final String name;
  final num monthlyPrice;
  final String currency;
  final int? tokenQuota;

  factory PlanTier.fromJson(Json j) {
    final tokens = maps(j, ['quotas']).where((q) => q['feature_code'] == 'AI_TOTAL_TOKENS').firstOrNull;
    final code = str(j, ['tier_code']) ?? '';
    return PlanTier(
      id: str(j, ['id']) ?? '',
      code: code,
      name: str(j, ['display_name']) ?? code,
      monthlyPrice: number(j, ['price_monthly']) ?? 0,
      currency: str(j, ['currency']) ?? 'VND',
      tokenQuota: tokens == null ? null : number(tokens, ['quota_value'])?.round(),
    );
  }
}

/// A personal notification (GET /notifications).
class AppNotification {
  AppNotification({required this.id, required this.title, required this.content, required this.isRead, this.type, this.referenceType, this.referenceId, this.createdAt});
  final String id;
  final String title;
  final String content;
  final bool isRead;
  final String? type;
  final String? referenceType;
  final String? referenceId;
  final DateTime? createdAt;

  factory AppNotification.fromJson(Json j) => AppNotification(
        id: str(j, ['id']) ?? '',
        title: str(j, ['title']) ?? '',
        content: str(j, ['content']) ?? '',
        isRead: flag(j, ['is_read']),
        type: str(j, ['type']),
        referenceType: str(j, ['reference_type'])?.toUpperCase(),
        referenceId: str(j, ['reference_id']),
        createdAt: date(j, ['created_at']),
      );
}

/// A signed-in device (refresh token still valid), GET /me/sessions.
class LoginSession {
  LoginSession({required this.id, this.createdAt, this.expiresAt});
  final String id;
  final DateTime? createdAt;
  final DateTime? expiresAt;

  factory LoginSession.fromJson(Json j) =>
      LoginSession(id: str(j, ['id']) ?? '', createdAt: date(j, ['created_at']), expiresAt: date(j, ['expires_at']));
}

class TicketMessage {
  TicketMessage({required this.id, required this.content, required this.senderId, this.senderName, this.createdAt});
  final String id;
  final String content;
  final String senderId;
  final String? senderName;
  final DateTime? createdAt;
}

/// Support ticket; the detail call also returns its `messages`.
class SupportTicket {
  SupportTicket({
    required this.id,
    required this.subject,
    required this.status,
    required this.ownerId,
    this.category,
    this.description,
    this.createdAt,
    this.messages = const [],
  });
  final String id;
  final String subject;
  final String status; // OPEN, IN_PROGRESS, RESOLVED, CLOSED
  final String ownerId;
  final String? category;
  final String? description;
  final DateTime? createdAt;
  final List<TicketMessage> messages;

  bool get isClosed => status == 'CLOSED' || status == 'RESOLVED';

  factory SupportTicket.fromJson(Json j) => SupportTicket(
        id: str(j, ['id']) ?? '',
        subject: str(j, ['subject']) ?? '—',
        status: (str(j, ['status']) ?? 'OPEN').toUpperCase(),
        ownerId: str(j, ['user_id']) ?? '',
        category: str(j, ['category']),
        description: str(j, ['description']),
        createdAt: date(j, ['created_at']),
        messages: maps(j, ['messages'])
            .map((m) => TicketMessage(
                  id: str(m, ['id']) ?? '',
                  content: str(m, ['content']) ?? '',
                  senderId: str(m, ['sender_user_id']) ?? '',
                  senderName: str(m, ['full_name']),
                  createdAt: date(m, ['created_at']),
                ))
            .toList(),
      );
}

class ChatSource {
  ChatSource({required this.label, this.url});
  final String label;
  final String? url;
}

class ChatMessage {
  ChatMessage({required this.id, required this.text, required this.fromUser, this.createdAt, this.sources = const []});
  final String id;
  final String text;
  final bool fromUser;
  final DateTime? createdAt;
  final List<ChatSource> sources;

  factory ChatMessage.fromJson(Json j, [List<Json> sources = const []]) => ChatMessage(
        id: str(j, ['id']) ?? '',
        text: str(j, ['message_text', 'content']) ?? '',
        fromUser: str(j, ['sender_type'])?.toUpperCase() == 'USER',
        createdAt: date(j, ['created_at']),
        sources: [...maps(j, ['sources']), ...sources]
            .where((s) => str(s, ['source_url', 'source_label']) != null)
            .map((s) => ChatSource(label: str(s, ['source_label', 'source_url'])!, url: str(s, ['source_url'])))
            .toList(),
      );
}

/// AI career assistant conversation (/assistant/conversations).
class ChatConversation {
  ChatConversation({required this.id, required this.title, required this.status, this.jobId, this.resumeId, this.updatedAt, this.messages = const []});
  final String id;
  final String title;
  final String status; // ACTIVE, ARCHIVED, CLOSED
  final String? jobId;
  final String? resumeId;
  final DateTime? updatedAt;
  final List<ChatMessage> messages;

  factory ChatConversation.fromJson(Json j) {
    final sources = maps(j, ['sources']);
    return ChatConversation(
      id: str(j, ['id']) ?? '',
      title: str(j, ['title']) ?? 'Trợ lý nghề nghiệp',
      status: (str(j, ['status']) ?? 'ACTIVE').toUpperCase(),
      jobId: str(j, ['related_job_id']),
      resumeId: str(j, ['related_resume_id']),
      updatedAt: date(j, ['last_message_at', 'updated_at', 'created_at']),
      messages: maps(j, ['messages'])
          .map((m) => ChatMessage.fromJson(m, sources.where((s) => s['message_id'] == m['id']).toList()))
          .toList(),
    );
  }
}

/// POST /jobs/{id}/ats: one CV scored against one job description.
class AtsResult {
  AtsResult({required this.score, this.strengths = const [], this.missingSkills = const [], this.suggestions = const [], this.createdAt});
  final int score;
  final List<String> strengths;
  final List<String> missingSkills;
  final List<String> suggestions;
  final DateTime? createdAt;

  factory AtsResult.fromJson(Json j) => AtsResult(
        score: percent(number(j, ['ats_score', 'ats_report.overall_score'])),
        strengths: strings(j, ['strengths_json', 'ats_report.strengths']),
        missingSkills: strings(j, ['missing_skills_json', 'ats_report.missing_skills']),
        suggestions: strings(j, ['improvement_suggestions_json', 'ats_report.suggestions']),
        createdAt: date(j, ['created_at']),
      );
}

class LearningResource {
  LearningResource({required this.title, this.url, this.provider});
  final String title;
  final String? url;
  final String? provider;
}

class RoadmapNode {
  RoadmapNode({required this.id, required this.skill, required this.status, this.description, this.hours, this.order = 0, this.resources = const []});
  final String id;
  final String skill;
  final String status; // not_started, in_progress, completed
  final String? description;
  final num? hours;
  final num order;
  final List<LearningResource> resources;
}

/// Learning roadmap for the skills a job needs (/roadmaps).
class Roadmap {
  Roadmap({required this.id, required this.title, required this.progress, this.jobId, this.totalHours, this.createdAt, this.outdated = false, this.nodes = const []});
  final String id;
  final String title;
  final int progress;
  final String? jobId;
  final num? totalHours;
  final DateTime? createdAt;
  final bool outdated;
  final List<RoadmapNode> nodes;

  factory Roadmap.fromJson(Json j) {
    final nodes = maps(j, ['nodes'])
        .map((n) {
          final status = str(n, ['status'])?.toLowerCase();
          return RoadmapNode(
            id: str(n, ['id']) ?? '',
            skill: str(n, ['skill_name']) ?? '—',
            status: status == 'in_progress' || status == 'completed' ? status! : 'not_started',
            description: str(n, ['description']),
            hours: number(n, ['estimated_hours']),
            order: number(n, ['sequence_order']) ?? 0,
            resources: maps(n, ['resources'])
                .map((r) {
                  final snap = r['resource_snapshot'] is Map ? Json.from(r['resource_snapshot'] as Map) : r;
                  return LearningResource(
                    title: str(snap, ['title', 'course_title', 'source_label', 'url']) ??
                        str(r, ['title', 'course_title', 'source_label', 'url']) ??
                        '—',
                    url: str(snap, ['url', 'source_url', 'course_url']) ?? str(r, ['url', 'source_url', 'course_url']),
                    provider: str(snap, ['provider', 'platform']) ?? str(r, ['provider', 'platform']),
                  );
                })
                .toList(),
          );
        })
        .toList()
      ..sort((a, b) => a.order.compareTo(b.order));
    return Roadmap(
      id: str(j, ['id']) ?? '',
      title: str(j, ['title']) ?? 'Lộ trình học',
      progress: (number(j, ['progress_percent']) ?? 0).round().clamp(0, 100),
      jobId: str(j, ['market_job_id']),
      totalHours: number(j, ['estimated_total_hours']),
      createdAt: date(j, ['created_at']),
      outdated: flag(j, ['is_outdated']),
      nodes: nodes,
    );
  }
}

// =========================================================================
// Extended Web-Parity Models (Consultations, Bookings, Wallet, Assessments, AI Tasks, Usage)
// =========================================================================

class ResumeTemplate {
  ResumeTemplate({required this.id, required this.name, this.language = 'vi', this.allowedTierCodes = const []});
  final String id;
  final String name;
  final String language;
  final List<String> allowedTierCodes;

  factory ResumeTemplate.fromJson(Json j) => ResumeTemplate(
        id: str(j, ['id']) ?? '',
        name: str(j, ['name', 'title']) ?? 'Template',
        language: str(j, ['language']) ?? 'vi',
        allowedTierCodes: strings(j, ['allowed_tier_codes']),
      );
}

class ProfileAlignmentItem {
  ProfileAlignmentItem({required this.criterion, required this.status, this.detail});
  final String criterion;
  final String status;
  final String? detail;
}

class ProfileAlignment {
  ProfileAlignment({required this.id, this.overallStatus, this.summary, this.isStale = false, this.items = const [], this.createdAt});
  final String id;
  final String? overallStatus;
  final String? summary;
  final bool isStale;
  final List<ProfileAlignmentItem> items;
  final DateTime? createdAt;

  factory ProfileAlignment.fromJson(Json j) {
    final norm = pick(j, ['normalized_json', 'result_json', 'alignment']) is Map
        ? Json.from(pick(j, ['normalized_json', 'result_json', 'alignment']) as Map)
        : j;
    final critList = maps(norm, ['criteria', 'items']).map((c) => ProfileAlignmentItem(
          criterion: str(c, ['criterion', 'label', 'key']) ?? '—',
          status: (str(c, ['status']) ?? 'UNKNOWN').toUpperCase(),
          detail: str(c, ['explanation', 'detail', 'message']),
        ));
    return ProfileAlignment(
      id: str(j, ['id']) ?? '',
      overallStatus: str(norm, ['overall_status', 'status']),
      summary: str(norm, ['summary', 'overall_summary']),
      isStale: flag(j, ['is_stale']),
      items: critList.toList(),
      createdAt: date(j, ['created_at']),
    );
  }
}

class ConsultationServicePack {
  ConsultationServicePack({required this.id, required this.code, required this.name, required this.price, required this.sessionsCount, this.durationMinutes = 60, this.deliveryMode = 'LIVE'});
  final String id;
  final String code;
  final String name;
  final num price;
  final int sessionsCount;
  final int durationMinutes;
  final String deliveryMode;

  factory ConsultationServicePack.fromJson(Json j) => ConsultationServicePack(
        id: str(j, ['id']) ?? '',
        code: str(j, ['service_code', 'code']) ?? '',
        name: str(j, ['display_name', 'name']) ?? 'Gói tư vấn',
        price: number(j, ['price_vnd', 'price']) ?? 0,
        sessionsCount: (number(j, ['sessions_count']) ?? 1).round(),
        durationMinutes: (number(j, ['duration_minutes']) ?? 60).round(),
        deliveryMode: (str(j, ['delivery_mode']) ?? 'LIVE').toUpperCase(),
      );
}

class ConsultationOrder {
  ConsultationOrder({required this.id, required this.serviceName, required this.status, required this.sessionsTotal, required this.sessionsRemaining, this.paymentOrderId, this.amount = 0, this.createdAt});
  final String id;
  final String serviceName;
  final String status; // PENDING_PAYMENT, PAID, CANCELLED
  final int sessionsTotal;
  final int sessionsRemaining;
  final String? paymentOrderId;
  final num amount;
  final DateTime? createdAt;

  factory ConsultationOrder.fromJson(Json j) => ConsultationOrder(
        id: str(j, ['id']) ?? '',
        serviceName: str(j, ['service_name', 'service.display_name', 'service_code']) ?? 'Gói tư vấn',
        status: (str(j, ['status']) ?? 'PENDING_PAYMENT').toUpperCase(),
        sessionsTotal: (number(j, ['sessions_total']) ?? 1).round(),
        sessionsRemaining: (number(j, ['sessions_remaining']) ?? 0).round(),
        paymentOrderId: str(j, ['payment_order_id']),
        amount: number(j, ['amount_vnd', 'total_amount', 'price']) ?? 0,
        createdAt: date(j, ['created_at']),
      );
}

class ConsultantSummary {
  ConsultantSummary({required this.id, required this.fullName, this.bio, this.targetRoles = const [], this.avgRating, this.ratingCount = 0});
  final String id;
  final String fullName;
  final String? bio;
  final List<String> targetRoles;
  final num? avgRating;
  final int ratingCount;

  factory ConsultantSummary.fromJson(Json j) => ConsultantSummary(
        id: str(j, ['user_id', 'id']) ?? '',
        fullName: str(j, ['full_name', 'name']) ?? 'Career Consultant',
        bio: str(j, ['bio']),
        targetRoles: strings(j, ['target_roles']),
        avgRating: number(j, ['average_rating', 'avg_rating']),
        ratingCount: (number(j, ['rating_count', 'reviews_count']) ?? 0).round(),
      );
}

class ShiftSlot {
  ShiftSlot({required this.startsAt, required this.endsAt, this.available = true});
  final DateTime startsAt;
  final DateTime endsAt;
  final bool available;

  factory ShiftSlot.fromJson(Json j) => ShiftSlot(
        startsAt: date(j, ['starts_at', 'start_at', 'start']) ?? DateTime.now(),
        endsAt: date(j, ['ends_at', 'end_at', 'end']) ?? DateTime.now().add(const Duration(minutes: 60)),
        available: pick(j, ['available']) != false,
      );
}

class ConsultationBooking {
  ConsultationBooking({
    required this.id,
    required this.status,
    required this.startsAt,
    required this.endsAt,
    this.threadId,
    this.consultantName,
    this.consultantId,
    this.subject,
    this.meetingStatus,
    this.meetingUrl,
    this.calendarEventUrl,
    this.ratingScore,
    this.ratingComment,
  });
  final String id;
  final String status; // PENDING, ACCEPTED, DECLINED, CANCELLED, COMPLETED
  final DateTime startsAt;
  final DateTime endsAt;
  final String? threadId;
  final String? consultantName;
  final String? consultantId;
  final String? subject;
  final String? meetingStatus;
  final String? meetingUrl;
  final String? calendarEventUrl;
  final int? ratingScore;
  final String? ratingComment;

  factory ConsultationBooking.fromJson(Json j) => ConsultationBooking(
        id: str(j, ['id']) ?? '',
        status: (str(j, ['status']) ?? 'PENDING').toUpperCase(),
        startsAt: date(j, ['starts_at']) ?? DateTime.now(),
        endsAt: date(j, ['ends_at']) ?? DateTime.now(),
        threadId: str(j, ['thread_id']),
        consultantName: str(j, ['consultant_name']),
        consultantId: str(j, ['consultant_user_id']),
        subject: str(j, ['subject', 'candidate_note']),
        meetingStatus: str(j, ['meeting_status'])?.toUpperCase(),
        meetingUrl: str(j, ['meeting_url']),
        calendarEventUrl: str(j, ['calendar_event_url']),
        ratingScore: number(j, ['rating.rating', 'rating_score'])?.round(),
        ratingComment: str(j, ['rating.comment', 'rating_comment']),
      );
}

class ConsultationAdvice {
  ConsultationAdvice({required this.status, this.cvSummary, this.careerDirection, this.salaryStrategy, this.interviewPrep, this.applicationStrategy, this.publishedAt});
  final String status;
  final String? cvSummary;
  final String? careerDirection;
  final String? salaryStrategy;
  final String? interviewPrep;
  final String? applicationStrategy;
  final DateTime? publishedAt;

  factory ConsultationAdvice.fromJson(Json j) {
    final a = pick(j, ['advice_json', 'advice']) is Map ? Json.from(pick(j, ['advice_json', 'advice']) as Map) : j;
    return ConsultationAdvice(
      status: (str(j, ['status']) ?? 'PUBLISHED').toUpperCase(),
      cvSummary: str(a, ['cv_advice.summary', 'cvSummary', 'cv_advice']),
      careerDirection: str(a, ['career_positioning.summary', 'careerDirection', 'career_direction']),
      salaryStrategy: str(a, ['salary_strategy.summary', 'salaryStrategy', 'salary_strategy']),
      interviewPrep: str(a, ['interview_preparation.summary', 'interviewPrep', 'interview_preparation']),
      applicationStrategy: str(a, ['application_strategy.summary', 'applicationStrategy', 'application_strategy']),
      publishedAt: date(j, ['published_at']),
    );
  }
}

class TokenPack {
  TokenPack({required this.id, required this.code, required this.name, required this.price, required this.tokenAmount});
  final String id;
  final String code;
  final String name;
  final num price;
  final int tokenAmount;

  factory TokenPack.fromJson(Json j) => TokenPack(
        id: str(j, ['id']) ?? '',
        code: str(j, ['tier_code', 'code']) ?? '',
        name: str(j, ['display_name', 'name']) ?? 'Token Pack',
        price: number(j, ['price_monthly', 'price']) ?? 0,
        tokenAmount: (number(j, ['token_amount']) ?? 0).round(),
      );
}

class TokenWallet {
  TokenWallet({required this.balance});
  final int balance;

  factory TokenWallet.fromJson(Json j) => TokenWallet(
        balance: (number(j, ['balance', 'wallet_balance']) ?? 0).round(),
      );
}

class PaymentOrder {
  PaymentOrder({required this.id, required this.productType, required this.status, required this.amount, this.createdAt});
  final String id;
  final String productType;
  final String status;
  final num amount;
  final DateTime? createdAt;

  factory PaymentOrder.fromJson(Json j) => PaymentOrder(
        id: str(j, ['id']) ?? '',
        productType: (str(j, ['product_type']) ?? 'SUBSCRIPTION').toUpperCase(),
        status: (str(j, ['status']) ?? 'PENDING').toUpperCase(),
        amount: number(j, ['amount', 'total_amount']) ?? 0,
        createdAt: date(j, ['created_at']),
      );
}

class AiUsageLog {
  AiUsageLog({required this.id, required this.featureCode, required this.model, required this.totalTokens, required this.status, this.latencyMs, this.createdAt});
  final String id;
  final String featureCode;
  final String model;
  final int totalTokens;
  final String status;
  final int? latencyMs;
  final DateTime? createdAt;

  factory AiUsageLog.fromJson(Json j) => AiUsageLog(
        id: str(j, ['id']) ?? '',
        featureCode: str(j, ['feature_code']) ?? '—',
        model: str(j, ['model']) ?? '—',
        totalTokens: (number(j, ['total_tokens']) ?? 0).round(),
        status: (str(j, ['status']) ?? 'SUCCESS').toUpperCase(),
        latencyMs: number(j, ['latency_ms'])?.round(),
        createdAt: date(j, ['created_at']),
      );
}

class AssessmentQuestion {
  AssessmentQuestion({required this.id, required this.prompt, required this.options, this.selectedOption, this.correctOption, this.explanation, this.skillName});
  final String id;
  final String prompt;
  final Map<String, String> options;
  final String? selectedOption;
  final String? correctOption;
  final String? explanation;
  final String? skillName;

  factory AssessmentQuestion.fromJson(Json j) {
    final opts = <String, String>{};
    final rawOpts = pick(j, ['options_json', 'options']);
    if (rawOpts is Map) {
      rawOpts.forEach((k, v) {
        if (v != null) opts[k.toString()] = v.toString();
      });
    }
    return AssessmentQuestion(
      id: str(j, ['id']) ?? '',
      prompt: str(j, ['question_text', 'prompt']) ?? '',
      options: opts,
      selectedOption: str(j, ['selected_option']),
      correctOption: str(j, ['correct_option']),
      explanation: str(j, ['explanation']),
      skillName: str(j, ['skill_name']),
    );
  }
}

class AssessmentSession {
  AssessmentSession({required this.id, required this.status, this.title, this.score, this.timeLimitSeconds = 900, this.questions = const [], this.createdAt});
  final String id;
  final String status; // in_progress, completed
  final String? title;
  final int? score;
  final int timeLimitSeconds;
  final List<AssessmentQuestion> questions;
  final DateTime? createdAt;

  factory AssessmentSession.fromJson(Json j) => AssessmentSession(
        id: str(j, ['id']) ?? '',
        status: (str(j, ['status']) ?? 'in_progress').toLowerCase(),
        title: str(j, ['target_job_title', 'title']) ?? 'Skill Assessment',
        score: number(j, ['overall_score', 'score'])?.round(),
        timeLimitSeconds: (number(j, ['time_limit_seconds']) ?? 900).round(),
        questions: maps(j, ['questions']).map(AssessmentQuestion.fromJson).toList(),
        createdAt: date(j, ['created_at']),
      );
}

class AiTaskItem {
  AiTaskItem({required this.id, required this.kind, required this.status, this.resultId, this.errorMessage});
  final String id;
  final String kind;
  final String status; // QUEUED, RUNNING, SUCCEEDED, FAILED, CANCELLED
  final String? resultId;
  final String? errorMessage;

  factory AiTaskItem.fromJson(Json j) => AiTaskItem(
        id: str(j, ['id']) ?? '',
        kind: (str(j, ['kind', 'task_type']) ?? 'AI').toUpperCase(),
        status: (str(j, ['status']) ?? 'QUEUED').toUpperCase(),
        resultId: str(j, ['assessment_id', 'roadmap_id', 'result_id']),
        errorMessage: str(j, ['error_message']),
      );
}

class SystemAnnouncement {
  SystemAnnouncement({required this.id, required this.title, required this.content, this.publishedAt});
  final String id;
  final String title;
  final String content;
  final DateTime? publishedAt;

  factory SystemAnnouncement.fromJson(Json j) => SystemAnnouncement(
        id: str(j, ['id']) ?? '',
        title: str(j, ['title']) ?? 'Thông báo',
        content: str(j, ['content']) ?? '',
        publishedAt: date(j, ['publish_at', 'published_at', 'created_at']),
      );
}
