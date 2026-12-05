# CCV mobile (Flutter)

App cho **ứng viên**, gọi thẳng backend `Intelligent-CV-Matching-AI-Agent-BE` qua REST `/api/v1` (JWT: access 15 phút, refresh 30 ngày, tự làm mới khi gặp 401). Tài khoản cố vấn và quản trị dùng bản web.

## Màn hình

| Phần | Nội dung | API |
| --- | --- | --- |
| Đăng nhập | Google trên Android/iOS, email và mật khẩu, đăng ký bằng mã OTP, quên mật khẩu | `/auth/**`, `/me` |
| Trang chủ | Hồ sơ còn thiếu gì, việc phù hợp, lối tắt tới công cụ AI | `/me/career-profile`, `/matching` |
| Việc làm | Tìm, lọc, gợi ý theo CV, việc đã lưu, độ phù hợp, điểm ATS, ước tính lương, ứng tuyển qua trang gốc | `/jobs/**`, `/saved-jobs`, `/matching`, `/salary-estimations` |
| CV | Tải lên, tự tạo, sửa từng mục, AI gợi ý, xác nhận, phân tích, so với hồ sơ, xem PDF | `/resumes/**` |
| Thư ứng tuyển | AI viết email và thư giới thiệu, hoặc tự viết | `/application-drafts`, `/jobs/{id}/application-drafts` |
| Kiểm tra và lộ trình | Tạo bài, làm bài có giờ, xem kết quả, lộ trình học | `/assessments/**`, `/roadmaps/**`, `/ai-tasks/**` |
| Tư vấn | Mua gói, đặt lịch, Google Meet, đánh giá, xem nhận xét | `/consultation-services`, `/consultation-orders`, `/consultation-bookings`, `/consultants` |
| Trợ lý AI | Trò chuyện, đính kèm CV hoặc việc làm | `/assistant/conversations/**` |
| Gói và thanh toán | Gói dịch vụ, nạp token, SePay, hóa đơn, báo lỗi thanh toán | `/subscriptions/**`, `/token-packs`, `/payments/**`, `/invoices` |
| Tài khoản | Hồ sơ nghề nghiệp, mật khẩu, phiên đăng nhập, thông báo, hỗ trợ, ngôn ngữ, xóa tài khoản | `/me/**`, `/notifications`, `/support/tickets` |

Dữ liệu đọc và ghi theo cùng quy tắc với web (`candidateMappers.ts`), nên sửa ở một bên thì bên kia thấy. Ngoại lệ: thư tự viết chỉ lưu trên điện thoại vì backend chưa có API tạo thư.

## Chạy

```bash
cd mobile
flutter pub get
flutter run                     # chọn máy ảo Android / iPhone simulator / Chrome
```

Địa chỉ backend mặc định: máy ảo Android `http://10.0.2.2:8080/api/v1`, iOS simulator và web `http://localhost:8080/api/v1`.
Nếu app thỉnh thoảng báo không kết nối được dù backend đang chạy, kiểm tra `docker ps`: container `edunexus-app-1` khởi động lại liên tục sẽ chiếm cổng 8080 vài giây mỗi phút. Dừng nó bằng `docker stop edunexus-app-1` khi đang chạy backend ngoài Docker.

Nếu build iOS báo `resource fork, Finder information, or similar detritus not allowed`, đó là do thư mục Documents đồng bộ iCloud. Chép thư mục `mobile` ra ngoài Documents (ví dụ `~/dev/mobile`) rồi chạy ở đó.

Điện thoại thật cần IP của Mac trong cùng Wi-Fi:

```bash
flutter run --dart-define=API_BASE_URL=http://192.168.1.10:8080/api/v1
```

Chạy trên Chrome: backend chỉ cho phép CORS từ `localhost:3000` và `localhost:5173` (`CORS_ALLOWED_ORIGINS` trong `.env`), nên chạy `flutter run -d chrome --web-port 3000` hoặc thêm cổng khác vào biến đó. App Android/iOS không bị CORS.

## Đăng nhập Google

Dùng Web OAuth Client ID trùng với `GOOGLE_CLIENT_ID` của backend. Truyền ID này khi chạy hoặc build app.

- Android cần OAuth Client loại Android trong cùng dự án Google Cloud. Đăng ký package `vn.fa26se119.ccv` và SHA-1 của keystore ký APK. Chạy `gradlew signingReport` (Windows dùng `.\gradlew.bat signingReport`) trong thư mục `android` để lấy SHA-1 tương ứng. [Hướng dẫn Android](https://pub.dev/packages/google_sign_in_android)
- iOS cần OAuth Client loại iOS cho bundle ID `vn.fa26se119.ccvMobile`. Truyền thêm `--dart-define=GOOGLE_IOS_CLIENT_ID=<ios-client-id>` và đặt User-Defined Build Setting `GOOGLE_IOS_REVERSED_CLIENT_ID` của target Runner thành giá trị `REVERSED_CLIENT_ID` tương ứng cho các cấu hình build. [Hướng dẫn iOS](https://pub.dev/packages/google_sign_in_ios)

```bash
flutter run --dart-define=GOOGLE_CLIENT_ID=<web-client-id>
```

## Build APK

```bash
flutter build apk --release --dart-define=API_BASE_URL=http://192.168.1.10:8080/api/v1 --dart-define=GOOGLE_CLIENT_ID=<web-client-id>
# → build/app/outputs/flutter-apk/app-release.apk
```

GitHub Actions: workflow **Flutter APK** chạy khi push lên `main` có thay đổi trong `mobile/`, hoặc bấm *Run workflow* và nhập `api_base_url`. Workflow lấy Web OAuth Client ID từ repository variable `GOOGLE_CLIENT_ID`. SHA-1 đã đăng ký phải khớp với khóa ký APK trên CI.

## Kiểm tra

```bash
flutter analyze
flutter test
```

## Cấu trúc

```
lib/
  core/        config (API URL), theme, api_client (Dio + JWT refresh), api_errors (lỗi backend sang tiếng Việt), json, i18n vi/en
  data/        models, repository (mọi lệnh gọi API), providers (Riverpod), job_filter, job_content
  features/    mỗi phần một thư mục: auth, home, jobs, resumes, learning, consultations, payments, plans, assistant, support, notifications, account
  widgets/     kit.dart (thẻ, nút, ô nhập, bảng chọn) và các ô chọn CV, việc làm, kỹ năng
  app.dart     go_router, thanh tab dưới, thanh báo AI đang chạy
test/          kiểm thử phần đọc và ghi dữ liệu
```
