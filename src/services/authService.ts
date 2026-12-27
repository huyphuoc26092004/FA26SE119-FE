import axios from 'axios';
import { apiClient } from './apiClient';
import type { User, UserRole } from '../types/domain';

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
  tokenType: string;
  expiresIn: number;
}

export interface GoogleEmailVerification {
  emailVerificationRequired: true;
  email: string;
  verificationCodeSent: boolean;
  developmentCode?: string;
  message?: string;
}

export type GoogleLoginResponse = AuthTokens | GoogleEmailVerification;

// Accept only the two backend contracts; a partial token response must never create a session.
function googleLoginResponse(value: unknown): GoogleLoginResponse {
  const invalid = () => new Error('Phản hồi đăng nhập Google không hợp lệ. Vui lòng thử lại.');
  if (!value || typeof value !== 'object') throw invalid();
  const data = value as Record<string, unknown>;
  if (data.emailVerificationRequired === true) {
    if (
      typeof data.email !== 'string' ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email) ||
      typeof data.verificationCodeSent !== 'boolean' ||
      (data.developmentCode !== undefined &&
        (typeof data.developmentCode !== 'string' || !/^\d{6}$/.test(data.developmentCode))) ||
      data.accessToken !== undefined ||
      data.refreshToken !== undefined
    )
      throw invalid();
    return {
      emailVerificationRequired: true,
      email: data.email,
      verificationCodeSent: data.verificationCodeSent,
      ...(typeof data.developmentCode === 'string'
        ? { developmentCode: data.developmentCode }
        : {}),
      ...(typeof data.message === 'string' ? { message: data.message } : {}),
    };
  }
  if (
    data.emailVerificationRequired !== undefined ||
    typeof data.accessToken !== 'string' ||
    !data.accessToken.trim() ||
    typeof data.refreshToken !== 'string' ||
    !data.refreshToken.trim() ||
    typeof data.tokenType !== 'string' ||
    data.tokenType.toLowerCase() !== 'bearer' ||
    typeof data.expiresIn !== 'number' ||
    !Number.isFinite(data.expiresIn) ||
    data.expiresIn <= 0
  )
    throw invalid();
  return {
    accessToken: data.accessToken,
    refreshToken: data.refreshToken,
    tokenType: data.tokenType,
    expiresIn: data.expiresIn,
  };
}

interface RegisterResponse {
  message: string;
  expiresIn?: number;
  developmentCode?: string;
}

interface ProfileResponse {
  id: string;
  email: string;
  full_name: string;
  avatar_url?: string | null;
  role: UserRole;
  status: string;
  email_verified_at?: string | null;
  created_at?: string | null;
}

interface ProblemDetail {
  status?: number;
  detail?: string;
  errors?: string[];
}

const toUser = (profile: ProfileResponse): User => ({
  id: profile.id,
  name: profile.full_name,
  email: profile.email,
  role: profile.role,
  isVerified: Boolean(profile.email_verified_at),
  avatar: profile.avatar_url ?? undefined,
  createdAt: profile.created_at ?? undefined,
});

const knownMessages: Record<string, string> = {
  'Google sign-in is not configured':
    'Backend chưa cấu hình đăng nhập Google. Vui lòng liên hệ quản trị viên.',
  'Invalid Google ID token':
    'Phiên đăng nhập Google không hợp lệ hoặc đã hết hạn. Vui lòng đăng nhập lại.',
  'Google ID token claims are invalid':
    'Phiên đăng nhập Google không hợp lệ. Vui lòng đăng nhập lại.',
  'Google token authorized party mismatch':
    'Tài khoản Google không được xác thực cho ứng dụng này.',
  'Google account email is unavailable': 'Không lấy được email đã xác minh từ tài khoản Google.',
  'Google account is suspended or deleted':
    'Tài khoản này đã bị khóa hoặc xóa. Vui lòng liên hệ hỗ trợ.',
  'This email already has an account; use its existing sign-in method':
    'Email này đã đăng ký bằng phương thức khác. Vui lòng dùng cách đăng nhập đã đăng ký hoặc đặt lại mật khẩu.',
  'AI CV support returned an invalid proposal. Please try again.':
    'AI chưa trả về gợi ý CV hợp lệ. Vui lòng thử lại.',
  'AI provider failed or returned an invalid result. Retry the request or check provider configuration.':
    'AI chưa trả về kết quả hợp lệ. Vui lòng thử lại.',
  'Invalid email or password': 'Email hoặc mật khẩu không đúng.',
  'Verify your email or contact support about your account status':
    'Tài khoản chưa xác minh email hoặc đang bị khóa. Vui lòng xác minh email trước khi đăng nhập.',
  'Wait 60 seconds before requesting a new code': 'Vui lòng đợi 60 giây trước khi yêu cầu mã mới.',
  'Verification attempt limit reached; request a new code': 'Bạn đã nhập sai quá số lần cho phép. Hãy gửi lại mã mới.',
  'AI is disabled. Enable Ollama and start its local container with the configured model.':
    'Backend đang tắt AI (AI_ENABLED=false). Bật Ollama và đặt AI_ENABLED=true trong .env của backend rồi chạy lại.',
  'AI token quota exceeded; upgrade your subscription or wait for the next quota period':
    'Bạn đã dùng hết lượt AI của gói hiện tại trong kỳ này. Hãy nâng cấp gói hoặc đợi kỳ sau.',
  'Confirm the CV before analysis': 'Hãy xác nhận (lưu hoàn tất) CV trước khi đánh giá.',
  // Tạo CV theo JD (/resumes/generation) và kiểm tra thông tin cá nhân của CV.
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
  // Trang admin tạo/sửa mẫu CV từ tài liệu Word/PowerPoint.
  'Add a name field to the Word template before saving':
    'Tài liệu mẫu chưa có trường Họ và tên. Bấm "Sửa tài liệu", chèn trường Họ và tên ({{fullName}}) rồi lưu lại.',
  'Add the {{fullName}} field to the PowerPoint template before saving':
    'Tài liệu PowerPoint chưa có trường Họ và tên ({{fullName}}). Hãy chèn trường này rồi lưu lại.',
  'Editable templates accept DOCX, PPTX and PDF files': 'Mẫu tài liệu chỉ nhận tệp DOCX, PPTX hoặc PDF.',
  'Expected a DOCX or PPTX document': 'Hãy chọn tệp DOCX hoặc PPTX.',
  'Upload a DOCX or PPTX document': 'Hãy tải lên tệp DOCX hoặc PPTX.',
  'Invalid template document filename': 'Tên tệp tài liệu mẫu không hợp lệ.',
  'Invalid DOCX document': 'Tệp DOCX không hợp lệ.',
  'Invalid or encrypted DOCX document signature': 'Tệp DOCX không hợp lệ hoặc đã đặt mật khẩu.',
  'DOCX has no editable content': 'Tệp DOCX không có nội dung chỉnh sửa được.',
  'DOCX is missing its Word document structure': 'Tệp DOCX bị thiếu cấu trúc tài liệu Word.',
  'DOCX macros and embedded objects are not accepted': 'Không nhận tệp DOCX có macro hoặc đối tượng nhúng.',
  'DOCX contains a linked external resource': 'Tệp DOCX có liên kết tới tài nguyên bên ngoài, hệ thống không nhận.',
  'DOCX expanded content exceeds 20 MB': 'Nội dung tệp DOCX sau khi giải nén vượt quá 20 MB.',
  'Could not read the DOCX document': 'Không đọc được tệp DOCX.',
  'Could not read the Word template': 'Không đọc được tài liệu mẫu Word.',
  'Word template contains too many paragraphs': 'Tài liệu mẫu Word có quá nhiều đoạn văn.',
  'Word template has too many nested tables': 'Tài liệu mẫu Word có quá nhiều bảng lồng nhau.',
  'Template document contains too many text runs': 'Tài liệu mẫu có quá nhiều đoạn chữ định dạng khác nhau.',
  'Template document must contain between 1 and 10 pages': 'Tài liệu mẫu phải có từ 1 đến 10 trang.',
  'Converted template exceeds 2000 editable blocks': 'Tài liệu sau khi chuyển đổi vượt quá 2000 khối chỉnh sửa.',
  'Converted template text exceeds 100000 characters': 'Tài liệu sau khi chuyển đổi vượt quá 100.000 ký tự.',
  'Invalid PPTX file': 'Tệp PPTX không hợp lệ.',
  'PPTX macros and embedded objects are not accepted': 'Không nhận tệp PPTX có macro hoặc đối tượng nhúng.',
  'PPTX contains a linked external resource': 'Tệp PPTX có liên kết tới tài nguyên bên ngoài, hệ thống không nhận.',
  'PowerPoint must be between 1 byte and 10 MB': 'Tệp PowerPoint phải nhỏ hơn 10 MB.',
  'PowerPoint must contain 1 to 50 slides': 'Tệp PowerPoint phải có từ 1 đến 50 trang chiếu.',
  'Encrypted PDF templates are not supported': 'Không hỗ trợ tệp PDF đã đặt mật khẩu.',
  'PDF to PowerPoint conversion supports 1 to 10 pages': 'Chỉ chuyển được PDF từ 1 đến 10 trang sang PowerPoint.',
  'Could not convert PDF to PowerPoint': 'Không chuyển được PDF sang PowerPoint.',
  'CSS cannot contain placeholders': 'CSS không được chứa mã trường {{…}}.',
  'Template language must be vi, en or both': 'Ngôn ngữ mẫu phải là Tiếng Việt, English hoặc cả hai.',
  'allowedTierCodes must contain at least one subscription tier code': 'Hãy chọn ít nhất một gói được dùng mẫu này.',
  'Word template not found': 'Không tìm thấy tài liệu Word của mẫu này.',
};

/** Backend messages that carry a variable part, such as the plan codes a CV template needs. */
const patternMessages: [RegExp, (match: RegExpMatchArray) => string][] = [
  [/^This CV template requires an active subscription: (.+)$/,
    (m) => `Mẫu CV này chỉ dùng được với gói ${m[1].trim()}. Hãy nâng cấp gói hoặc chuyển CV sang mẫu khác.`],
  [/^This CV template is not available in your current subscription package \((.+)\)$/,
    (m) => `Mẫu CV này không có trong gói hiện tại của bạn (${m[1].trim()}). Hãy nâng cấp gói hoặc chuyển CV sang mẫu khác.`],
];

/**
 * AI failures come from many places in the backend (task queue, provider gateway, quota checks) and their
 * wording changes, so they are matched loosely. Order matters: the first match wins.
 */
const aiMessages: [RegExp, (match: RegExpMatchArray) => string][] = [
  // Roadmap output checks: the AI skipped, repeated or added a skill compared with the JD's missing skills.
  [/learning guidance|learning item|missing JD skill|Missing-skill guidance/i,
    () => 'AI chưa tạo đủ hướng dẫn học cho từng kỹ năng còn thiếu trong JD. Vui lòng thử lại.'],
  [/roadmap|skill gaps/i, () => 'AI trả về lộ trình học chưa hợp lệ. Vui lòng thử lại.'],
  [/^Feature token quota exceeded/i,
    () => 'Tính năng này đã dùng hết hạn mức AI riêng của gói trong kỳ này, nên chưa chạy được dù ví vẫn còn token. Hãy nâng cấp gói hoặc đợi kỳ sau.'],
  [/^AI token quota exceeded/i,
    () => 'Bạn đã dùng hết token AI của gói trong kỳ này. Hãy nâng cấp gói, nạp thêm token hoặc đợi kỳ sau.'],
  [/^AI API call quota exceeded/i,
    () => 'Bạn đã dùng hết số lượt gọi AI của gói trong kỳ này. Hãy nâng cấp gói hoặc đợi kỳ sau.'],
  [/quota is not configured/i, () => 'Gói hiện tại chưa được cấu hình hạn mức AI. Vui lòng liên hệ quản trị viên.'],
  [/paid AI plan or sufficient purchased tokens/i,
    () => 'Cần gói AI trả phí hoặc mua thêm token để dùng tính năng này.'],
  [/temporarily unavailable \(HTTP (\d{3})\)/i,
    (m) => `Dịch vụ AI đang tạm thời gián đoạn (mã ${m[1]}). Vui lòng thử lại sau ít phút.`],
  [/AI provider (returned HTTP|request failed)/i, () => 'Dịch vụ AI đang gặp sự cố. Vui lòng thử lại sau ít phút.'],
  [/timed out|timeout/i, () => 'AI xử lý quá lâu nên đã dừng. Vui lòng thử lại.'],
  [/^AI task was cancelled/i, () => 'Tác vụ AI đã bị dừng.'],
  [/exceeds [\d,]+ characters/i, () => 'Nội dung gửi cho AI quá dài. Hãy rút gọn rồi thử lại.'],
  [/token limit before finishing/i, () => 'Kết quả AI quá dài nên chưa hoàn tất. Vui lòng thử lại.'],
  [/\bAI\b.*\b(disabled|not configured|unavailable)\b|runtime configuration is unavailable/i,
    () => 'Tính năng AI đang tắt hoặc chưa được cấu hình trên hệ thống. Vui lòng liên hệ quản trị viên.'],
  [/invalid|validation failed|could not finish|returned/i, () => 'AI chưa trả về kết quả hợp lệ. Vui lòng thử lại.'],
];

/** True for an English backend sentence about AI (no Vietnamese letters, mentions AI/model/quota…). */
const englishAiMessage = (text: string) =>
  /\b(AI|model|provider|quota|token|embedding|roadmap|guidance|skill gaps)\b/i.test(text)
  && !/[àáảãạăằắẳẵặâầấẩẫậđèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵ]/i.test(text);

export function translateDetail(detail: string): string {
  if (knownMessages[detail]) return knownMessages[detail];
  for (const [pattern, format] of patternMessages) {
    const match = detail.match(pattern);
    if (match) return format(match);
  }
  if (englishAiMessage(detail)) {
    for (const [pattern, format] of aiMessages) {
      const match = detail.match(pattern);
      if (match) return format(match);
    }
    return 'AI chưa xử lý xong yêu cầu. Vui lòng thử lại sau.';
  }
  return detail;
}

/** Turns an Axios/ProblemDetail error from the backend into a message the auth pages can show. */
export function authErrorMessage(error: unknown, fallback: string): string {
  if (axios.isAxiosError(error)) {
    if (!error.response) {
      if (error.code === 'ERR_CANCELED') return 'Yêu cầu đã được hủy.';
      if (error.code === 'ECONNABORTED' || error.code === 'ETIMEDOUT') {
        const path = error.config?.url?.split(/[?#]/, 1)[0] ?? '';
        return /\/matching\/?$/.test(path)
          ? 'Đề xuất việc làm đang mất nhiều thời gian hơn dự kiến. Vui lòng thử lại sau.'
          : 'Yêu cầu xử lý quá lâu. Vui lòng thử lại sau.';
      }
      return 'Không kết nối được hệ thống. Vui lòng thử lại.';
    }
    const data = error.response.data as ProblemDetail | undefined;
    if (error.response.status === 409 && error.config?.url?.startsWith('/auth/register'))
      return 'Email này đã được đăng ký. Vui lòng đăng nhập hoặc dùng email khác.';
    if (data?.errors?.length) return data.errors.join('\n');
    if (data?.detail) return translateDetail(data.detail);
    // No readable body (e.g. a bare 500): axios' own "Request failed with status code …" is English and
    // meaningless to users, so show the caller's message instead.
    return fallback;
  }
  return error instanceof Error ? error.message : fallback;
}

export const authService = {
  register: (body: { email: string; password: string; fullName: string; preferredLanguage: 'vi' | 'en' }) =>
    apiClient.post<RegisterResponse>('/auth/register', body).then((res) => res.data),

  verifyEmail: (email: string, code: string) =>
    apiClient.post<{ message: string }>('/auth/verify-email', { email, code }).then((res) => res.data),

  resendCode: (email: string) =>
    apiClient.post<RegisterResponse>('/auth/resend-code', { email }).then((res) => res.data),

  login: (email: string, password: string) =>
    apiClient.post<AuthTokens>('/auth/login', { email, password }).then((res) => res.data),

  google: (idToken: string): Promise<GoogleLoginResponse> =>
    apiClient
      .post<unknown>('/auth/google', { idToken })
      .then((res) => googleLoginResponse(res.data)),

  // Plain axios so a failed refresh never re-enters the apiClient 401 interceptor.
  refresh: (refreshToken: string) =>
    axios
      .post<AuthTokens>(`${import.meta.env.VITE_API_BASE_URL}/auth/refresh`, { refreshToken })
      .then((res) => res.data),

  logout: () => apiClient.post<{ message: string }>('/auth/logout').then((res) => res.data),

  me: () => apiClient.get<ProfileResponse>('/me').then((res) => toUser(res.data)),

  forgotPassword: (email: string) =>
    apiClient
      .post<{ message: string; expiresIn?: number; developmentToken?: string }>(
        '/auth/forgot-password',
        { email },
      )
      .then((res) => res.data),

  resetPassword: (token: string, newPassword: string) =>
    apiClient
      .post<{ message: string }>('/auth/reset-password', {
        token,
        newPassword,
        newPasswordConfirmation: newPassword,
      })
      .then((res) => res.data),
};
