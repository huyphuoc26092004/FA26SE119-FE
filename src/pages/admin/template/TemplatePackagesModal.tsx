import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { CheckBox, Modal, outlineButton, primaryButton } from '../../../components/admin/AdminKit';
import { getTemplateTierOptions, templateTierCodes } from '../../../services/resumeTemplateAdminService';
import type { ResumeTemplateAdmin } from '../../../types/resumeTemplate';

/** Gán nhanh gói đăng ký được dùng mẫu CV, không phải mở trình sửa mẫu. */
export function TemplatePackagesModal({
  template,
  onClose,
  onSave,
  isSaving,
  error,
}: {
  template: ResumeTemplateAdmin;
  onClose: () => void;
  onSave: (codes: string[]) => void;
  isSaving: boolean;
  error?: string;
}) {
  const [assigned] = useState(() => templateTierCodes(template));
  const [codes, setCodes] = useState(assigned);
  const { data: options } = useQuery({ queryKey: ['template-tier-options'], queryFn: getTemplateTierOptions, staleTime: 5 * 60_000 });
  // Gói đã gán nhưng đang tắt bán không có trong danh sách gói: vẫn hiện để admin thấy và bỏ được.
  const rows = options && [
    ...options,
    ...assigned.filter((code) => !options.some((o) => o.code === code)).map((code) => ({ code, name: code })),
  ];
  const unchanged = codes.length === assigned.length && codes.every((code) => assigned.includes(code));

  return (
    <Modal
      title={template.name}
      eyebrow="Gói được dùng mẫu CV"
      onClose={onClose}
      width="max-w-lg"
      footer={
        <div className="flex w-full justify-end gap-3">
          <button type="button" onClick={onClose} disabled={isSaving} className={outlineButton}>
            Huỷ
          </button>
          <button type="button" onClick={() => onSave(codes)} disabled={isSaving || !rows || !codes.length || unchanged} className={primaryButton}>
            {isSaving ? 'Đang lưu…' : 'Lưu gói'}
          </button>
        </div>
      }
    >
      <p className="text-sm leading-6 text-slate-600">Ứng viên ở gói không được chọn sẽ không tạo được CV bằng mẫu này.</p>
      <div className="mt-4 border-t border-border">
        {rows ? (
          rows.map((tier) => (
            <CheckBox
              key={tier.code}
              checked={codes.includes(tier.code)}
              onChange={(on) => setCodes((current) => (on ? [...current, tier.code] : current.filter((c) => c !== tier.code)))}
              label={tier.name}
              description={tier.name === tier.code ? undefined : tier.code}
            />
          ))
        ) : (
          <p className="py-4 text-sm text-slate-500">Đang tải danh sách gói…</p>
        )}
      </div>
      {!codes.length && <p role="alert" className="mt-3 text-sm text-danger">Chọn ít nhất một gói.</p>}
      {error && <p role="alert" className="mt-3 text-sm text-danger">{error}</p>}
    </Modal>
  );
}
