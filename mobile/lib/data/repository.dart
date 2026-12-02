import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../core/api_client.dart';
import '../core/i18n.dart';
import '../core/json.dart';
import '../features/auth/auth_controller.dart';
import 'models.dart';

/// Allow enough time for AI tasks to return the backend's result or timeout error.
const aiTimeout = Duration(minutes: 16);
const careerToolsTimeout = Duration(minutes: 10);

/// All candidate calls to the backend, grouped like the API list
/// (backend-docs/Danh-sach-API-backend.md).
class CandidateRepository {
  CandidateRepository(this.api);
  final ApiClient api;

  // Profile
  Future<AppUser> me() async => AppUser.fromJson(asMap(await api.get('/me')));

  /// PUT /me replaces every field, so pass the current values you keep.
  Future<AppUser> updateMe({required String fullName, String? githubUrl, String? avatarUrl, String? language}) async =>
      AppUser.fromJson(asMap(await api.put('/me', data: {
        'fullName': fullName.trim(),
        'githubUrl': (githubUrl?.trim().isEmpty ?? true) ? null : githubUrl!.trim(),
        'avatarUrl': (avatarUrl?.trim().isEmpty ?? true) ? null : avatarUrl!.trim(),
        'preferredLanguage': language ?? (AppLanguage.vi.value ? 'vi' : 'en'),
      })));

  Future<void> changePassword(String current, String next) =>
      api.put('/me/password', data: {'currentPassword': current, 'newPassword': next});

  Future<List<LoginSession>> sessions() async =>
      asList(await api.get('/me/sessions')).map(LoginSession.fromJson).toList();
  Future<void> revokeSession(String id) => api.delete('/me/sessions/$id');

  /// Soft-deletes the signed-in account.
  Future<void> deleteAccount() => api.delete('/me');
  Future<CareerProfile> careerProfile() async =>
      CareerProfile.fromJson(asMap(await api.get('/me/career-profile')));

  Future<List<SkillOption>> skillsCatalog() async =>
      asList(await api.get('/skills')).map(SkillOption.fromJson).toList();

  Future<CareerProfile> updateCareerProfile({
    String? currentJobTitle,
    String? currentCompany,
    String? targetJobTitle,
    String? careerGoal,
    num? yearsExperience,
    num? expectedSalary,
    String salaryCurrency = 'VND',
    String? preferredLocation,
    String? workplacePreference,
    String? employmentType,
    String? profileSummary,
    List<Map<String, dynamic>>? skills,
  }) async {
    final res = await api.put('/me/career-profile', data: {
      'currentJobTitle': currentJobTitle,
      'currentCompany': currentCompany,
      'targetJobTitle': targetJobTitle,
      'careerGoal': careerGoal,
      'yearsExperience': yearsExperience,
      'expectedSalary': expectedSalary,
      'salaryCurrency': salaryCurrency,
      'preferredLocation': preferredLocation,
      'workplacePreference': workplacePreference,
      'employmentType': employmentType,
      'profileSummary': profileSummary,
      if (skills != null) 'skills': skills,
    });
    return CareerProfile.fromJson(asMap(res));
  }

  // Jobs
  Future<List<Job>> jobs({String? keyword, String? location, int offset = 0, int limit = 50}) async {
    final res = await api.get('/jobs', query: {
      if (keyword != null && keyword.isNotEmpty) 'q': keyword,
      if (location != null && location.isNotEmpty) 'location': location,
      'limit': limit,
      'offset': offset,
    });
    return asList(res).map(Job.fromJson).toList();
  }

  Future<Job> job(String id) async => Job.fromJson(asMap(await api.get('/jobs/$id')));

  // Saved jobs (saved jobs)
  Future<Set<String>> savedJobIds() async =>
      asList(await api.get('/saved-jobs/ids')).map((r) => str(r, ['job_id'])).whereType<String>().toSet();
  /// Newest first; each row has the GET /jobs columns plus `saved_at`.
  Future<List<Job>> savedJobs() async =>
      asList(await api.get('/saved-jobs', query: {'limit': 100, 'offset': 0})).map(Job.fromJson).toList();
  Future<void> saveJob(String id) => api.put('/jobs/$id/saved');
  Future<void> unsaveJob(String id) => api.delete('/jobs/$id/saved');

  /// ATS check of one CV against this job's description.
  Future<AtsResult> ats(String jobId, String resumeId) async =>
      AtsResult.fromJson(asMap(await api.post('/jobs/$jobId/ats', data: {'resumeId': resumeId}, timeout: careerToolsTimeout)));

  /// Records the click and returns the original ITviec/TopCV link.
  Future<String?> externalApply(String jobId, {String? resumeId}) async {
    final body = asMap(await api.post('/jobs/$jobId/external-apply',
        data: resumeId == null ? null : {'resumeId': resumeId}));
    return str(body, ['target_url']);
  }

  Future<SalaryEstimate> estimateJobSalary(String jobId) async =>
      SalaryEstimate.fromJson(asMap(await api.post(
        '/jobs/$jobId/salary-estimation',
        timeout: careerToolsTimeout,
      )));

  Future<SalaryEstimate> estimateSalary({required String targetJobTitle, String? location, String currency = 'VND'}) async =>
      SalaryEstimate.fromJson(asMap(await api.post(
        '/salary-estimations',
        data: {
          'targetJobTitle': targetJobTitle,
          if (location != null && location.isNotEmpty) 'location': location,
          'currency': currency,
          'language': AppLanguage.vi.value ? 'vi' : 'en',
        },
        timeout: careerToolsTimeout,
      )));

  Future<String> createTargetedResume(Job job, String sourceId) async {
    final source = asMap(await api.get('/resumes/$sourceId'));
    final created = asMap(await api.post('/jobs/${job.id}/resume-draft', data: {
      'language': str(source, ['language']) ?? 'vi',
      'structured_data': asMap(source['structured_data']),
      'raw_content': ?str(source, ['raw_content']),
      'template_id': ?str(source, ['template_id']),
      'title': 'CV - ${job.title}',
    }, timeout: careerToolsTimeout));
    return str(created, ['id']) ?? (throw ApiException(tr('Backend không trả mã CV.', 'The backend returned no resume ID.')));
  }

  Future<void> updateResumeSummary(String id, String title, String summary) async {
    final source = asMap(await api.get('/resumes/$id'));
    final structured = asMap(source['structured_data']);
    structured['summary'] = summary;
    await api.patch('/resumes/$id', data: {'title': title, 'structured_data': structured});
  }

  Future<List<ApplicationDraft>> applicationDrafts({String? jobId}) async =>
      asList(await api.get('/application-drafts', query: {'jobId': ?jobId}))
          .map(ApplicationDraft.fromJson).toList();

  Future<List<ApplicationDraft>> generateApplicationDrafts(String jobId, String resumeId, String language) async =>
      asList(await api.post('/jobs/$jobId/application-drafts',
        data: {'resumeId': resumeId, 'language': language}, timeout: careerToolsTimeout))
          .map(ApplicationDraft.fromJson).toList();

  Future<void> saveApplicationDraft(String id, String content) async {
    await api.patch('/application-drafts/$id', data: {'content': content});
  }

  /// Mirrors Web's AI review of candidate-authored application emails via an ephemeral assistant conversation.
  Future<String> reviewApplicationEmail({required String content, String? jobId, String? resumeId}) async {
    final conv = await createConversation(
      title: tr('Đánh giá thư ứng tuyển', 'Application review'),
      jobId: jobId,
      resumeId: resumeId,
    );
    try {
      final reply = await api.post(
        '/assistant/conversations/${conv.id}/messages',
        data: {
          'message': content,
          'retrieve': false,
          'applicationReview': true,
          'language': AppLanguage.vi.value ? 'vi' : 'en',
        },
        timeout: aiTimeout,
      );
      return ChatMessage.fromJson(asMap(reply)).text;
    } finally {
      await deleteConversation(conv.id).catchError((_) {});
    }
  }

  // Matching
  /// basis: ALL_CVS (every READY CV), SELECTED_CV (with resumeIds) or CAREER_PROFILE.
  Future<List<JobMatch>> runMatching({String basis = 'ALL_CVS', List<String>? resumeIds, String? jobId}) async =>
      _results(await api.post('/matching', data: {
        'basis': basis,
        'resumeIds': ?resumeIds,
        'mode': jobId == null ? 'RECOMMENDATION' : 'DETAILED',
        'limit': jobId == null ? 10 : 1,
        'jobId': ?jobId,
      }, timeout: careerToolsTimeout), recommendations: jobId == null);

  Future<List<JobMatch>> recommendations() async {
    List<JobMatch>? emptyCvResult;
    try {
      final matches = await runMatching();
      if (matches.isNotEmpty) return matches;
      emptyCvResult = matches;
    } on ApiException catch (error) {
      if (!_cvMatchingValidation(error)) rethrow;
    }
    try {
      return await runMatching(basis: 'CAREER_PROFILE');
    } on ApiException catch (error) {
      if (emptyCvResult != null &&
          _matchingValidation(error, r'Complete your career profile first|Set expectedSalary in your career profile|Set a positive monthly expectedSalary and a supported salaryCurrency')) {
        return emptyCvResult;
      }
      rethrow;
    }
  }

  bool _cvMatchingValidation(ApiException error) =>
      _matchingValidation(error, r'At least one confirmed CV is required|ALL_CVS supports at most 100 confirmed resumes|Confirm CV data before matching');

  bool _matchingValidation(ApiException error, String pattern) =>
      (error.status == 400 || error.status == 409) &&
      RegExp(pattern, caseSensitive: false).hasMatch(error.message);

  List<JobMatch> _results(dynamic res, {required bool recommendations}) {
    final body = asMap(res);
    return maps(body, ['results']).where((row) {
      final status = str(row, ['job_status']);
      return !recommendations || status == null || status == 'ACTIVE';
    }).map(JobMatch.fromJson).toList();
  }

  // Resumes
  Future<List<Resume>> resumes() async => asList(await api.get('/resumes')).map(Resume.fromJson).toList();
  Future<Resume> resume(String id) async => Resume.fromJson(asMap(await api.get('/resumes/$id')));
  /// Multipart upload of a PDF/DOCX/TXT; the backend extracts the content
  /// and returns the new resume (status REVIEW_REQUIRED).
  Future<Resume> upload({required List<int> bytes, required String fileName, String? title}) async {
    final form = FormData.fromMap({
      'file': MultipartFile.fromBytes(bytes, filename: fileName),
      if (title != null && title.isNotEmpty) 'title': title,
      'language': AppLanguage.vi.value ? 'vi' : 'en',
    });
    return Resume.fromJson(asMap(await api.post('/resumes/upload', data: form)));
  }

  /// Marks an extracted CV as correct so it becomes READY.
  Future<void> confirmResume(String id) => api.post('/resumes/$id/confirm');

  Future<void> setPrimary(String id) => api.post('/resumes/$id/primary');
  Future<void> archiveResume(String id) => api.delete('/resumes/$id');

  Future<List<ResumeAnalysis>> analyses(String resumeId) async =>
      asList(await api.get('/resumes/$resumeId/analyses')).map(ResumeAnalysis.fromJson).toList()
        ..sort((a, b) => (b.createdAt ?? DateTime(0)).compareTo(a.createdAt ?? DateTime(0)));

  Future<ResumeAnalysis> analyse(String resumeId) async =>
      ResumeAnalysis.fromJson(asMap(await api.post('/resumes/$resumeId/analyses')));

  Future<List<ResumeTemplate>> resumeTemplates() async =>
      asList(await api.get('/resumes/templates')).map(ResumeTemplate.fromJson).toList();

  Future<Resume> createManualResume({required String title, required String templateId, required Map<String, dynamic> structuredData, bool confirmReady = true}) async {
    final created = asMap(await api.post('/resumes', data: {
      'title': title,
      'template_id': templateId,
      'language': AppLanguage.vi.value ? 'vi' : 'en',
      'structured_data': structuredData,
    }));
    final id = str(created, ['id']) ?? '';
    if (confirmReady && id.isNotEmpty) {
      await api.post('/resumes/$id/confirm', data: {'title': title, 'structured_data': structuredData});
      return resume(id);
    }
    return Resume.fromJson(created);
  }

  Future<List<String>> resumeAiSupport({required String section, required String currentText, String? targetRole}) async {
    final res = asMap(await api.post('/resumes/AI-support', data: {
      'section': section,
      'currentText': currentText,
      if (targetRole != null && targetRole.isNotEmpty) 'targetRole': targetRole,
      'language': AppLanguage.vi.value ? 'vi' : 'en',
    }, timeout: aiTimeout));
    return strings(res, ['suggestions', 'options']);
  }

  Future<ProfileAlignment?> latestProfileAlignment(String resumeId) async {
    final list = asList(await api.get('/resumes/$resumeId/profile-alignments', query: {'limit': 1}));
    return list.isEmpty ? null : ProfileAlignment.fromJson(list.first);
  }

  Future<ProfileAlignment> runProfileAlignment(String resumeId) async =>
      ProfileAlignment.fromJson(asMap(await api.post('/resumes/$resumeId/profile-alignments', timeout: aiTimeout)));

  Future<List<int>> downloadResumePdf(String resumeId) async {
    final res = await api.dio.get<List<int>>(
      '/resumes/$resumeId/download',
      options: Options(responseType: ResponseType.bytes, headers: {'Accept': 'application/pdf'}),
    );
    return res.data ?? const [];
  }

  // Consultations (legacy read-only threads + Web Booking & Google Meet flow)
  Future<List<Consultation>> consultations() async =>
      asList(await api.get('/consultations')).map(Consultation.fromJson).toList()
        ..sort((a, b) => (b.createdAt ?? DateTime(0)).compareTo(a.createdAt ?? DateTime(0)));

  Future<Consultation> consultation(String id) async =>
      Consultation.fromJson(asMap(await api.get('/consultations/$id')));

  Future<List<ConsultationMessage>> messages(String id) async =>
      asList(await api.get('/consultations/$id/messages', query: {'limit': 100})).map(ConsultationMessage.fromJson).toList()
        ..sort((a, b) => (a.createdAt ?? DateTime(0)).compareTo(b.createdAt ?? DateTime(0)));

  Future<List<ConsultationServicePack>> consultationServices() async =>
      asList(await api.get('/consultation-services')).map(ConsultationServicePack.fromJson).toList();

  Future<List<ConsultationOrder>> consultationOrders() async =>
      asList(await api.get('/consultation-orders')).map(ConsultationOrder.fromJson).toList()
        ..sort((a, b) => (b.createdAt ?? DateTime(0)).compareTo(a.createdAt ?? DateTime(0)));

  Future<ConsultationOrder> createConsultationOrder(String serviceId) async =>
      ConsultationOrder.fromJson(asMap(await api.post('/consultation-orders', data: {'serviceId': serviceId})));

  Future<void> cancelConsultationOrder(String orderId) =>
      api.post('/consultation-orders/$orderId/cancel');

  Future<List<ConsultantSummary>> consultants({String? targetRole}) async =>
      asList(await api.get('/consultants', query: {if (targetRole != null && targetRole.isNotEmpty) 'targetRole': targetRole}))
          .map(ConsultantSummary.fromJson)
          .toList();

  Future<List<ShiftSlot>> consultantSlots(String consultantId, {required DateTime from, required DateTime to, int durationMinutes = 60}) async =>
      asList(await api.get('/consultants/$consultantId/slots', query: {
        'from': from.toUtc().toIso8601String(),
        'to': to.toUtc().toIso8601String(),
        'durationMinutes': durationMinutes,
      })).map(ShiftSlot.fromJson).toList();

  Future<List<ConsultationBooking>> consultationBookings() async =>
      asList(await api.get('/consultation-bookings')).map(ConsultationBooking.fromJson).toList()
        ..sort((a, b) => b.startsAt.compareTo(a.startsAt));

  Future<ConsultationBooking> createConsultationBooking({
    required String consultantId,
    required String creditOrderId,
    required DateTime startsAt,
    int durationMinutes = 60,
    required String resumeId,
    String? jobId,
    String? subject,
    String? note,
  }) async =>
      ConsultationBooking.fromJson(asMap(await api.post('/consultation-bookings', data: {
        'consultantUserId': consultantId,
        'creditOrderId': creditOrderId,
        'startsAt': startsAt.toUtc().toIso8601String(),
        'durationMinutes': durationMinutes,
        'resumeId': resumeId,
        if (jobId != null && jobId.isNotEmpty) 'jobId': jobId,
        if (subject != null && subject.isNotEmpty) 'subject': subject,
        if (note != null && note.isNotEmpty) 'candidateNote': note,
      })));

  Future<void> cancelConsultationBooking(String bookingId) =>
      api.post('/consultation-bookings/$bookingId/cancel');

  Future<void> retryBookingMeeting(String bookingId) =>
      api.post('/consultation-bookings/$bookingId/meeting/retry');

  Future<ConsultationAdvice?> publishedAdvice(String threadId) async {
    final m = asMap(await api.get('/consultations/$threadId/advice'));
    return m.isEmpty ? null : ConsultationAdvice.fromJson(m);
  }

  Future<void> rateConsultationBooking(String bookingId, {required int rating, required String comment}) =>
      api.post('/consultation-bookings/$bookingId/rating', data: {'rating': rating, 'comment': comment.trim()});

  // Plan, Token Wallet, SePay & Usage
  Future<SubscriptionInfo> subscription() async {
    final me = asMap(await api.get('/subscriptions/me'));
    if (pick(me, ['expires_at', 'subscription.expires_at']) == null) {
      final hist = asList(await api.get('/subscriptions/history'));
      final active = hist.where((h) => (str(h, ['status']) ?? '').toUpperCase() == 'ACTIVE').firstOrNull;
      if (active != null && active['expires_at'] != null) {
        me['expires_at'] = active['expires_at'];
      }
    }
    return SubscriptionInfo.fromJson(me);
  }

  Future<List<PlanTier>> tiers() async =>
      asList(await api.get('/subscriptions/tiers')).map(PlanTier.fromJson).toList()
        ..sort((a, b) => a.monthlyPrice.compareTo(b.monthlyPrice));

  Future<void> cancelSubscription(String subscriptionId) =>
      api.post('/subscriptions/$subscriptionId/cancel');

  Future<List<TokenPack>> tokenPacks() async =>
      asList(await api.get('/token-packs')).map(TokenPack.fromJson).toList()
        ..sort((a, b) => a.price.compareTo(b.price));

  Future<TokenWallet> tokenWallet() async =>
      TokenWallet.fromJson(asMap(await api.get('/token-wallet')));

  Future<Json> sepayCheckout({required String tierId, int months = 1, String paymentMethod = 'BANK_TRANSFER'}) async =>
      asMap(await api.post('/payments/sepay/checkout', data: {
        'tierId': tierId,
        'durationMonths': months,
        'paymentMethod': paymentMethod,
      }));

  Future<Json> sepayOrderCheckout(String orderId, {String paymentMethod = 'BANK_TRANSFER'}) async =>
      asMap(await api.post('/payments/orders/$orderId/sepay-checkout', data: {'paymentMethod': paymentMethod}));

  Future<List<PaymentOrder>> paymentOrders() async =>
      asList(await api.get('/payments/orders')).map(PaymentOrder.fromJson).toList();

  Future<PaymentOrder> paymentOrder(String id) async =>
      PaymentOrder.fromJson(asMap(await api.get('/payments/orders/$id')));

  Future<void> reportPaymentIssue(String orderId, {required String reason, String? details}) =>
      api.post('/payments/orders/$orderId/reports', data: {
        'reason': reason,
        if (details != null && details.isNotEmpty) 'details': details,
      });

  Future<List<AiUsageLog>> aiUsage({int limit = 50, int offset = 0}) async =>
      asList(await api.get('/ai/usage', query: {'limit': limit, 'offset': offset})).map(AiUsageLog.fromJson).toList();

  // Notifications & Announcements
  Future<List<AppNotification>> notifications() async =>
      asList(await api.get('/notifications')).map(AppNotification.fromJson).toList();
  Future<List<SystemAnnouncement>> announcements() async =>
      asList(await api.get('/announcements')).map(SystemAnnouncement.fromJson).toList();
  Future<void> markNotificationRead(String id) => api.patch('/notifications/$id/read');
  Future<void> markAllNotificationsRead() => api.post('/notifications/read-all');

  // AI career assistant
  Future<List<ChatConversation>> conversations() async =>
      asList(await api.get('/assistant/conversations'))
          .map(ChatConversation.fromJson)
          .where((c) => c.status == 'ACTIVE')
          .toList()
        ..sort((a, b) => (b.updatedAt ?? DateTime(0)).compareTo(a.updatedAt ?? DateTime(0)));

  Future<ChatConversation> conversation(String id) async =>
      ChatConversation.fromJson(asMap(await api.get('/assistant/conversations/$id')));

  /// The CV / job attached here is the context the backend gives the AI
  /// for the whole conversation.
  Future<ChatConversation> createConversation({String? title, String? jobId, String? resumeId}) async =>
      ChatConversation.fromJson(asMap(await api.post('/assistant/conversations', data: {
        'title': ?title,
        'context_type': jobId != null ? 'job' : resumeId != null ? 'resume' : 'general',
        'related_job_id': ?jobId,
        'related_resume_id': ?resumeId,
      })));

  static final _learningQuestion = RegExp(r'khóa học|khoá học|học|tài liệu|lộ trình|course|learn|tutorial|roadmap', caseSensitive: false);

  /// Returns the assistant's reply. Course retrieval (RAG) needs embeddings,
  /// so it is only asked for on learning questions, like the web app.
  Future<ChatMessage> ask(String conversationId, String text) async => ChatMessage.fromJson(asMap(await api.post(
        '/assistant/conversations/$conversationId/messages',
        data: {
          'message': text,
          'retrieve': _learningQuestion.hasMatch(text),
          'language': AppLanguage.vi.value ? 'vi' : 'en',
        },
        timeout: aiTimeout,
      )));

  Future<ChatConversation> updateConversation(String id, {String? title, String? jobId, String? resumeId}) async =>
      ChatConversation.fromJson(asMap(await api.patch('/assistant/conversations/$id', data: {
        if (title != null) 'title': title,
        if (jobId != null) 'related_job_id': jobId.isEmpty ? null : jobId,
        if (resumeId != null) 'related_resume_id': resumeId.isEmpty ? null : resumeId,
      })));

  Future<void> clearConversationMessages(String id) => api.delete('/assistant/conversations/$id/messages');

  /// Archives the conversation (history is kept on the server).
  Future<void> deleteConversation(String id) => api.delete('/assistant/conversations/$id');

  Future<void> rateAnswer(String messageId, bool helpful) => api.post('/assistant/messages/$messageId/feedback',
      data: {'is_helpful': helpful, 'rating': helpful ? 5 : 1});

  Future<void> removeAnswerFeedback(String messageId) => api.delete('/assistant/messages/$messageId/feedback');

  // Skill Assessments & Async AI Tasks
  Future<List<AssessmentSession>> assessments() async =>
      asList(await api.get('/assessments')).map(AssessmentSession.fromJson).toList()
        ..sort((a, b) => (b.createdAt ?? DateTime(0)).compareTo(a.createdAt ?? DateTime(0)));

  Future<AssessmentSession> assessment(String id) async =>
      AssessmentSession.fromJson(asMap(await api.get('/assessments/$id')));

  Future<AiTaskItem> startAssessmentGeneration({String? jobId, String? jdText, String? resumeId, int questionCount = 10}) async =>
      AiTaskItem.fromJson(asMap(await api.post('/assessments/generations', data: {
        if (jobId != null && jobId.isNotEmpty) 'jobId': jobId,
        if (jdText != null && jdText.isNotEmpty) 'jobDescription': jdText,
        if (resumeId != null && resumeId.isNotEmpty) 'resumeId': resumeId,
        'questionCount': questionCount,
        'language': AppLanguage.vi.value ? 'vi' : 'en',
      })));

  Future<void> saveAssessmentAnswer(String sessionId, String questionId, String selectedOption) =>
      api.put('/assessments/$sessionId/answers', data: {'questionId': questionId, 'selectedOption': selectedOption});

  Future<AssessmentSession> submitAssessment(String sessionId) async =>
      AssessmentSession.fromJson(asMap(await api.post('/assessments/$sessionId/submit')));

  Future<List<AiTaskItem>> aiTasks() async =>
      asList(await api.get('/ai-tasks')).map(AiTaskItem.fromJson).toList();

  Future<void> cancelAiTask(String taskId) => api.post('/ai-tasks/$taskId/cancel');

  // Learning roadmaps (sync + async /ai-tasks/roadmaps)
  Future<List<Roadmap>> roadmaps() async => asList(await api.get('/roadmaps')).map(Roadmap.fromJson).toList()
    ..sort((a, b) => (b.createdAt ?? DateTime(0)).compareTo(a.createdAt ?? DateTime(0)));
  Future<Roadmap> roadmap(String id) async => Roadmap.fromJson(asMap(await api.get('/roadmaps/$id')));

  Future<AiTaskItem> enqueueRoadmap({required String jobId, String? resumeId, String? assessmentId}) async =>
      AiTaskItem.fromJson(asMap(await api.post('/ai-tasks/roadmaps', data: {
        'jobId': jobId,
        if (resumeId != null && resumeId.isNotEmpty) 'resumeId': resumeId,
        if (assessmentId != null && assessmentId.isNotEmpty) 'assessmentId': assessmentId,
        'language': AppLanguage.vi.value ? 'vi' : 'en',
      })));

  /// Plans the required skills of a job that the CV does not show yet.
  Future<Roadmap> createRoadmap({required String jobId, String? resumeId}) async =>
      Roadmap.fromJson(asMap(await api.post('/roadmaps', data: {'jobId': jobId, 'resumeId': ?resumeId}, timeout: aiTimeout)));

  Future<Roadmap> setNodeStatus(String roadmapId, String nodeId, String status) async =>
      Roadmap.fromJson(asMap(await api.patch('/roadmaps/$roadmapId/nodes/$nodeId', data: {'status': status})));

  // Support tickets
  Future<List<SupportTicket>> tickets() async =>
      asList(await api.get('/support/tickets')).map(SupportTicket.fromJson).toList()
        ..sort((a, b) => (b.createdAt ?? DateTime(0)).compareTo(a.createdAt ?? DateTime(0)));
  Future<SupportTicket> ticket(String id) async => SupportTicket.fromJson(asMap(await api.get('/support/tickets/$id')));
  Future<SupportTicket> createTicket({required String subject, required String category, required String description}) async =>
      SupportTicket.fromJson(asMap(await api.post('/support/tickets', data: {
        'subject': subject.trim(),
        'category': category,
        'description': description.trim(),
      })));
  Future<void> replyTicket(String id, String content) =>
      api.post('/support/tickets/$id/messages', data: {'content': content.trim()});
}

final repositoryProvider = Provider<CandidateRepository>(
  (ref) => CandidateRepository(ref.watch(apiClientProvider)),
);

final careerProfileProvider = FutureProvider.autoDispose<CareerProfile>(
  (ref) => ref.watch(repositoryProvider).careerProfile(),
);
final jobsProvider = FutureProvider.autoDispose.family<List<Job>, String>(
  (ref, keyword) => ref.watch(repositoryProvider).jobs(keyword: keyword),
);
final jobProvider = FutureProvider.autoDispose.family<Job, String>(
  (ref, id) => ref.watch(repositoryProvider).job(id),
);
final matchesProvider = FutureProvider.autoDispose<List<JobMatch>>(
  (ref) async {
    ref.watch(authProvider.select((auth) => auth.user?.id));
    final repository = ref.watch(repositoryProvider);
    final resumes = ref.watch(resumesProvider.future);
    final profile = ref.watch(careerProfileProvider.future);
    await Future.wait<Object?>([resumes, profile]);
    return repository.recommendations();
  },
  retry: (_, _) => null,
);

final jobRecommendationsProvider = FutureProvider.autoDispose.family<List<JobMatch>, String?>(
  (ref, resumeId) async {
    ref.watch(authProvider.select((auth) => auth.user?.id));
    final repository = ref.watch(repositoryProvider);
    final profile = ref.watch(careerProfileProvider.future);
    await profile;
    final matches = await repository.runMatching(
      basis: resumeId == null ? 'CAREER_PROFILE' : 'SELECTED_CV',
      resumeIds: resumeId == null ? null : [resumeId],
    );
    return matches.where((match) => match.scoreAvailable).toList();
  },
  retry: (_, _) => null,
);

final jobFitProvider = FutureProvider.autoDispose.family<JobMatch?, ({String jobId, String? resumeId, bool careerProfile})>(
  (ref, source) async {
    ref.watch(authProvider.select((auth) => auth.user?.id));
    final resumeId = source.resumeId;
    final results = await ref.watch(repositoryProvider).runMatching(
      basis: resumeId != null ? 'SELECTED_CV' : source.careerProfile ? 'CAREER_PROFILE' : 'ALL_CVS',
      resumeIds: resumeId == null ? null : [resumeId],
      jobId: source.jobId,
    );
    return results.where((match) => match.job.id == source.jobId).firstOrNull;
  },
  retry: (_, _) => null,
);
final resumesProvider = FutureProvider.autoDispose<List<Resume>>(
  (ref) => ref.watch(repositoryProvider).resumes(),
);
final resumeProvider = FutureProvider.autoDispose.family<Resume, String>(
  (ref, id) => ref.watch(repositoryProvider).resume(id),
);
final analysesProvider = FutureProvider.autoDispose.family<List<ResumeAnalysis>, String>(
  (ref, id) => ref.watch(repositoryProvider).analyses(id),
);
final consultationsProvider = FutureProvider.autoDispose<List<Consultation>>(
  (ref) => ref.watch(repositoryProvider).consultations(),
);
final consultationProvider = FutureProvider.autoDispose.family<Consultation, String>(
  (ref, id) => ref.watch(repositoryProvider).consultation(id),
);
final messagesProvider = FutureProvider.autoDispose.family<List<ConsultationMessage>, String>(
  (ref, id) => ref.watch(repositoryProvider).messages(id),
);
final subscriptionProvider = FutureProvider.autoDispose<SubscriptionInfo>(
  (ref) => ref.watch(repositoryProvider).subscription(),
);
final tiersProvider = FutureProvider.autoDispose<List<PlanTier>>(
  (ref) => ref.watch(repositoryProvider).tiers(),
);
final savedJobListProvider = FutureProvider.autoDispose<List<Job>>(
  (ref) => ref.watch(repositoryProvider).savedJobs(),
);
final notificationsProvider = FutureProvider.autoDispose<List<AppNotification>>(
  (ref) => ref.watch(repositoryProvider).notifications(),
);
final sessionsProvider = FutureProvider.autoDispose<List<LoginSession>>(
  (ref) => ref.watch(repositoryProvider).sessions(),
);
final conversationsProvider = FutureProvider.autoDispose<List<ChatConversation>>(
  (ref) => ref.watch(repositoryProvider).conversations(),
);
final conversationProvider = FutureProvider.autoDispose.family<ChatConversation, String>(
  (ref, id) => ref.watch(repositoryProvider).conversation(id),
);
final roadmapsProvider = FutureProvider.autoDispose<List<Roadmap>>(
  (ref) => ref.watch(repositoryProvider).roadmaps(),
);
final roadmapProvider = FutureProvider.autoDispose.family<Roadmap, String>(
  (ref, id) => ref.watch(repositoryProvider).roadmap(id),
);
final ticketsProvider = FutureProvider.autoDispose<List<SupportTicket>>(
  (ref) => ref.watch(repositoryProvider).tickets(),
);
final ticketProvider = FutureProvider.autoDispose.family<SupportTicket, String>(
  (ref, id) => ref.watch(repositoryProvider).ticket(id),
);
final skillsCatalogProvider = FutureProvider.autoDispose<List<SkillOption>>(
  (ref) => ref.watch(repositoryProvider).skillsCatalog(),
);
final resumeTemplatesProvider = FutureProvider.autoDispose<List<ResumeTemplate>>(
  (ref) => ref.watch(repositoryProvider).resumeTemplates(),
);
final profileAlignmentProvider = FutureProvider.autoDispose.family<ProfileAlignment?, String>(
  (ref, resumeId) => ref.watch(repositoryProvider).latestProfileAlignment(resumeId),
);
final consultationServicesProvider = FutureProvider.autoDispose<List<ConsultationServicePack>>(
  (ref) => ref.watch(repositoryProvider).consultationServices(),
);
final consultationOrdersProvider = FutureProvider.autoDispose<List<ConsultationOrder>>(
  (ref) => ref.watch(repositoryProvider).consultationOrders(),
);
final consultationBookingsProvider = FutureProvider.autoDispose<List<ConsultationBooking>>(
  (ref) => ref.watch(repositoryProvider).consultationBookings(),
);
final consultantsProvider = FutureProvider.autoDispose.family<List<ConsultantSummary>, String?>(
  (ref, targetRole) => ref.watch(repositoryProvider).consultants(targetRole: targetRole),
);
final publishedAdviceProvider = FutureProvider.autoDispose.family<ConsultationAdvice?, String>(
  (ref, threadId) => ref.watch(repositoryProvider).publishedAdvice(threadId),
);
final tokenPacksProvider = FutureProvider.autoDispose<List<TokenPack>>(
  (ref) => ref.watch(repositoryProvider).tokenPacks(),
);
final tokenWalletProvider = FutureProvider.autoDispose<TokenWallet>(
  (ref) => ref.watch(repositoryProvider).tokenWallet(),
);
final paymentOrdersProvider = FutureProvider.autoDispose<List<PaymentOrder>>(
  (ref) => ref.watch(repositoryProvider).paymentOrders(),
);
final aiUsageProvider = FutureProvider.autoDispose<List<AiUsageLog>>(
  (ref) => ref.watch(repositoryProvider).aiUsage(),
);
final announcementsProvider = FutureProvider.autoDispose<List<SystemAnnouncement>>(
  (ref) => ref.watch(repositoryProvider).announcements(),
);
final assessmentsProvider = FutureProvider.autoDispose<List<AssessmentSession>>(
  (ref) => ref.watch(repositoryProvider).assessments(),
);
final assessmentProvider = FutureProvider.autoDispose.family<AssessmentSession, String>(
  (ref, id) => ref.watch(repositoryProvider).assessment(id),
);
final aiTasksProvider = FutureProvider.autoDispose<List<AiTaskItem>>(
  (ref) => ref.watch(repositoryProvider).aiTasks(),
);

/// Ids of the jobs in the saved jobs (GET /saved-jobs/ids), updated
/// optimistically when the user taps the bookmark.
class SavedJobs extends Notifier<Set<String>> {
  CandidateRepository get _repo => ref.read(repositoryProvider);

  @override
  Set<String> build() {
    // Reload when the signed-in user changes.
    final signedIn = ref.watch(authProvider.select((a) => a.user?.id));
    if (signedIn != null) _repo.savedJobIds().then((ids) => state = ids).catchError((_) => state);
    return {};
  }

  Future<bool> toggle(String id) async {
    final before = state;
    final saved = !before.contains(id);
    state = saved ? {...before, id} : ({...before}..remove(id));
    try {
      saved ? await _repo.saveJob(id) : await _repo.unsaveJob(id);
      ref.invalidate(savedJobListProvider);
      return saved;
    } catch (_) {
      state = before;
      rethrow;
    }
  }
}

final savedJobsProvider = NotifierProvider<SavedJobs, Set<String>>(SavedJobs.new);

/// Jobs the user opened the external apply link for. The backend logs the
/// click but has no API to read it back yet, so the list stays on device.
class AppliedJobs extends Notifier<Set<String>> {
  static const _key = 'ccv_applied_jobs';

  @override
  Set<String> build() {
    SharedPreferences.getInstance().then((p) => state = (p.getStringList(_key) ?? const []).toSet());
    return {};
  }

  Future<void> add(String id) async {
    state = {...state, id};
    final p = await SharedPreferences.getInstance();
    await p.setStringList(_key, state.toList());
  }
}

final appliedJobsProvider = NotifierProvider<AppliedJobs, Set<String>>(AppliedJobs.new);
