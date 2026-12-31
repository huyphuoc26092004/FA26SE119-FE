# Thông báo và xác nhận trong frontend

`NotificationHost` được gắn một lần ở `src/app/App.tsx`. Các trang và service dùng chung `src/app/notifications.ts`. Không dùng hộp thoại JavaScript mặc định trong mã ứng dụng.

## Cách dùng

```ts
import { dialogs, notifyFailure, toast } from '../../app/notifications';

const progress = toast.loading('Đang lưu…');
try {
  await saveChanges();
  toast.update(progress, 'Đã lưu thay đổi.', 'success');
} catch (error) {
  notifyFailure(error, 'Không thể lưu thay đổi.', progress);
}

await dialogs.confirm({
  title: 'Xóa CV',
  message: 'CV và thông tin liên quan sẽ bị xóa vĩnh viễn.',
  tone: 'danger',
  confirmLabel: 'Xóa CV',
  onConfirm: async () => {
    await deleteResume(id);
    toast.success('Đã xóa CV.');
  },
});

const description = await dialogs.input({
  title: 'Báo lỗi',
  message: 'Mô tả vấn đề bạn gặp phải.',
  inputLabel: 'Mô tả',
});
if (description === null) return;
```

- Toast thông thường tự đóng sau 4,5 giây. Toast đang xử lý giữ nguyên đến khi cập nhật hoặc đóng thủ công. Dùng `notifyFailure(error, fallback)` với câu thông báo an toàn, không đưa lỗi thô, token hay mật khẩu vào toast.
- Dùng `onConfirm` với thao tác bất đồng bộ cần giữ dialog mở và khóa hai nút đến lúc xử lý xong. Với thao tác nhẹ có thể dùng `if (await dialogs.confirm(...))`.
- Dùng `AbortSignal` khi vòng đời của dialog gắn với màn hình hoặc thời hạn xử lý. `useUnsavedNavigation` có sẵn cho luồng rời trang trong ứng dụng. Cảnh báo đóng tab và tải lại vẫn dùng cơ chế `beforeunload` của trình duyệt.
- Lỗi validation hiển thị cạnh trường. Các modal chuyên biệt có nhiều trường, bản xem trước hay nội dung nghiệp vụ riêng giữ UI hiện có.

## Phạm vi thay đổi

- **Hạ tầng:** `App.tsx`, `NotificationHost.tsx`, `notifications.ts`, `queryClient.ts`, `apiClient.ts`, `useUnsavedNavigation.ts`.
- **Admin:** Toast chung ở dashboard, hỗ trợ, thông báo, cấu hình AI, crawl, tài liệu, quota và quản lý tài khoản. Xác nhận mẫu CV và thao tác xóa hoặc đặt lại mật khẩu. Mật khẩu tạm hiển thị trong dialog riêng để quản trị viên chủ động đóng.
- **Ứng viên:** Toast chung ở tài khoản, việc làm, so khớp, phân tích CV và hỗ trợ ứng tuyển. Dialog dùng cho JD sắp hết hạn, xóa CV hoặc bản nháp, thay đổi điểm kỹ năng, nộp bài, chỉnh sửa Word, hủy gói và nhập nội dung báo lỗi.
- **Tư vấn viên:** Dùng cùng dialog xác nhận đồng ý, từ chối, hủy lịch và đóng tư vấn. Thành công và lỗi cập nhật lịch đi qua Toast chung.
- **Kiểm thử:** `tests/job-deadline.test.mjs` kiểm tra quyết định tiếp tục hoặc hủy, ngưỡng thời gian, chặn lời gọi dialog trùng, hủy qua signal, cập nhật và chống trùng toast.

## Danh sách file

- `src/app/App.tsx`
- `src/app/NotificationHost.tsx`
- `src/app/notifications.ts`
- `src/app/queryClient.ts`
- `src/services/apiClient.ts`
- `src/utils/useUnsavedNavigation.ts`
- `src/utils/jobDeadline.ts`
- `src/components/admin/AdminKit.tsx`
- `src/components/consultation/ConsultantKit.tsx`
- `src/components/consultation/ConsultantBookingManager.tsx`
- `src/components/consultation/ConsultationAdviceBuilder.tsx`
- `src/components/resume/EditableCvDocument.tsx`
- `src/components/resume/WordDocumentEditor.tsx`
- `src/pages/admin/AdminDashboardPage.tsx`
- `src/pages/admin/AdminSupportPage.tsx`
- `src/pages/admin/AiConfigPage.tsx`
- `src/pages/admin/AnnouncementsPage.tsx`
- `src/pages/admin/JobCrawlManagementPage.tsx`
- `src/pages/admin/KnowledgeBasePage.tsx`
- `src/pages/admin/ResumeTemplateEditorPage.tsx`
- `src/pages/admin/ResumeTemplateManagementPage.tsx`
- `src/pages/admin/SubscriptionQuotaManagementPage.tsx`
- `src/pages/admin/UserDetailsPage.tsx`
- `src/pages/admin/UserManagementPage.tsx`
- `src/pages/admin/template/TemplateEditor.tsx`
- `src/pages/shared/AccountPage.tsx`
- `src/pages/consultant/ConsultationDetailsPage.tsx`
- `src/pages/consultant/ConsultationListPage.tsx`
- `src/pages/candidate/AiResumeGenerationPage.tsx`
- `src/pages/candidate/ApplicationAssistancePage.tsx`
- `src/pages/candidate/CvJobFitPage.tsx`
- `src/pages/candidate/JobDetailsPage.tsx`
- `src/pages/candidate/JobMatchPage.tsx`
- `src/pages/candidate/JobsPage.tsx`
- `src/pages/candidate/LearningPathPage.tsx`
- `src/pages/candidate/ResumeAnalysisPage.tsx`
- `src/pages/candidate/ResumeBuilderPage.tsx`
- `src/pages/candidate/ResumeDetailsPage.tsx`
- `src/pages/candidate/ResumesPage.tsx`
- `src/pages/candidate/ResumeTemplatePickerPage.tsx`
- `src/pages/candidate/SkillAssessmentPage.tsx`
- `src/pages/candidate/SubscriptionPage.tsx`
- `src/pages/candidate/application/SavedApplicationsList.tsx`
- `src/pages/candidate/assistant/AssistantChatWidget.tsx`
- `src/pages/candidate/assistant/AssistantSidebar.tsx`
- `src/pages/candidate/skill-assessment/SkillTestPage.tsx`
- `tests/job-deadline.test.mjs`
- `tests/notification-test-modules.mjs`
- `tests/assistant-widget.test.mjs`
- `tests/ats-resource-selection.test.mjs`
- `tests/booking-expertise.test.mjs`
- `tests/matching-jobs-page.test.mjs`
- `tests/resume-analysis-selection.test.mjs`
- `tests/resume-pdf-page.test.mjs`
- `docs/frontend-notifications.md`
