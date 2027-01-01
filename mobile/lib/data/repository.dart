import 'dart:convert';

import 'package:dio/dio.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../core/api_client.dart';
import '../core/i18n.dart';
import '../core/json.dart';
import 'models.dart';

/// AI calls: wait a little longer than the backend so its own error arrives.
const aiTimeout = Duration(minutes: 10);

String get apiLanguage => AppLanguage.vi.value ? 'vi' : 'en';

/// Every candidate call to the backend. Paths, bodies and follow-up calls are
/// the ones the web candidate pages use.
class CandidateRepository {
  CandidateRepository(this.api);
  final ApiClient api;

  // ---- Account ----

  /// PUT /me replaces every field, so the values to keep are sent again.
  Future<void> updateMe(AppUser user, {String? fullName, String? githubUrl, String? language, String? dateOfBirth, String? phone, String? contactEmail}) => api.put('/me', data: {
        'fullName': fullName?.trim() ?? user.name,
        'dateOfBirth': ?dateOfBirth,
        'phone': ?phone,
        'contactEmail': ?contactEmail,
        'githubUrl': githubUrl == null ? user.githubUrl : (githubUrl.trim().isEmpty ? null : githubUrl.trim()),
        'avatarUrl': user.avatarUrl,
        'preferredLanguage': language ?? user.preferredLanguage ?? 'vi',
      });

  /// The backend then ends every session, this one included.
  Future<void> changePassword(String current, String next) =>
      api.put('/me/password', data: {'currentPassword': current, 'newPassword': next});

  Future<List<LoginSession>> sessions() async => asList(await api.get('/me/sessions')).map(LoginSession.fromJson).toList();
  Future<void> revokeSession(String id) => api.delete('/me/sessions/$id');
  Future<void> deleteAccount() => api.delete('/me');

  // ---- Career profile ----

  Future<CareerProfile> careerProfile(String userName) async =>
      CareerProfile.fromJson(asMap(await api.get('/me/career-profile')), userName: userName);

  Future<List<SkillOption>> skillsCatalog() async => asList(await api.get('/skills')).map(SkillOption.fromJson).toList();

  /// PUT replaces the whole profile, so the edits are merged into the latest row.
  Future<void> saveCareerProfile({
    required String name,
    String? dateOfBirth,
    required String headline,
    required String phone,
    required String bio,
    required String location,
    required String targetPosition,
    required String experienceLevel,
    required String employmentType,
    required num? expectedSalary,
    required String salaryCurrency,
    required String careerGoal,
    required List<String> skills,
    Map<String, int>? levels,
  }) async {
    final (rowBody, catalogBody) = await (api.get('/me/career-profile'), api.get('/skills')).wait;
    await api.put('/me/career-profile', data: careerProfileBody(
      asMap(rowBody),
      asList(catalogBody).map(SkillOption.fromJson).toList(),
      name: name, dateOfBirth: dateOfBirth, headline: headline, phone: phone, bio: bio, location: location, targetPosition: targetPosition,
      experienceLevel: experienceLevel, employmentType: employmentType, expectedSalary: expectedSalary,
      salaryCurrency: salaryCurrency, careerGoal: careerGoal, skills: skills, levels: levels,
    ));
  }

  // ---- Jobs ----

  /// The full list, like the web Jobs page; search and filters run on the device.
  Future<List<Job>> allJobs() async {
    const size = 100;
    final rows = <String, Json>{};
    for (var offset = 0;; offset += size) {
      final page = asList(await api.get('/jobs', query: {'q': '', 'location': '', 'limit': size, 'offset': offset}));
      for (final row in page) {
        rows[row['id'].toString()] = row;
      }
      if (page.length < size) break;
    }
    return rows.values.map(Job.fromJson).toList();
  }

  Future<Job> job(String id) async => Job.fromJson(asMap(await api.get('/jobs/$id')));

  Future<List<Job>> savedJobs() async =>
      asList(await api.get('/saved-jobs', query: {'limit': 100, 'offset': 0})).map(Job.fromJson).toList();
  Future<Set<String>> savedJobIds() async =>
      asList(await api.get('/saved-jobs/ids')).map((r) => str(r, ['job_id'])).whereType<String>().toSet();
  Future<void> saveJob(String id) => api.put('/jobs/$id/saved');
  Future<void> unsaveJob(String id) => api.delete('/jobs/$id/saved');

  /// Records the visit and returns the recruiter's page.
  Future<String> externalApply(String jobId, {String? resumeId}) async =>
      str(asMap(await api.post('/jobs/$jobId/external-apply', data: resumeId == null ? null : {'resumeId': resumeId})), ['target_url']) ?? '';

  // ---- Matching ----

  Future<Json> _match(String basis, {String? resumeId, String? jobId}) async => asMap(await api.post('/matching', data: {
        'basis': basis,
        if (basis == 'SELECTED_CV') 'resumeIds': [resumeId],
        'limit': jobId == null ? 10 : 1,
        'mode': jobId == null ? 'RECOMMENDATION' : 'DETAILED',
        'jobId': ?jobId,
      }, timeout: aiTimeout));

  /// From one CV, or from the career profile when [resumeId] is null.
  Future<Recommendations> recommend(String? resumeId) async {
    final basis = resumeId == null ? 'CAREER_PROFILE' : 'SELECTED_CV';
    return Recommendations.fromJson(await _match(basis, resumeId: resumeId), basis);
  }

  /// Home screen: every confirmed CV first, the career profile when that gives nothing.
  Future<Recommendations> recommendAuto() async {
    Recommendations? fromCvs;
    try {
      fromCvs = Recommendations.fromJson(await _match('ALL_CVS'), 'ALL_CVS');
      if (fromCvs.jobs.isNotEmpty) return fromCvs;
    } on ApiException catch (e) {
      if (!_inputMissing(e, r'At least one confirmed CV is required|ALL_CVS supports at most 100 confirmed resumes|Confirm CV data before matching')) rethrow;
    }
    try {
      return Recommendations.fromJson(await _match('CAREER_PROFILE'), 'CAREER_PROFILE');
    } on ApiException catch (e) {
      if (!_inputMissing(e, r'Complete your career profile first|Set expectedSalary in your career profile|Set a positive monthly expectedSalary')) rethrow;
      if (fromCvs != null) return fromCvs;
      throw ApiException(
        tr('Thêm và xác nhận một CV, hoặc hoàn thiện hồ sơ nghề nghiệp để nhận gợi ý việc làm.',
            'Add and confirm a CV, or complete your career profile, to get job suggestions.'),
        status: e.status,
      );
    }
  }

  bool _inputMissing(ApiException e, String pattern) =>
      (e.status == 400 || e.status == 409) && RegExp(pattern, caseSensitive: false).hasMatch(e.detail ?? e.message);

  Future<JobMatch> jobMatch(String jobId, String? resumeId) async {
    final run = await _match(resumeId == null ? 'CAREER_PROFILE' : 'SELECTED_CV', resumeId: resumeId, jobId: jobId);
    final row = maps(run, ['results']).where((r) => r['market_job_id'] == jobId).firstOrNull;
    if (row == null) throw ApiException(tr('Chưa có kết quả phù hợp cho việc làm này.', 'No match result for this job yet.'));
    return JobMatch.fromJson(row);
  }

  Future<void> rateMatch(String resultId, bool like) =>
      api.put('/matching/results/$resultId/feedback', data: {'feedbackType': like ? 'LIKE' : 'DISLIKE'});

  // ---- Career tools for one job ----

  Future<AtsResult> ats(String jobId, String resumeId) async =>
      AtsResult.fromJson(asMap(await api.post('/jobs/$jobId/ats', data: {'resumeId': resumeId}, timeout: aiTimeout)));

  /// ATS fit of a CV against a JD the candidate pasted (not a posting on the platform).
  Future<AtsResult> pastedAts(String resumeId, String jdText) async =>
      AtsResult.fromJson(asMap(await api.post('/jobs/pasted/ats', data: {'resumeId': resumeId, 'jdText': jdText}, timeout: aiTimeout)));

  Future<SalaryEstimate> estimateJobSalary(String jobId) async =>
      SalaryEstimate.fromJson(asMap(await api.post('/jobs/$jobId/salary-estimation', timeout: aiTimeout)));

  Future<SalaryEstimate> estimateSalary({required String title, String? location}) async =>
      SalaryEstimate.fromJson(asMap(await api.post('/salary-estimations', data: {
        'targetJobTitle': title.trim(),
        if (location != null && location.trim().isNotEmpty) 'location': location.trim(),
        'currency': 'VND',
        'language': apiLanguage,
      }, timeout: aiTimeout)));

  /// AI writes a new CV aimed at the job from an existing one; returns its id.
  Future<String> createTargetedResume(Job job, String sourceId) async {
    final source = asMap(await api.get('/resumes/$sourceId'));
    final created = asMap(await api.post('/jobs/${job.id}/resume-draft', data: {
      'language': str(source, ['language']) ?? 'vi',
      'structured_data': asMap(source['structured_data']),
      'raw_content': ?str(source, ['raw_content']),
      'template_id': ?str(source, ['template_id']),
      'title': 'CV - ${job.title}',
    }, timeout: aiTimeout));
    return str(created, ['id']) ?? '';
  }

  // ---- Application letters ----

  static const _localDraftsKey = 'ccv_own_application_drafts';

  Future<List<ApplicationDraft>> _localDrafts(String userId) async {
    final raw = (await SharedPreferences.getInstance()).getString('$_localDraftsKey:$userId');
    return raw == null ? [] : asList(jsonDecode(raw)).map(ApplicationDraft.fromJson).toList();
  }

  Future<void> _writeLocalDrafts(String userId, List<ApplicationDraft> drafts) async =>
      (await SharedPreferences.getInstance())
          .setString('$_localDraftsKey:$userId', jsonEncode([for (final d in drafts.take(200)) d.toLocalJson()]));

  Future<List<ApplicationDraft>> applicationDrafts(String userId, {String? jobId}) async {
    final remote = asList(await api.get('/application-drafts', query: {'jobId': ?jobId})).map(ApplicationDraft.fromJson);
    final local = (await _localDrafts(userId)).where((d) => jobId == null || d.jobId == jobId);
    return [...local, ...remote]..sort((a, b) => (b.updatedAt ?? DateTime(0)).compareTo(a.updatedAt ?? DateTime(0)));
  }

  Future<List<ApplicationDraft>> generateApplicationDrafts(String jobId, String resumeId, String language) async =>
      asList(await api.post('/jobs/$jobId/application-drafts', data: {'resumeId': resumeId, 'language': language}, timeout: aiTimeout))
          .map(ApplicationDraft.fromJson)
          .toList();

  Future<void> saveApplicationDraft(String userId, ApplicationDraft draft) async {
    if (!draft.isLocal) {
      await api.patch('/application-drafts/${draft.id}', data: {'content': draft.content});
      return;
    }
    final others = (await _localDrafts(userId)).where((d) => d.id != draft.id);
    await _writeLocalDrafts(userId, [draft, ...others]);
  }

  Future<void> deleteLocalDraft(String userId, String id) async =>
      _writeLocalDrafts(userId, (await _localDrafts(userId)).where((d) => d.id != id).toList());

  /// AI feedback on a letter, through a conversation that is removed afterwards.
  Future<String> reviewApplication(String text, String language) async {
    if (text.length > 8000) {
      throw ApiException(tr('Bản nháp quá dài để đánh giá trong một lần.', 'The draft is too long to review in one request.'));
    }
    final conversation = await createConversation(title: tr('Đánh giá thư ứng tuyển', 'Review application draft'));
    try {
      final reply = asMap(await api.post('/assistant/conversations/${conversation.id}/messages',
          data: {'message': text, 'retrieve': false, 'language': language, 'applicationReview': true}, timeout: aiTimeout));
      return str(reply, ['message_text']) ?? (throw ApiException(tr('AI chưa trả về nhận xét. Hãy thử lại.', 'AI returned no feedback. Try again.')));
    } finally {
      await deleteConversation(conversation.id).catchError((_) {});
    }
  }

  // ---- CV ----

  Future<List<Resume>> resumes() async => asList(await api.get('/resumes')).map(Resume.fromJson).toList();
  Future<Resume> resume(String id) async => Resume.fromJson(asMap(await api.get('/resumes/$id')));

  /// Every template with whether the current plan may use it (can_use, requires_paid_plan).
  Future<List<ResumeTemplate>> resumeTemplates() async =>
      asList(await api.get('/resumes/templates/access')).map(ResumeTemplate.fromJson).where((t) => t.html.isNotEmpty).toList();

  /// Templates ranked for a job (career category and title), with plan access.
  Future<List<ResumeTemplate>> templatesForJob(String jobId) async =>
      asList(await api.get('/resumes/generation/template-recommendations', query: {'jobId': jobId})).map(ResumeTemplate.fromJson).toList();

  /// A server-rendered template filled with the backend's sample content.
  Future<String> templateSample(String id, {String? language}) async =>
      str(asMap(await api.get('/resumes/templates/$id/sample-preview', query: {'language': ?language})), ['html']) ?? '';

  /// A server-rendered template filled with [cv] (unsaved edits included).
  Future<String> templatePreview(String id, Resume cv) async => str(asMap(await api.post('/resumes/templates/$id/preview', data: {
        'language': cv.language,
        'structuredData': cv.toWriteJson()['structured_data'],
      })), ['html']) ?? '';

  /// A saved CV drawn with its own template.
  Future<String> resumePreview(String id) async => str(asMap(await api.get('/resumes/$id/preview')), ['html']) ?? '';

  // ---- Word / PowerPoint documents ----

  Future<DocumentFields> documentFields(String templateId) async =>
      DocumentFields.fromJson(asMap(await api.get('/resumes/templates/$templateId/document-fields')));

  /// The template's own Word/PowerPoint file filled with sample content.
  Future<List<int>> documentSample(String templateId, String language) =>
      api.getBytes('/resumes/templates/$templateId/document-sample', query: {'language': language}, accept: '*/*');

  /// The template's Word/PowerPoint file filled with [cv].
  Future<List<int>> documentPreview(String templateId, Resume cv) => api.postBytes('/resumes/templates/$templateId/word-preview',
      data: {'language': cv.language, 'structuredData': cv.toWriteJson()['structured_data']}, timeout: const Duration(minutes: 2));

  /// The CV's own document (DOCX or PPTX), as last saved.
  Future<List<int>> resumeDocument(String id) => api.getBytes('/resumes/$id/word', accept: '*/*');

  /// Replaces the CV's document with an edited copy; the format must stay the same (DOCX stays DOCX).
  Future<void> saveResumeDocument(String id, List<int> bytes, String fileName) => api.put('/resumes/$id/word',
      data: FormData.fromMap({'file': MultipartFile.fromBytes(bytes, filename: fileName, contentType: _mime(fileName))}),
      timeout: const Duration(minutes: 2));

  /// The text fields the backend read back from the CV's document.
  Future<Resume> resumeDocumentFields(String id) async => Resume.fromJson(asMap(await api.get('/resumes/$id/word-review')));

  Future<SlideImage> powerPointSlide(List<int> pptx, int slide) async => SlideImage.fromJson(asMap(await api.post(
        '/resumes/powerpoint/preview?slide=$slide',
        data: FormData.fromMap({'file': MultipartFile.fromBytes(pptx, filename: 'cv.pptx', contentType: _mime('cv.pptx'))}),
        timeout: const Duration(minutes: 2),
      )));

  // ---- CV from a JD ----

  /// Text of a JD file (PDF or DOCX).
  Future<String> extractJd(List<int> bytes, String fileName) async => str(asMap(await api.post('/resumes/generation/extract',
      data: FormData.fromMap({'file': MultipartFile.fromBytes(bytes, filename: fileName, contentType: _mime(fileName))}))), ['jd_text']) ?? '';

  Future<CvGeneration> prepareGeneration({String? jobId, String? jdText, required String language, String? position}) async =>
      CvGeneration.fromJson(asMap(await api.post('/resumes/generation/prepare', data: {
        'jobId': ?jobId,
        'jdText': ?jdText,
        'language': language,
        'position': ?position,
      })));

  Future<CvGeneration> generation(String id) async => CvGeneration.fromJson(asMap(await api.get('/resumes/generation/$id')));

  Future<CvGeneration> chooseGenerationTemplate(String id, String templateId) async =>
      CvGeneration.fromJson(asMap(await api.put('/resumes/generation/$id/template', data: {'templateId': templateId})));

  /// The facts the CV will be built from (career profile), and what is still missing.
  Future<(Resume, List<String>)> generationCandidate(String id) async {
    final row = asMap(await api.get('/resumes/generation/$id/candidate'));
    return (Resume.fromJson(row), strings(row, ['missing_fields', 'missing_identity']));
  }

  /// AI writes the CV for the JD from [cv]; returns the saved draft.
  Future<Resume> generateResume(String id, Resume cv, {bool regenerate = false}) async =>
      Resume.fromJson(asMap(await api.post('/resumes/generation/$id/generate', data: {...cv.toWriteJson(), 'regenerate': regenerate}, timeout: aiTimeout)));

  /// Skills of a pasted JD with the level each needs (AI).
  Future<Map<String, int?>> jdSkillLevels(String jdText) async {
    final body = asMap(await api.post('/assessments/skill-proficiency', data: {'jdText': jdText}, timeout: const Duration(minutes: 3)));
    return {
      for (final r in maps(body, ['results']))
        ?str(r, ['skill_name']): r['status'] == 'ASSESSED' && r['required_level'] is num ? (r['required_level'] as num).round().clamp(0, 4) : null,
    };
  }

  /// The backend reads the file with AI and returns a CV waiting for review.
  Future<Resume> uploadResume({required List<int> bytes, required String fileName, required String language}) async =>
      Resume.fromJson(asMap(await api.post('/resumes/upload',
          data: FormData.fromMap({'file': MultipartFile.fromBytes(bytes, filename: fileName, contentType: _mime(fileName)), 'language': language}),
          timeout: aiTimeout)));

  static DioMediaType? _mime(String fileName) => switch (fileName.split('.').last.toLowerCase()) {
        'pdf' => DioMediaType('application', 'pdf'),
        'docx' => DioMediaType('application', 'vnd.openxmlformats-officedocument.wordprocessingml.document'),
        'pptx' => DioMediaType('application', 'vnd.openxmlformats-officedocument.presentationml.presentation'),
        'txt' => DioMediaType('text', 'plain'),
        'png' => DioMediaType('image', 'png'),
        'jpg' || 'jpeg' => DioMediaType('image', 'jpeg'),
        _ => null,
      };

  /// Creates or updates a CV. Unless it is a draft it is confirmed at once,
  /// because the backend asks for confirmation after every content change.
  Future<Resume> saveResume(Resume cv, {bool draft = false}) async {
    final body = cv.toWriteJson();
    final saved = Resume.fromJson(asMap(cv.id.isEmpty ? await api.post('/resumes', data: body) : await api.patch('/resumes/${cv.id}', data: body)));
    return draft ? saved : confirmResume(saved.id.isEmpty ? cv.id : saved.id);
  }

  Future<Resume> confirmResume(String id) async => Resume.fromJson(asMap(await api.post('/resumes/$id/confirm')));
  Future<void> setPrimary(String id) => api.post('/resumes/$id/primary');
  Future<void> deleteResume(String id) => api.delete('/resumes/$id');
  Future<List<int>> downloadResumePdf(String id) => api.getBytes('/resumes/$id/download');

  /// The newest report, or null when the CV was never analysed.
  Future<ResumeAnalysis?> latestAnalysis(String resumeId) async {
    final list = asList(await api.get('/resumes/$resumeId/analyses'));
    if (list.isEmpty) return null;
    final detail = asMap(await api.get('/resumes/$resumeId/analyses/${list.first['id']}'));
    return detail['language_valid'] == false ? null : ResumeAnalysis.fromJson(detail);
  }

  Future<ResumeAnalysis> analyse(String resumeId) async =>
      ResumeAnalysis.fromJson(asMap(await api.post('/resumes/$resumeId/analyses', timeout: aiTimeout)));

  Future<ProfileAlignment?> latestAlignment(String resumeId) async {
    final list = asList(await api.get('/resumes/$resumeId/profile-alignments', query: {'limit': 1}));
    return list.isEmpty ? null : ProfileAlignment.fromJson(list.first);
  }

  Future<ProfileAlignment> runAlignment(String resumeId) async =>
      ProfileAlignment.fromJson(asMap(await api.post('/resumes/$resumeId/profile-alignments', timeout: aiTimeout)));

  /// AI wording for one CV box ([field]: summary, experience or project).
  Future<String> suggestCvText({
    required String field,
    required String language,
    String? resumeId,
    String? position,
    List<String> skills = const [],
    String? title,
    String? subtitle,
    String? current,
    String? background,
  }) async {
    final body = asMap(await api.post('/resumes/AI-support', data: {
      'question': [field],
      'is_urgent': false,
      'resumeId': ?resumeId,
      'language': language,
      'field': field,
      'currentText': ?current,
      'position': ?position,
      'skills': skills.take(30).toList(),
      'title': ?title,
      'subtitle': ?subtitle,
      'background': ?background,
    }, timeout: aiTimeout));
    // `answer` is the assistant's note about the change; the text for the CV is in suggestions[].suggested_content.
    final suggested = maps(body, ['suggestions']).map((s) => str(s, ['suggested_content'])?.trim()).whereType<String>().where((s) => s.isNotEmpty).firstOrNull;
    final text = cleanSuggestion(suggested ?? str(body, ['answer']) ?? '', field);
    if (text.isEmpty) throw ApiException(tr('Trợ lý chưa trả về gợi ý nào.', 'The assistant returned no suggestion.'));
    return text;
  }

  // ---- Skill tests ----

  Future<List<Assessment>> assessments() async =>
      asList(await api.get('/assessments')).map(Assessment.fromJson).toList()
        ..sort((a, b) => (b.createdAt ?? DateTime(0)).compareTo(a.createdAt ?? DateTime(0)));

  Future<Assessment> assessment(String id) async => Assessment.fromJson(asMap(await api.get('/assessments/$id')));

  /// Runs in the background; follow it in GET /ai-tasks. Give a job or a pasted JD, not both.
  Future<AiTask> startAssessment({String? jobId, String? jdText, String? resumeId, AssessmentMode? mode}) async => AiTask.fromJson({
        ...asMap(await api.post('/assessments/generations', data: {
          if (jdText != null) 'jdText': jdText else 'jobId': jobId,
          'resumeId': ?resumeId,
          if (mode != null) ...{'questionCount': mode.questionCount, 'foundationQuestionCount': mode.foundationCount},
        })),
        'kind': 'ASSESSMENT',
      });

  /// Question counts the JD needs for each test mode. Reads the JD skills, so it can take a while.
  Future<AssessmentBudget> assessmentBudget({String? jobId, String? jdText, AssessmentMode? mode}) async =>
      AssessmentBudget.fromJson(asMap(await api.post('/assessments/generations/budget',
          data: {
            if (jdText != null) 'jdText': jdText else 'jobId': jobId,
            if (mode != null) ...{'questionCount': mode.questionCount, 'foundationQuestionCount': mode.foundationCount},
          },
          timeout: const Duration(minutes: 3))));

  Future<void> saveAnswer(String id, String questionId, String option) =>
      api.put('/assessments/$id/answers', data: {'questionId': questionId, 'selectedOption': option});

  Future<Assessment> submitAssessment(String id) async => Assessment.fromJson(asMap(await api.post('/assessments/$id/submit')));

  /// Saves the level a skill test showed for [skill] to the career profile.
  Future<Assessment> confirmSkillLevel(String id, String skill) async =>
      Assessment.fromJson(asMap(await api.post('/assessments/$id/profile-skill?skill=${Uri.encodeQueryComponent(skill)}')));

  // ---- Roadmaps and background tasks ----

  Future<List<AiTask>> aiTasks() async => asList(await api.get('/ai-tasks')).map(AiTask.fromJson).toList();
  Future<void> cancelAiTask(String id) => api.post('/ai-tasks/$id/cancel');

  Future<List<Roadmap>> roadmaps({String? assessmentId}) async =>
      asList(await api.get('/roadmaps', query: {'assessmentId': ?assessmentId})).map(Roadmap.fromJson).toList()
        ..sort((a, b) => (b.createdAt ?? DateTime(0)).compareTo(a.createdAt ?? DateTime(0)));

  Future<Roadmap> roadmap(String id) async => Roadmap.fromJson(asMap(await api.get('/roadmaps/$id')));

  /// From a completed test: it carries the CV, so no resume id is sent.
  Future<AiTask> startRoadmap(Assessment test) async => AiTask.fromJson({
        ...asMap(await api.post('/ai-tasks/roadmaps', data: {'jobId': ?test.jobId, 'assessmentId': test.id})),
        'kind': 'ROADMAP',
      });

  /// From the job description alone, without a test or CV.
  /// Roadmap for the skills a pasted JD needs that the career profile lacks (queued AI task).
  Future<AiTask> startPastedRoadmap(String jdText, {String? title}) async => AiTask.fromJson({
        ...asMap(await api.post('/ai-tasks/roadmaps', data: {'jdText': jdText, if (title != null && title.isNotEmpty) 'targetJobTitle': title})),
        'kind': 'ROADMAP',
      });

  Future<AiTask> startJobRoadmap(String jobId) async => AiTask.fromJson({
        ...asMap(await api.post('/ai-tasks/roadmaps', data: {'jobId': jobId})),
        'kind': 'ROADMAP',
      });

  Future<Roadmap> setNodeStatus(String roadmapId, String nodeId, String status) async =>
      Roadmap.fromJson(asMap(await api.patch('/roadmaps/$roadmapId/nodes/$nodeId', data: {'status': status})));

  // ---- Consultation ----

  Future<List<ConsultationService>> consultationServices() async =>
      asList(await api.get('/consultation-services')).map(ConsultationService.fromJson).where((s) => s.isSessionPack).toList();

  Future<List<ConsultationOrder>> consultationOrders() async =>
      asList(await api.get('/consultation-orders')).map(ConsultationOrder.fromJson).toList()
        ..sort((a, b) => (b.createdAt ?? DateTime(0)).compareTo(a.createdAt ?? DateTime(0)));

  Future<ConsultationOrder> createConsultationOrder(String serviceId) async =>
      ConsultationOrder.fromJson(asMap(await api.post('/consultation-orders', data: {'serviceId': serviceId})));

  Future<void> cancelConsultationOrder(String id) => api.post('/consultation-orders/$id/cancel');

  Future<List<Consultant>> consultants([String targetRole = '']) async =>
      asList(await api.get('/consultants', query: {'targetRole': targetRole})).map(Consultant.fromJson).toList();

  /// Free hours on one day, merged over every consultant.
  Future<List<OpenSlot>> openSlots(DateTime day) async {
    final from = DateTime(day.year, day.month, day.day);
    final to = DateTime(day.year, day.month, day.day + 1);
    final all = await consultants();
    final lists = await Future.wait(all.map((c) => api.get('/consultants/${c.id}/slots', query: {
          'from': from.toUtc().toIso8601String(),
          'to': to.toUtc().toIso8601String(),
          'durationMinutes': 60,
        })));
    final slots = <DateTime, OpenSlot>{};
    for (final (i, rows) in lists.indexed) {
      for (final row in asList(rows)) {
        final start = date(row, ['starts_at']), end = date(row, ['ends_at']);
        if (start == null || end == null) continue;
        slots.putIfAbsent(start, () => OpenSlot(start, end, {})).consultantIds.add(all[i].id);
      }
    }
    return slots.values.toList()..sort((a, b) => a.startsAt.compareTo(b.startsAt));
  }

  Future<List<Booking>> bookings() async =>
      asList(await api.get('/consultation-bookings')).map(Booking.fromJson).toList()..sort((a, b) => b.startsAt.compareTo(a.startsAt));

  Future<void> createBooking({
    required String consultantId,
    required String creditOrderId,
    required String targetRole,
    required String description,
    required DateTime startsAt,
    required String resumeId,
    String? jobId,
  }) =>
      api.post('/consultation-bookings', data: {
        'consultantId': consultantId,
        'resumeId': resumeId,
        'jobId': ?jobId,
        'targetRole': targetRole,
        'subject': bookingSubject(targetRole, description),
        'description': description.trim(),
        'startsAt': startsAt.toUtc().toIso8601String(),
        'durationMinutes': 60,
        'creditOrderId': creditOrderId,
      });

  Future<void> cancelBooking(String id) => api.post('/consultation-bookings/$id/cancel');
  Future<void> retryMeeting(String id) => api.post('/consultation-bookings/$id/meeting/retry');
  Future<void> rateBooking(String id, int rating, String comment) =>
      api.post('/consultation-bookings/$id/rating', data: {'rating': rating, 'comment': comment.trim()});

  Future<ConsultationAdvice> advice(String threadId) async =>
      ConsultationAdvice.fromJson(asMap(await api.get('/consultations/$threadId/career-report')));

  /// Chat consultations from before bookings existed; a booking also makes a
  /// thread, which is left out here.
  Future<List<LegacyConsultation>> legacyConsultations() async =>
      asList(await api.get('/consultations')).map(LegacyConsultation.fromJson).where((c) => c.requestType != 'SESSION_BOOKING').toList();

  Future<List<ConsultationMessage>> consultationMessages(String id) async =>
      asList(await api.get('/consultations/$id/messages', query: {'limit': 100})).map(ConsultationMessage.fromJson).toList()
        ..sort((a, b) => (a.sentAt ?? DateTime(0)).compareTo(b.sentAt ?? DateTime(0)));

  // ---- Plans and payments ----

  Future<List<PlanTier>> plans() async => asList(await api.get('/subscriptions/tiers')).map(PlanTier.fromJson).toList();

  Future<Subscription> subscription() async {
    final (me, history) = await (api.get('/subscriptions/me'), api.get('/subscriptions/history')).wait;
    return Subscription.fromJson(asMap(me), asList(history));
  }

  Future<void> cancelSubscription(String id) => api.post('/subscriptions/$id/cancel');

  Future<List<TokenPack>> tokenPacks() async => asList(await api.get('/token-packs')).map(TokenPack.fromJson).toList();

  /// Makes a PENDING order for a plan ([months] 1 or 12) or a token pack (no months).
  Future<SePayCheckout> checkout(String tierId, {int? months}) async =>
      SePayCheckout.fromJson(asMap(await api.post('/payments/sepay/checkout', data: {'tierId': tierId, 'durationMonths': ?months})));

  /// The payment form of an order that is still PENDING.
  Future<SePayCheckout> resumeCheckout(String orderId) async =>
      SePayCheckout.fromJson(asMap(await api.post('/payments/orders/$orderId/sepay-checkout')));

  Future<List<PaymentOrder>> paymentOrders() async {
    final (orders, tiers) = await (api.get('/payments/orders'), plans()).wait;
    return asList(orders).map((o) => PaymentOrder.fromJson(o, plans: tiers)).toList();
  }

  Future<PaymentOrder> paymentOrder(String id) async => PaymentOrder.fromJson(asMap(await api.get('/payments/orders/$id')));
  Future<List<Invoice>> invoices() async => asList(await api.get('/invoices')).map(Invoice.fromJson).toList();
  Future<List<PaymentReport>> paymentReports() async => asList(await api.get('/payments/reports')).map(PaymentReport.fromJson).toList();
  Future<void> reportPayment(String orderId, String subject, String description) =>
      api.post('/payments/orders/$orderId/reports', data: {'subject': subject.trim(), 'description': description.trim()});

  Future<List<AiUsage>> aiUsage() async => asList(await api.get('/ai/usage', query: {'limit': 100, 'offset': 0})).map(AiUsage.fromJson).toList();

  // ---- Notifications ----

  Future<List<AppNotification>> notifications() async =>
      asList(await api.get('/notifications', query: {'unreadOnly': false})).map(AppNotification.fromJson).toList();
  Future<List<Announcement>> announcements() async => asList(await api.get('/announcements')).map(Announcement.fromJson).toList();
  Future<void> markNotificationRead(String id) => api.patch('/notifications/$id/read');
  Future<void> markAllNotificationsRead() => api.post('/notifications/read-all');

  // ---- AI career assistant ----

  Future<List<ChatConversation>> conversations() async =>
      asList(await api.get('/assistant/conversations')).map(ChatConversation.fromJson).where((c) => c.status == 'ACTIVE').toList();

  Future<ChatConversation> conversation(String id) async => ChatConversation.fromJson(asMap(await api.get('/assistant/conversations/$id')));

  /// The attached CV and job are the context the AI gets for every message.
  Future<ChatConversation> createConversation({String? title, String? jobId, String? resumeId}) async =>
      ChatConversation.fromJson(asMap(await api.post('/assistant/conversations', data: {
        if (title != null) 'title': title.length > 255 ? title.substring(0, 255) : title,
        'context_type': jobId != null ? 'job' : resumeId != null ? 'resume' : 'general',
        'related_job_id': ?jobId,
        'related_resume_id': ?resumeId,
      })));

  Future<void> renameConversation(String id, String title) => api.patch('/assistant/conversations/$id', data: {'title': title.trim()});

  /// Sends both fields; null detaches that context.
  Future<void> setConversationContext(String id, {required String? jobId, required String? resumeId}) =>
      api.patch('/assistant/conversations/$id', data: {'related_job_id': jobId, 'related_resume_id': resumeId});

  static final _learningQuestion =
      RegExp(r'khóa học|khoá học|học|tài liệu|lộ trình|course|learn|tutorial|roadmap', caseSensitive: false);

  Future<ChatMessage> ask(String conversationId, String text) async =>
      ChatMessage.fromJson(asMap(await api.post('/assistant/conversations/$conversationId/messages',
          data: {'message': text, 'retrieve': _learningQuestion.hasMatch(text), 'language': apiLanguage}, timeout: aiTimeout)));

  Future<void> clearConversation(String id) => api.delete('/assistant/conversations/$id/messages');
  Future<void> deleteConversation(String id) => api.delete('/assistant/conversations/$id');

  /// [feedback]: like, dislike or null to take it back.
  Future<void> setMessageFeedback(String messageId, String? feedback) => feedback == null
      ? api.delete('/assistant/messages/$messageId/feedback')
      : api.post('/assistant/messages/$messageId/feedback', data: {'is_helpful': feedback == 'like', 'rating': feedback == 'like' ? 5 : 1});

  // ---- Support ----

  Future<List<SupportTicket>> tickets() async => asList(await api.get('/support/tickets')).map(SupportTicket.fromJson).toList();
  Future<SupportTicket> ticket(String id) async => SupportTicket.fromJson(asMap(await api.get('/support/tickets/$id')));
  Future<SupportTicket> createTicket({required String subject, required String category, required String description}) async =>
      SupportTicket.fromJson(asMap(await api.post('/support/tickets',
          data: {'subject': subject.trim(), 'category': category, 'description': description.trim()})));
  Future<void> replyTicket(String id, String content) => api.post('/support/tickets/$id/messages', data: {'content': content.trim()});
}

// ---- Request builders, kept apart from the calls so they can be tested ----

/// Body of PUT /me/career-profile: the edits merged into the stored [row].
Json careerProfileBody(
  Json row,
  List<SkillOption> catalog, {
  required String name,
  String? dateOfBirth,
  required String headline,
  required String phone,
  required String bio,
  required String location,
  required String targetPosition,
  required String experienceLevel,
  required String employmentType,
  required num? expectedSalary,
  required String salaryCurrency,
  required String careerGoal,
  required List<String> skills,
  Map<String, int>? levels,
}) {
  String? text(String v) => v.trim().isEmpty ? null : v.trim();
  final preferences = asMap(row['preferences_json']);
  final frontend = asMap(preferences['frontend']);
  final parts = headline.split(' · ');
  final years = RegExp(r'(\d+(?:[.,]\d)?)').firstMatch(experienceLevel)?.group(1);
  final ids = {for (final s in catalog) s.name.toLowerCase(): s.id};
  final stored = {for (final s in maps(row, ['skills'])) str(s, ['skill_id']): s};
  // L1–L4 chosen on the form go into detailedSkills (as the web does), keeping the other fields of each item.
  const names = ['Beginner', 'Intermediate', 'Advanced', 'Expert'];
  final detailed = levels == null
      ? maps(frontend, ['detailedSkills'])
      : [
          for (final skill in skills)
            if ((levels[skill] ?? 0) > 0)
              {
                'category': 'technical',
                ...maps(frontend, ['detailedSkills']).firstWhere((s) => str(s, ['name']) == skill, orElse: () => const {}),
                'name': skill,
                'level': names[levels[skill]!.clamp(1, 4) - 1],
              },
        ];
  final byName = {for (final s in detailed) str(s, ['name'])?.toLowerCase(): str(s, ['level'])?.toUpperCase()};
  return {
    // Full name, date of birth and phone are edited only on the account page (PUT /me), as on the web;
    // sending them here could overwrite newer values with old ones.
    'currentJobTitle': text(parts.first) ?? str(row, ['current_job_title']),
    'currentCompany': (parts.length > 1 ? text(parts[1]) : null) ?? str(row, ['current_company']),
    'targetJobTitle': text(targetPosition),
    'careerGoal': text(careerGoal),
    'yearsExperience': years == null ? number(row, ['years_experience']) : num.parse(years.replaceAll(',', '.')).clamp(0, 99.9),
    'expectedSalary': expectedSalary,
    'salaryCurrency': const ['VND', 'USD', 'EUR'].contains(salaryCurrency) ? salaryCurrency : 'VND',
    'preferredLocation': text(location) ?? strings(frontend, ['preferredLocations']).firstOrNull,
    'workplacePreference': str(row, ['workplace_preference']),
    'employmentType': text(employmentType),
    'profileSummary': text(bio),
    'preferences': {
      ...preferences,
      // Other web-only fields (website, avatar, detailed skills…) stay as they are.
      'frontend': withoutNulls({
        ...frontend,
        'name': text(name), 'headline': text(headline), 'phone': text(phone), 'bio': text(bio),
        'experienceLevel': text(experienceLevel), 'skills': skills,
        // The web lists these, so a skill removed here must go from there too.
        if (frontend['detailedSkills'] != null || levels != null) 'detailedSkills': [for (final s in detailed) if (skills.contains(str(s, ['name']))) s],
      }),
    },
    // Only catalog skills have an id; the other names live in preferences.
    'skills': [
      for (final id in {for (final s in skills) ?ids[s.toLowerCase()]})
        {
          'skillId': id,
          'proficiencyLevel': byName[catalog.firstWhere((s) => s.id == id).name.toLowerCase()] ?? str(stored[id] ?? const {}, ['proficiency_level']),
          'yearsExperience': number(stored[id] ?? const {}, ['years_experience']),
        },
    ],
  };
}

/// "Backend · what the person wrote", at most 255 characters.
String bookingSubject(String role, String description) {
  final text = description.trim().replaceAll(RegExp(r'\s+'), ' ');
  final summary = text.length > 120 ? '${text.substring(0, 117).trim()}…' : text;
  final subject = role.trim().isEmpty ? summary : '${role.trim()} · $summary';
  return subject.length > 255 ? subject.substring(0, 255) : subject;
}

/// Strips chat openers and markdown so only text for the CV is left.
String cleanSuggestion(String text, String field) {
  var out = text.trim().replaceAll(RegExp(r'^```[a-z]*\n?|```$'), '').trim();
  out = out.replaceFirst(RegExp(r"^(đây là|dưới đây là|here is|here's)[^\n]*:\s*\n", caseSensitive: false), '');
  out = out.replaceAll('**', '');
  final quoted = RegExp(r'^["“](.*)["”]$', dotAll: true).firstMatch(out);
  if (quoted != null) out = quoted[1]!;
  if (field == 'experience') {
    out = out
        .split('\n')
        .map((line) => line.replaceFirst(RegExp(r'^\s*(?:[-*•–]|\d+[.)])\s*'), '').trim())
        .where((line) => line.isNotEmpty)
        .join('\n');
  }
  return out.trim();
}
