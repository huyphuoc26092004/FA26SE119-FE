import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import type { ResumeTemplateInput } from '../../types/resumeTemplate';
import {
  createAdminResumeTemplate,
  getAdminResumeTemplateById,
  updateAdminResumeTemplate,
} from '../../services/resumeTemplateAdminService';
import { TemplateEditor } from './template/TemplateEditor';

/** Bản nháp từ "Nhập từ tài liệu" được chuyển sang qua state của router. */
interface EditorLocationState {
  draftHtml?: string;
  draftName?: string;
}

/** Trang tạo / sửa mẫu CV (thay cho popup cũ). Dùng chung cho admin, manager, staff. */
export default function ResumeTemplateEditorPage() {
  const { id } = useParams<{ id: string }>();
  const location = useLocation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const draft = (location.state ?? null) as EditorLocationState | null;
  // /admin/templates/new hoặc /admin/templates/:id/edit → /admin/templates
  const backTo = location.pathname.replace(/\/templates\/.*$/, '/templates');

  const templateQuery = useQuery({
    queryKey: ['admin-resume-template', id],
    queryFn: () => getAdminResumeTemplateById(id!),
    enabled: Boolean(id),
  });

  const goBack = (toast?: string) => navigate(backTo, { state: toast ? { toast } : null });
  const errorText = (err: unknown) => (err instanceof Error ? err.message : String(err));

  const createMutation = useMutation({
    mutationFn: (payload: ResumeTemplateInput) => createAdminResumeTemplate(payload),
    onError: (err: unknown) => alert('Lỗi tạo mẫu CV: ' + errorText(err)),
  });
  const updateMutation = useMutation({
    mutationFn: (payload: ResumeTemplateInput) => updateAdminResumeTemplate(id!, payload),
    onError: (err: unknown) => alert('Lỗi cập nhật mẫu CV: ' + errorText(err)),
  });

  const handleSave = async (payload: ResumeTemplateInput) => {
    if (id) {
      const updated = await updateMutation.mutateAsync(payload);
      await queryClient.invalidateQueries({ queryKey: ['admin-resume-templates'] });
      queryClient.removeQueries({ queryKey: ['admin-resume-template', id] });
      goBack(`Đã cập nhật mẫu CV "${updated.name}".`);
    } else {
      const created = await createMutation.mutateAsync(payload);
      await queryClient.invalidateQueries({ queryKey: ['admin-resume-templates'] });
      goBack(
        created.is_active
          ? `Đã tạo mẫu CV "${created.name}" và bật cho ứng viên.`
          : `Đã lưu bản nháp "${created.name}". Ứng viên chưa thấy mẫu này cho tới khi bạn bật.`,
      );
    }
  };

  if (id && templateQuery.isLoading) {
    return <p className="py-20 text-center text-sm text-slate-500">Đang tải mẫu CV…</p>;
  }
  if (id && (templateQuery.isError || !templateQuery.data)) {
    return (
      <div className="py-20 text-center text-sm text-slate-600">
        Không tải được mẫu CV này.
        <div className="mt-3">
          <Link to={backTo} className="text-brand underline underline-offset-4">
            Quay lại danh sách mẫu
          </Link>
        </div>
      </div>
    );
  }

  return (
    <TemplateEditor
      key={id ?? 'new'}
      template={templateQuery.data ?? null}
      backTo={backTo}
      onCancel={() => goBack()}
      onSave={handleSave}
      isSaving={createMutation.isPending || updateMutation.isPending}
      initialHtmlContent={id ? undefined : draft?.draftHtml}
      initialName={id ? undefined : draft?.draftName}
    />
  );
}
