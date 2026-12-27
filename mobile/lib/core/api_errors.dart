/// Backend error texts (ProblemDetail.detail, always English) in Vietnamese.
/// The first group is the same table as the web app (authService.ts).
const _known = <String, String>{
  // Tải lên bản Word/PowerPoint đã sửa (PUT /resumes/{id}/word).
  'This CV does not have an editable Word document': 'CV này không có tài liệu Word để sửa.',
  'Upload a DOCX or PPTX document': 'Hãy tải lên tệp DOCX hoặc PPTX.',
  'Upload a PPTX document': 'Hãy tải lên tệp PPTX.',
  'Expected a DOCX or PPTX document': 'Hãy chọn tệp DOCX hoặc PPTX.',
  'Keep the editable format of the selected template': 'Hãy giữ đúng định dạng của mẫu CV (Word vẫn là .docx, PowerPoint vẫn là .pptx).',
  'Keep the format of the uploaded document': 'Hãy giữ đúng định dạng của tài liệu đã tải lên ban đầu.',
  'Invalid editable document': 'Tài liệu tải lên không hợp lệ.',
  'Invalid DOCX document': 'Tệp DOCX không hợp lệ.',
  'Invalid or encrypted DOCX document signature': 'Tệp DOCX không hợp lệ hoặc đã đặt mật khẩu.',
  'DOCX has no editable content': 'Tệp DOCX không có nội dung chỉnh sửa được.',
  'DOCX is missing its Word document structure': 'Tệp DOCX bị thiếu cấu trúc tài liệu Word.',
  'DOCX macros and embedded objects are not accepted': 'Không nhận tệp DOCX có macro hoặc đối tượng nhúng.',
  'DOCX contains a linked external resource': 'Tệp DOCX có liên kết tới tài nguyên bên ngoài, hệ thống không nhận.',
  'DOCX expanded content exceeds 20 MB': 'Nội dung tệp DOCX sau khi giải nén vượt quá 20 MB.',
  'Could not read the DOCX document': 'Không đọc được tệp DOCX.',
  'Invalid PPTX file': 'Tệp PPTX không hợp lệ.',
  'PPTX macros and embedded objects are not accepted': 'Không nhận tệp PPTX có macro hoặc đối tượng nhúng.',
  'PPTX contains a linked external resource': 'Tệp PPTX có liên kết tới tài nguyên bên ngoài, hệ thống không nhận.',
  'PowerPoint must be between 1 byte and 10 MB': 'Tệp PowerPoint phải nhỏ hơn 10 MB.',
  'PowerPoint must contain 1 to 50 slides': 'Tệp PowerPoint phải có từ 1 đến 50 trang chiếu.',
  'Could not read PowerPoint': 'Không đọc được tệp PowerPoint.',
  'Word template not found': 'Không tìm thấy tài liệu Word của mẫu này.',
  'AI CV support returned an invalid proposal. Please try again.': 'AI chưa trả về gợi ý CV hợp lệ. Vui lòng thử lại.',
  'AI provider failed or returned an invalid result. Retry the request or check provider configuration.':
      'AI chưa trả về kết quả hợp lệ. Vui lòng thử lại.',
  'Invalid email or password': 'Email hoặc mật khẩu không đúng.',
  'Verify your email or contact support about your account status':
      'Tài khoản chưa xác minh email hoặc đang bị khóa. Vui lòng xác minh email trước khi đăng nhập.',
  'Wait 60 seconds before requesting a new code': 'Vui lòng đợi 60 giây trước khi yêu cầu mã mới.',
  'Verification attempt limit reached; request a new code': 'Bạn đã nhập sai quá số lần cho phép. Hãy gửi lại mã mới.',
  'AI token quota exceeded; upgrade your subscription or wait for the next quota period':
      'Bạn đã dùng hết lượt AI của gói hiện tại trong kỳ này. Hãy nâng cấp gói hoặc đợi kỳ sau.',
  'Confirm the CV before analysis': 'Hãy xác nhận (lưu hoàn tất) CV trước khi đánh giá.',
  // CV from a JD (/resumes/generation) and the CV identity checks.
  'JD files must be PDF or DOCX': 'Tệp JD phải là PDF hoặc DOCX.',
  'Choose an existing job or enter a custom JD': 'Hãy chọn một việc làm có sẵn hoặc dán JD của bạn.',
  'Job is no longer available': 'Tin tuyển dụng này không còn hoạt động. Hãy chọn việc khác.',
  'No suitable CV templates are available for this language':
      'Chưa có mẫu CV phù hợp cho ngôn ngữ này. Hãy chọn ngôn ngữ khác hoặc liên hệ quản trị viên.',
  'A CV has already been generated for this session': 'Phiên này đã tạo CV. Hãy mở CV đã tạo để chỉnh sửa.',
  'Choose a recommended CV template': 'Hãy chọn một trong các mẫu CV được đề xuất.',
  'Select an available CV template for this session': 'Mẫu CV đã chọn không còn dùng được. Hãy quay lại chọn mẫu khác.',
  'Regeneration is available only before confirming the CV': 'Chỉ tạo lại được khi CV chưa được xác nhận.',
  'The job description contains no readable text': 'Không đọc được nội dung trong JD. Hãy dán JD dạng văn bản.',
  'Add CV facts such as a summary, skills, education or work experience':
      'Hãy nhập ít nhất một thông tin cho CV, ví dụ giới thiệu, kỹ năng, học vấn hoặc kinh nghiệm.',
  'Invalid CV photo': 'Ảnh CV không hợp lệ. Hãy chọn ảnh JPG hoặc PNG khác.',
  'Review and complete CV content before confirmation': 'Hãy điền nội dung CV trước khi xác nhận.',
};

/// Backend messages with a variable part, such as the plan codes a CV template needs.
final _withValues = <(RegExp, String Function(RegExpMatch))>[
  (RegExp(r'^This CV template requires an active subscription: (.+)$'),
      (m) => 'Mẫu CV này chỉ dùng được với gói ${m[1]!.trim()}. Hãy nâng cấp gói hoặc chuyển CV sang mẫu khác.'),
  (RegExp(r'^This CV template is not available in your current subscription package \((.+)\)$'),
      (m) => 'Mẫu CV này không có trong gói hiện tại của bạn (${m[1]!.trim()}). Hãy nâng cấp gói hoặc chuyển CV sang mẫu khác.'),
];

/// AI failures come from many places in the backend (task queue, provider, quota checks) and their wording
/// changes, so they are matched loosely, as on the web. The first match wins.
final _aiMessages = <(RegExp, String Function(RegExpMatch))>[
  (RegExp('learning guidance|learning item|missing JD skill|Missing-skill guidance', caseSensitive: false),
      (_) => 'AI chưa tạo đủ hướng dẫn học cho từng kỹ năng còn thiếu trong JD. Vui lòng thử lại.'),
  (RegExp('roadmap|skill gaps', caseSensitive: false), (_) => 'AI trả về lộ trình học chưa hợp lệ. Vui lòng thử lại.'),
  (RegExp('^Feature token quota exceeded', caseSensitive: false),
      (_) => 'Tính năng này đã dùng hết hạn mức AI riêng của gói trong kỳ này, nên chưa chạy được dù ví vẫn còn token. Hãy nâng cấp gói hoặc đợi kỳ sau.'),
  (RegExp('^AI token quota exceeded', caseSensitive: false),
      (_) => 'Bạn đã dùng hết token AI của gói trong kỳ này. Hãy nâng cấp gói, nạp thêm token hoặc đợi kỳ sau.'),
  (RegExp('^AI API call quota exceeded', caseSensitive: false),
      (_) => 'Bạn đã dùng hết số lượt gọi AI của gói trong kỳ này. Hãy nâng cấp gói hoặc đợi kỳ sau.'),
  (RegExp('quota is not configured', caseSensitive: false), (_) => 'Gói hiện tại chưa được cấu hình hạn mức AI. Vui lòng liên hệ quản trị viên.'),
  (RegExp('paid AI plan or sufficient purchased tokens', caseSensitive: false), (_) => 'Cần gói AI trả phí hoặc mua thêm token để dùng tính năng này.'),
  (RegExp(r'temporarily unavailable \(HTTP (\d{3})\)', caseSensitive: false),
      (m) => 'Dịch vụ AI đang tạm thời gián đoạn (mã ${m[1]}). Vui lòng thử lại sau ít phút.'),
  (RegExp('AI provider (returned HTTP|request failed)', caseSensitive: false), (_) => 'Dịch vụ AI đang gặp sự cố. Vui lòng thử lại sau ít phút.'),
  (RegExp('timed out|timeout', caseSensitive: false), (_) => 'AI xử lý quá lâu nên đã dừng. Vui lòng thử lại.'),
  (RegExp('^AI task was cancelled', caseSensitive: false), (_) => 'Tác vụ AI đã bị dừng.'),
  (RegExp(r'exceeds [\d,]+ characters', caseSensitive: false), (_) => 'Nội dung gửi cho AI quá dài. Hãy rút gọn rồi thử lại.'),
  (RegExp('token limit before finishing', caseSensitive: false), (_) => 'Kết quả AI quá dài nên chưa hoàn tất. Vui lòng thử lại.'),
  (RegExp(r'\bAI\b.*\b(disabled|not configured|unavailable)\b|runtime configuration is unavailable', caseSensitive: false),
      (_) => 'Tính năng AI đang tắt hoặc chưa được cấu hình trên hệ thống. Vui lòng liên hệ quản trị viên.'),
  (RegExp('invalid|validation failed|could not finish|returned', caseSensitive: false), (_) => 'AI chưa trả về kết quả hợp lệ. Vui lòng thử lại.'),
];

/// An English backend sentence about AI: no Vietnamese letters, mentions AI, a model, quota, tokens…
bool _englishAiMessage(String text) =>
    RegExp(r'\b(AI|model|provider|quota|token|embedding|roadmap|guidance|skill gaps)\b', caseSensitive: false).hasMatch(text) &&
    !RegExp('[àáảãạăằắẳẵặâầấẩẫậđèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵ]', caseSensitive: false).hasMatch(text);

/// Other errors a candidate can meet, matched by their stable part; first match wins.
const _patterns = <(String, String)>[
  // AI
  ('AI task is already running', 'AI đang xử lý một yêu cầu khác của bạn. Hãy đợi xong hoặc bấm Dừng AI rồi thử lại.'),
  ('Question generation is busy', 'Hệ thống đang tạo nhiều bài kiểm tra. Vui lòng thử lại sau ít phút.'),
  ('AI task was cancelled', 'Đã dừng tác vụ AI.'),
  ('AI is disabled', 'Tính năng AI đang tắt trên máy chủ. Vui lòng thử lại sau.'),
  ('A paid AI plan or sufficient purchased tokens', 'Cần gói trả phí hoặc đủ token đã mua để tạo lộ trình học.'),
  ('Feature unavailable in this subscription', 'Gói hiện tại chưa có tính năng này.'),
  ('output token limit', 'Nội dung quá dài nên AI chưa trả lời hết. Hãy rút ngắn rồi thử lại.'),
  // Account
  ('Invalid or expired verification code', 'Mã xác minh không đúng hoặc đã hết hạn.'),
  ('Email not registered', 'Email này chưa đăng ký tài khoản.'),
  ('Email not verified', 'Email chưa được xác minh. Hãy xác minh email trước.'),
  ('Password reset is not available', 'Tài khoản này không đặt lại mật khẩu được. Vui lòng liên hệ hỗ trợ.'),
  ('Account is not active', 'Tài khoản đang bị khóa. Vui lòng liên hệ hỗ trợ.'),
  ('Wait 60 seconds before requesting a new reset link', 'Vui lòng đợi 60 giây trước khi yêu cầu liên kết mới.'),
  ('Invalid or expired reset token', 'Liên kết đặt lại mật khẩu không đúng hoặc đã hết hạn.'),
  ('at least 10 characters', 'Mật khẩu mới cần ít nhất 10 ký tự.'),
  ('confirmation do not match', 'Hai mật khẩu mới chưa giống nhau.'),
  ('Password must fit within 72', 'Mật khẩu quá dài.'),
  ('Too many attempts', 'Bạn thử quá nhiều lần. Vui lòng đợi ít phút rồi thử lại.'),
  ('Email delivery', 'Máy chủ chưa gửi được email. Vui lòng thử lại sau.'),
  ('Email could not be sent', 'Máy chủ chưa gửi được email. Vui lòng thử lại sau.'),
  ('Manage your password through', 'Tài khoản này đăng nhập bằng Google nên không đổi mật khẩu ở đây được.'),
  ('Current password is incorrect', 'Mật khẩu hiện tại không đúng.'),
  // Profile and matching
  ('Complete your career profile', 'Hãy hoàn thiện hồ sơ nghề nghiệp trước.'),
  ('Set a positive monthly expectedSalary', 'Hãy nhập mức lương mong muốn trong hồ sơ nghề nghiệp.'),
  ('Set expectedSalary', 'Hãy nhập mức lương mong muốn trong hồ sơ nghề nghiệp.'),
  ('At least one confirmed CV is required', 'Bạn cần ít nhất một CV đã xác nhận.'),
  ('This CV is unavailable', 'CV này không còn dùng được. Hãy chọn một CV đã xác nhận khác.'),
  ('No active, unexpired source', 'Tin tuyển dụng này đã hết hạn hoặc không còn nguồn.'),
  // CV
  ('Review and complete CV content', 'CV còn thiếu nội dung. Hãy bổ sung rồi xác nhận lại.'),
  ('Only a confirmed CV may be primary', 'Chỉ CV đã xác nhận mới đặt làm CV chính được.'),
  ('This CV template is not available', 'Mẫu CV này không có trong gói của bạn. Hãy chọn mẫu khác hoặc nâng cấp gói.'),
  ('CV exceeds 10 MB', 'Tệp CV vượt quá 10 MB.'),
  ('CV exceeds 50 pages', 'CV vượt quá 50 trang.'),
  ('Supported CV formats', 'Chỉ nhận tệp PDF, DOCX, TXT, PNG hoặc JPEG.'),
  ('Encrypted PDFs', 'PDF có mật khẩu chưa được hỗ trợ.'),
  ('Image CVs require', 'Máy chủ chưa bật đọc CV từ ảnh. Hãy dùng PDF hoặc DOCX.'),
  ('CV extension and MIME type do not match', 'Định dạng tệp không khớp với nội dung. Hãy chọn tệp khác.'),
  ('signature', 'Tệp CV bị lỗi hoặc không đúng định dạng.'),
  ('Confirm the latest CV content before exporting', 'Hãy xác nhận CV trước khi tải PDF.'),
  ('PDF export is busy', 'Máy chủ đang xuất nhiều PDF. Vui lòng thử lại sau ít phút.'),
  ('PDF renderer', 'Máy chủ chưa xuất được PDF. Vui lòng thử lại sau.'),
  ('PDF export', 'Chưa xuất được PDF. Vui lòng thử lại.'),
  ('Confirm CV data', 'Hãy xác nhận nội dung CV trước.'),
  // Assessments and roadmaps
  ('Complete a CV/JD assessment before', 'Hãy làm bài kiểm tra theo CV và công việc này trước khi tạo lộ trình.'),
  ('Assessment must be completed', 'Hãy hoàn thành bài kiểm tra trước khi tạo lộ trình.'),
  ('Generate and complete a new assessment', 'CV hoặc công việc đã thay đổi. Hãy làm bài kiểm tra mới.'),
  ('assessment inputs changed', 'CV hoặc công việc đã thay đổi. Hãy tạo bài kiểm tra mới.'),
  ('Learning inputs changed', 'CV hoặc hồ sơ vừa thay đổi. Hãy thử lại.'),
  ('needs extracted skills', 'Công việc này chưa có danh sách kỹ năng để tạo bài kiểm tra.'),
  ('no structured', 'Công việc này chưa có danh sách kỹ năng để so sánh.'),
  ('paste 30-50000 characters', 'Nội dung JD cần từ 30 đến 50.000 ký tự.'),
  ('Assessment time has expired', 'Đã hết giờ làm bài. Hãy nộp bài để xem kết quả.'),
  ('Assessment already submitted', 'Bài này đã nộp.'),
  ('Answer all questions before submitting', 'Hãy trả lời hết các câu hỏi trước khi nộp.'),
  ('Complete prerequisite nodes first', 'Hãy hoàn thành kỹ năng cần học trước.'),
  ('Reset dependent nodes first', 'Hãy đưa các kỹ năng học sau về chưa học trước.'),
  // Consultation
  ('No paid consultation sessions remain', 'Bạn đã hết lượt tư vấn. Hãy mua thêm gói.'),
  ('Purchase a consultation session pack', 'Hãy mua gói tư vấn còn lượt trước khi đặt lịch.'),
  ('Choose an available slot', 'Khung giờ này không còn trống. Hãy chọn giờ khác.'),
  ('15 minute break', 'Khung giờ này quá sát một buổi khác. Hãy chọn giờ khác.'),
  ('unavailable during this time', 'Bạn hoặc tư vấn viên đã bận trong khung giờ này. Hãy chọn giờ khác.'),
  ('does not support the target role', 'Tư vấn viên không hỗ trợ vị trí này. Hãy chọn người khác.'),
  ('Select a confirmed CV for this consultation', 'Hãy chọn một CV đã xác nhận.'),
  ('Consultation must start in the future', 'Hãy chọn thời gian trong tương lai.'),
  ('already started', 'Buổi tư vấn đã bắt đầu nên không hủy được.'),
  ('already been reviewed', 'Bạn đã đánh giá buổi tư vấn này.'),
  ('has not ended yet', 'Buổi tư vấn chưa kết thúc.'),
  ('Only a pending or accepted booking', 'Lịch này không còn hủy được.'),
  ('being updated', 'Dữ liệu đang được cập nhật. Vui lòng thử lại.'),
  // Payment and support
  ('Only pending payment orders', 'Đơn này không còn chờ thanh toán.'),
  ('SePay', 'Cổng thanh toán đang tạm ngưng. Vui lòng thử lại sau.'),
  ('Payment total exceeds', 'Số tiền vượt mức hỗ trợ. Hãy chọn thời hạn ngắn hơn.'),
  ('Ticket is closed', 'Yêu cầu này đã đóng nên không trả lời được nữa.'),
  ('Resource not found', 'Không tìm thấy nội dung này. Có thể nó đã bị xóa.'),
];

String translateApiError(String detail, {required bool vi}) {
  if (!vi) return detail;
  final exact = _known[detail];
  if (exact != null) return exact;
  for (final (pattern, format) in _withValues) {
    final match = pattern.firstMatch(detail);
    if (match != null) return format(match);
  }
  for (final (part, text) in _patterns) {
    if (detail.toLowerCase().contains(part.toLowerCase())) return text;
  }
  if (_englishAiMessage(detail)) {
    for (final (pattern, format) in _aiMessages) {
      final match = pattern.firstMatch(detail);
      if (match != null) return format(match);
    }
    return 'AI chưa xử lý xong yêu cầu. Vui lòng thử lại sau.';
  }
  return detail;
}
