/// Backend error texts (ProblemDetail.detail, always English) in Vietnamese.
/// The first group is the same table as the web app (authService.ts).
const _known = <String, String>{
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
  'Feature token quota exceeded': 'Bạn đã dùng hết lượt AI cho tính năng này trong kỳ này. Hãy nâng cấp gói hoặc đợi kỳ sau.',
  'Confirm the CV before analysis': 'Hãy xác nhận (lưu hoàn tất) CV trước khi đánh giá.',
};

/// Other errors a candidate can meet, matched by their stable part; first match wins.
const _patterns = <(String, String)>[
  // AI
  ('AI task is already running', 'AI đang xử lý một yêu cầu khác của bạn. Hãy đợi xong hoặc bấm Dừng AI rồi thử lại.'),
  ('Question generation is busy', 'Hệ thống đang tạo nhiều bài kiểm tra. Vui lòng thử lại sau ít phút.'),
  ('AI task was cancelled', 'Đã dừng tác vụ AI.'),
  ('AI is disabled', 'Tính năng AI đang tắt trên máy chủ. Vui lòng thử lại sau.'),
  ('A paid AI plan or sufficient purchased tokens', 'Cần gói trả phí hoặc đủ token đã mua để tạo lộ trình học.'),
  ('Feature unavailable in this subscription', 'Gói hiện tại chưa có tính năng này.'),
  ('quota exceeded', 'Bạn đã dùng hết token AI trong kỳ này. Hãy nâng cấp gói, nạp token hoặc đợi kỳ sau.'),
  ('The AI provider', 'Dịch vụ AI đang lỗi. Vui lòng thử lại sau.'),
  ('AI returned', 'AI chưa trả về kết quả hợp lệ. Vui lòng thử lại.'),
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
  for (final (part, text) in _patterns) {
    if (detail.toLowerCase().contains(part.toLowerCase())) return text;
  }
  return detail;
}
