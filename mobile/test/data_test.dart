import 'package:ccv_mobile/core/api_errors.dart';
import 'package:ccv_mobile/data/job_content.dart';
import 'package:ccv_mobile/data/job_filter.dart';
import 'package:ccv_mobile/data/models.dart';
import 'package:ccv_mobile/data/repository.dart';
import 'package:ccv_mobile/features/auth/auth_screens.dart';
import 'package:ccv_mobile/features/consultations/consultation_detail_screen.dart';
import 'package:ccv_mobile/features/consultations/new_booking_screen.dart';
import 'package:ccv_mobile/features/notifications/notifications_screen.dart';
import 'package:ccv_mobile/features/payments/sepay_screen.dart';
import 'package:flutter_test/flutter_test.dart';

/// Rows look like the backend's answers; expected values are what the web shows.
void main() {
  group('career consultation report', () {
    test('reads published sections, optional salary, and verified jobs', () {
      final report = ConsultationAdvice.fromJson({
        'status': 'PUBLISHED',
        'consultantName': 'Consultant',
        'publishedAt': '2026-11-01T09:00:00Z',
        'content': {
          'overview': {'summary': 'Candidate overview'},
          'positions': [
            {'title': 'Developer', 'fitPercent': 0, 'salary': {'target': 10000000, 'currency': 'VND'}},
          ],
          'skillGaps': [
            {'name': 'SQL', 'assessment': 'INSUFFICIENT_DATA'},
          ],
          'roadmap': [
            {'name': 'First month'},
          ],
          'jobs': [
            {'id': 'job-id', 'title': 'Verified JD'},
          ],
        },
      });
      expect(report.published, isTrue);
      expect(report.consultantName, 'Consultant');
      expect(report.publishedAt?.toUtc(), DateTime.utc(2026, 11, 1, 9));
      expect(report.sections.map((section) => section.title), ['Tổng quan năng lực', 'Developer', 'SQL', 'First month']);
      expect(report.sections[1].groups.firstWhere((group) => group.$1 == 'Tỷ lệ phù hợp').$2, ['0%']);
      expect(report.sections[2].groups.single.$2, ['Chưa đủ dữ kiện']);
      expect(report.jobs.single['title'], 'Verified JD');
    });

    test('preserves legacy publications and discards unpublished content', () {
      final legacy = {'applicationAdvice': {'summary': 'Tailor the application'}};
      expect(ConsultationAdvice.fromJson({'status': 'PUBLISHED', 'legacyAdvice': legacy}).sections.single.summary,
          'Tailor the application');
      for (final status in ['EMPTY', 'DRAFT', 'UNPUBLISHED']) {
        final report = ConsultationAdvice.fromJson({'status': status, 'legacyAdvice': legacy});
        expect(report.published, isFalse);
        expect(report.sections, isEmpty);
      }
    });
  });

  group('assessment answer selection', () {
    test('legacy questions replace the previous answer', () {
      final question = AssessmentQuestion.fromJson({'id': 'q1'});
      expect(question.multipleAnswers, isFalse);
      expect(question.selectOption('A', 'C'), 'C');
    });

    test('multiple answers toggle, sort and clear without a visible answer key', () {
      final question = AssessmentQuestion.fromJson({'id': 'q2', 'multiple_answers': true});
      expect(question.multipleAnswers, isTrue);
      expect(question.correctOption, isNull);
      expect(question.selectOption('C', 'A'), 'AC');
      expect(question.selectOption('AC', 'C'), 'A');
      expect(question.selectOption('A', 'A'), '');
    });
  });

  group('career profile', () {
    final row = {
      'id': 'p1',
      'current_job_title': 'Frontend Developer',
      'current_company': 'abc',
      'target_job_title': 'Fullstack developer',
      'years_experience': 1,
      'expected_salary': 20000000,
      'salary_currency': 'VND',
      'preferred_location': 'Ho Chi Minh',
      'workplace_preference': 'HYBRID',
      'skills': [
        {'skill_id': 's1', 'name': 'Java', 'proficiency_level': 'ADVANCED', 'years_experience': 2},
      ],
      'preferences_json': {
        'theme': 'x',
        'frontend': {'name': 'An', 'skills': ['Flutter'], 'website': 'https://an.dev', 'detailedSkills': [{'name': 'Flutter', 'level': 'Basic'}, {'name': 'PHP', 'level': 'Basic'}]},
      },
    };

    test('reads columns and the fields shared with the web', () {
      final p = CareerProfile.fromJson(row, userName: 'Khác');
      expect(p.name, 'An');
      expect(p.headline, 'Frontend Developer · abc');
      expect(p.experienceLevel, '1 năm kinh nghiệm');
      expect(p.skills, ['Flutter', 'Java']);
      expect(p.completion, 70); // phone, goal and bio are missing
    });

    test('saving keeps what this app does not edit', () {
      final body = careerProfileBody(row, [SkillOption.fromJson({'id': 's1', 'name': 'Java'})],
          name: 'An', headline: 'Backend · xyz', phone: '', bio: '', location: 'Ha Noi', targetPosition: 'Backend', experienceLevel: '2,5 năm',
          employmentType: 'FULL_TIME', expectedSalary: null, salaryCurrency: 'GBP', careerGoal: ' ', skills: ['java', 'Flutter']);
      expect(body['currentJobTitle'], 'Backend');
      expect(body['currentCompany'], 'xyz');
      expect(body['yearsExperience'], 2.5);
      expect(body['salaryCurrency'], 'VND');
      expect(body['careerGoal'], isNull);
      expect(body['workplacePreference'], 'HYBRID');
      expect(body['preferences']['theme'], 'x');
      expect(body['preferences']['frontend']['website'], 'https://an.dev');
      expect(body['preferences']['frontend']['detailedSkills'], [{'name': 'Flutter', 'level': 'Basic'}]);
      expect(body['skills'], [
        {'skillId': 's1', 'proficiencyLevel': 'ADVANCED', 'yearsExperience': 2},
      ]);
    });
  });

  group('jobs', () {
    Job job(String id, {String location = 'Ho Chi Minh', String? level, String type = 'FULL_TIME', num? max, String posted = '2026-12-01T00:00:00Z'}) => Job.fromJson({
          'id': id, 'job_title': 'Dev $id', 'company_name': 'ACME', 'location': location, 'parsed_seniority': level, 'employment_type': type,
          'monthly_salary_max_vnd': max, 'posted_at': posted, 'skills': [{'name': 'kotlin'}],
        });

    test('maps a row like the web', () {
      final j = job('1', level: 'SENIOR');
      expect((j.title, j.level, j.salary, j.skills.single), ('Dev 1', 'Senior', 'Thỏa thuận', 'kotlin'));
      expect(sourceLink('itviec.com/it-jobs/1', 'ITVIEC'), 'https://itviec.com/it-jobs/1');
      expect(sourceLink('javascript:alert(1)', 'TOPCV'), 'https://www.topcv.vn');
    });

    test('filters and sorts', () {
      final jobs = [
        job('1', max: 10000000),
        job('2', location: 'Cầu Giấy, Hà Nội', level: 'junior', max: 50000000, posted: '2026-12-03T00:00:00Z'),
        job('3', location: 'Quận 1, HCM', level: 'senior', type: 'Full-time', max: 30000000, posted: '2026-12-02T00:00:00Z'),
      ];
      List<String> ids(JobFilter f) => f.apply(jobs).map((j) => j.id).toList();
      expect(ids(const JobFilter()), ['2', '3', '1']);
      expect(ids(const JobFilter(sort: JobSort.salary)), ['2', '3', '1']);
      expect(ids(const JobFilter(locations: {'hcm'})), ['3', '1']);
      expect(ids(const JobFilter(levels: {'Junior'})), ['2']);
      expect(ids(const JobFilter(types: {'Full-time'})), ['2', '3', '1']);
      expect(ids(const JobFilter(salaryMin: 30000000)), ['2', '3']);
      expect(ids(const JobFilter(query: ' KOTLIN ')), hasLength(3));
      expect(ids(const JobFilter(query: 'php')), isEmpty);
    });

    test('match score is cut, never rounded up', () {
      expect(JobMatch.fromJson({'final_score': 0.9997}).scoreText, '99.9');
      expect(JobMatch.fromJson({'final_score': 0.29}).scoreText, '29');
    });

    test('splits a post into sections', () {
      final s = parseJobHtml('<h2>Yêu cầu</h2><ul><li>Java</li><li>SQL</li></ul>');
      expect(s.single.title, 'Yêu cầu');
      expect(s.single.blocks.map((b) => (b.kind, b.text)), [(BlockKind.bullet, 'Java'), (BlockKind.bullet, 'SQL')]);
    });
  });

  group('CV', () {
    test('dates', () {
      expect(toIsoDate('1/2023'), '2023-01-01');
      expect(toIsoDate('2023'), '2023-01-01');
      expect(toIsoDate('hôm qua'), isNull);
    });

    test('an edit keeps fields this app has no input for', () {
      final cv = Resume.fromJson({
        'id': 'r1', 'title': 'CV', 'status': 'READY', 'language': 'vi',
        'structured_data': {
          'full_name': 'An',
          'hobbies': ['chess'],
          'skills': [{'name': 'Java', 'category': 'BACKEND'}],
          'experience': [{'job_title': 'Dev', 'company_name': 'ACME', 'start_date': '2022-03-01', 'is_current': true, 'team_size': 4}],
        },
      });
      expect(cv.experience.single.period, '03/2022 – Hiện tại');
      final data = cv.toWriteJson()['structured_data'];
      expect(data['hobbies'], ['chess']);
      expect(data['skills'], [{'name': 'Java', 'category': 'BACKEND'}]);
      expect(data['experience'][0]['team_size'], 4);
      expect(data['experience'][0]['start_date'], '2022-03-01');
      expect(data['experience'][0]['is_current'], true);
    });

    test('AI text is cleaned', () {
      expect(cleanSuggestion('Dưới đây là gợi ý:\n- **Xây** API\n2. Viết test', 'experience'), 'Xây API\nViết test');
    });
  });

  test('roadmap never puts a skill before its prerequisite', () {
    RoadmapNode node(String id, int order, [String? needs]) => RoadmapNode.fromJson({
          'id': id, 'skill_name': id, 'sequence_order': order, 'prerequisites': [if (needs != null) {'prerequisite_node_id': needs}],
        });
    expect(orderLearningNodes([node('spring', 1, 'java'), node('java', 2), node('sql', 3)]).map((n) => n.id), ['java', 'spring', 'sql']);
    expect(orderLearningNodes([node('a', 1, 'b'), node('b', 2, 'a')]), hasLength(2));
  });

  test('test score comes from the graded answers', () {
    final a = Assessment.fromJson({'id': 'a', 'status': 'completed', 'skill_scores': [{'skill': 'Java', 'correct': 2, 'total': 3, 'score': 67}]});
    expect((a.correct, a.total, a.score), (2, 3, 67));
  });

  group('consultation', () {
    final start = DateTime.utc(2026, 12, 10, 2).toLocal(), end = start.add(const Duration(hours: 1));
    Booking booking({String status = 'ACCEPTED', String meeting = 'READY', String? url = 'https://meet.google.com/abc-defg-hij', String? openedAt}) => Booking.fromJson({
          'id': 'b', 'status': status, 'starts_at': start.toUtc().toIso8601String(), 'ends_at': end.toUtc().toIso8601String(),
          'duration_minutes': 60, 'meeting_status': meeting, 'meeting_url': url, 'meeting_opened_at': openedAt,
        });

    test('past and own busy hours cannot be booked', () {
      final slots = [OpenSlot(start, end, {'c'}), OpenSlot(end, end.add(const Duration(hours: 1)), {'c'})];
      expect(bookableSlots(slots, [booking()], start.subtract(const Duration(days: 1))), [slots[1]]);
      expect(bookableSlots(slots, [booking(status: 'CANCELLED')], start.subtract(const Duration(days: 1))), slots);
      expect(bookableSlots(slots, [], end.add(const Duration(minutes: 1))), isEmpty);
    });

    test('meeting text follows the booking', () {
      final before = start.subtract(const Duration(hours: 1)), during = start.add(const Duration(minutes: 5));
      expect(meetingMessage(booking(), before), contains('Phòng họp mở lúc'));
      expect(meetingMessage(booking(openedAt: start.toUtc().toIso8601String()), during), contains('Bạn có thể vào'));
      expect(meetingMessage(booking(meeting: 'FAILED'), before), contains('Chưa tạo được cuộc họp'));
      expect(meetingMessage(booking(status: 'CANCELLED'), before), contains('đã hủy'));
      expect(meetingMessage(booking(), end), contains('đã kết thúc'));
    });

    test('only real Google Meet links open', () {
      expect(googleLink('https://meet.google.com/abc-defg-hij', meet: true), isNotNull);
      expect(googleLink('https://meet.google.com.evil.com/abc-defg-hij', meet: true), isNull);
      expect(googleLink('http://meet.google.com/abc-defg-hij', meet: true), isNull);
    });
  });

  group('payment', () {
    test('SePay gets the signed fields in order', () {
      final c = SePayCheckout.fromJson({
        'order': {'id': 'o1'}, 'checkoutUrl': 'https://pay',
        'formFields': [{'name': 'z', 'value': 'a b&c'}, {'name': 'a', 'value': 'ệ'}],
      });
      expect(c.orderId, 'o1');
      expect(sepayFormBody(c.fields), 'z=a+b%26c&a=%E1%BB%87');
    });

    test('the return page is recognised only for this order', () {
      expect(sepayReturn('http://localhost:5173/x?payment=success&orderId=o1', 'o1'), 'success');
      expect(sepayReturn('http://localhost:5173/x?payment=success&orderId=o2', 'o1'), isNull);
    });

    test('remaining tokens count the plan and the wallet', () {
      final s = Subscription.fromJson({
        'tier': {'id': 't', 'tier_code': 'FREE', 'display_name': 'Free'}, 'tokensUsedThisMonth': 31000, 'tokenWalletBalance': 500,
        'quotas': [{'feature_code': 'AI_TOTAL_TOKENS', 'quota_value': 30000}],
      }, const []);
      expect((s.tokenLimit, s.available, s.usedPercent), (30000, 500, 100));
      expect(money(1234567), '1.234.567 ₫');
    });
  });

  test('notifications open the right screen', () {
    AppNotification n(String? type, String? id) => AppNotification.fromJson({'id': 'n', 'reference_type': type, 'reference_id': id});
    expect(notificationRoute(n('SUPPORT_TICKET', '1')), '/support/1');
    expect(notificationRoute(n('CONSULTATION', '1')), '/consultations/1');
    expect(notificationRoute(n(null, null)), isNull);
  });

  test('reset code is taken from a pasted link', () {
    expect(resetToken('https://ccv.vn/reset-password?token=abc'), 'abc');
    expect(resetToken('https://ccv.vn/reset-password#token=abc'), 'abc');
    expect(resetToken(' abc '), 'abc');
  });

  test('backend errors read in Vietnamese', () {
    expect(translateApiError('Invalid email or password', vi: true), 'Email hoặc mật khẩu không đúng.');
    expect(translateApiError('AI token quota exceeded; upgrade your subscription, top up tokens or wait', vi: true), contains('hết token AI'));
    expect(translateApiError('Something new', vi: true), 'Something new');
  });

  test('template plan and AI errors read in Vietnamese', () {
    expect(translateApiError('This CV template requires an active subscription: PRO, PREMIUM', vi: true), contains('gói PRO, PREMIUM'));
    expect(translateApiError('Feature token quota exceeded for JOB_ATS', vi: true), contains('hạn mức AI riêng'));
    expect(translateApiError('AI provider temporarily unavailable (HTTP 503)', vi: true), contains('mã 503'));
    expect(translateApiError('The AI model said something odd', vi: true), 'AI chưa xử lý xong yêu cầu. Vui lòng thử lại sau.');
  });

  test('templates carry plan access and render rules', () {
    final t = ResumeTemplate.fromJson({
      'id': 't1', 'name': 'Word', 'language': 'both', 'html_content': '<p>{{fullName}}</p>',
      'can_use': false, 'requires_paid_plan': true, 'has_word_document': true, 'allowed_tier_codes': ['PRO'],
    });
    expect(t.canUse, isFalse);
    expect(t.hasDocument, isTrue);
    expect(t.serverRendered, isTrue);
    expect(t.fitsLanguage('en') && t.fitsLanguage('vi'), isTrue);
    expect(t.tiersLabel, 'PRO');
  });

  test('CV keeps skill levels and document field values', () {
    final cv = Resume(name: 'CV', skills: const ['React', 'Git']).copyWith(
      structured: withDocumentValues(withSkillLevels(const {}, {'React': 3, 'Git': 0}), 't1', {'custom:Sở thích': 'Chạy bộ'}),
    );
    final body = cv.toWriteJson();
    final skills = (body['structured_data'] as Map)['skills'] as List;
    expect(skills.first, {'name': 'React', 'proficiency_level': 'advanced'});
    expect(skills.last, {'name': 'Git'});
    expect(cv.documentValues('t1'), {'custom:Sở thích': 'Chạy bộ'});
  });

  test('profile skill levels prefer assessed levels', () {
    final p = CareerProfile.fromJson({
      'skills': [
        {'name': 'React', 'proficiency_level': 'BEGINNER'},
        {'name': 'SQL', 'proficiency_level': 'ADVANCED', 'assessed': true},
      ],
      'preferences_json': {
        'frontend': {
          'detailedSkills': [
            {'name': 'React', 'level': 'Expert'},
            {'name': 'SQL', 'level': 'Beginner'},
          ],
        },
      },
    });
    expect(p.levelOf('react'), 4);
    expect(p.levelOf('SQL'), 3);
  });

  test('profile form levels go into detailedSkills and the catalog level', () {
    final body = careerProfileBody({'preferences_json': {'frontend': {'detailedSkills': [{'name': 'Java', 'level': 'Beginner', 'years': 2}]}}},
        [SkillOption.fromJson({'id': 's1', 'name': 'Java'})],
        name: '', headline: '', phone: '', bio: '', location: '', targetPosition: '', experienceLevel: '', employmentType: '',
        expectedSalary: null, salaryCurrency: 'VND', careerGoal: '', skills: ['Java', 'Docker', 'Git'], levels: {'Java': 3, 'Docker': 1, 'Git': 0});
    expect(body['preferences']['frontend']['detailedSkills'], [
      {'category': 'technical', 'name': 'Java', 'level': 'Advanced', 'years': 2},
      {'category': 'technical', 'name': 'Docker', 'level': 'Beginner'},
    ]);
    expect(body['skills'], [{'skillId': 's1', 'proficiencyLevel': 'ADVANCED', 'yearsExperience': null}]);
  });

  test('test modes follow the budget and keep both parts', () {
    final b = AssessmentBudget.fromJson({
      'total_skills': 9, 'mandatory_skills': 4, 'minimum_coverage_question_count': 9, 'recommended_question_count': 26,
      'recommended_foundation_count': 14, 'recommended_practical_count': 12, 'deep_assessment_question_count': 95, 'deep_foundation_count': 30,
      'warnings': ['PROFICIENCY_EVIDENCE_LIMITED'],
    });
    expect([b.mode('quick').questionCount, b.mode('quick').foundationCount], [9, 4]);
    expect([b.mode('standard').questionCount, b.mode('standard').practicalCount], [26, 12]);
    expect([b.mode('deep').questionCount, b.mode('deep').foundationCount], [80, 30]);
  });

  test('test result reads skill coverage and evidence', () {
    final t = Assessment.fromJson({
      'id': 'a', 'status': 'completed',
      'skill_coverage': {'total_skills': 5, 'directly_covered_skills': 4, 'supporting_only_skills': 1, 'unassessed_skills': 0, 'mandatory_skills': 3, 'directly_covered_mandatory_skills': 3},
      'skill_evidence': [
        {'skill_name': 'Java', 'required_level': 2, 'estimated_level': 2, 'confirmed_level': 2, 'direct_question_count': 4, 'direct_correct_count': 4,
          'supporting_question_count': 1, 'supporting_correct_count': 0, 'evidence_status': 'SUFFICIENT_EVIDENCE', 'requirement_match_status': 'MEETS_REQUIREMENT'},
      ],
    });
    expect(t.coverage!.direct, 4);
    expect(t.coverage!.mandatoryDirect, 3);
    expect(t.evidence.single.confirmed, 2);
    expect(t.evidence.single.match, 'MEETS_REQUIREMENT');
  });
}
