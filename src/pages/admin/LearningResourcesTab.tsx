import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '../../services/apiClient';
import { Note } from '../../components/admin/AdminKit';
import { FilterField, OpsEmpty, opsInput, opsSectionTitle, opsTd, opsTh } from '../../components/admin/OpsKit';

interface Resource {
  id: string;
  title: string;
  url: string;
  provider: string;
  resource_type: string;
  language: string;
  is_free: boolean;
  is_active: boolean;
}

const LANGUAGE_LABEL: Record<string, string> = { vi: 'Tiếng Việt', en: 'Tiếng Anh' };

export function LearningResourcesTab() {
  const [search, setSearch] = useState('');
  const client = useQueryClient();
  const query = useQuery({
    queryKey: ['admin', 'learning-resources'],
    queryFn: async () => (await apiClient.get<Resource[]>('/admin/rag/resources')).data,
  });
  const toggle = useMutation({
    mutationFn: (resource: Resource) => apiClient.post(`/admin/rag/resources/${resource.id}/${resource.is_active ? 'disable' : 'enable'}`),
    onSuccess: () => client.invalidateQueries({ queryKey: ['admin', 'learning-resources'] }),
  });
  const resources = query.data ?? [];
  const needle = search.trim().toLocaleLowerCase('vi');
  const filtered = resources.filter((r) => `${r.title} ${r.provider} ${r.url}`.toLocaleLowerCase('vi').includes(needle));
  return (
    <section className="space-y-[clamp(1.5rem,3vw,2.5rem)]">
      <div className="space-y-4">
        <h2 className={opsSectionTitle}>Tìm tài nguyên</h2>
        <p className="text-[14px] text-slate-600">Các đường dẫn tham khảo cho lộ trình học. Tắt tài nguyên để ngừng đề xuất cho ứng viên.</p>
        <FilterField label="Tìm kiếm">
          <input
            aria-label="Tìm tài nguyên học"
            className={opsInput}
            placeholder="Tên, nhà cung cấp hoặc đường dẫn"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </FilterField>
      </div>

      <div>
        <div className="flex flex-wrap items-baseline justify-between gap-4 pb-4">
          <h2 className={opsSectionTitle}>Tài nguyên học</h2>
          <span className="text-[14px] text-slate-600">
            {search ? `${filtered.length} / ${resources.length}` : resources.length} tài nguyên
          </span>
        </div>
        {query.isError && <Note tone="danger">Không tải được tài nguyên học. Vui lòng thử lại.</Note>}
        {toggle.isError && <Note tone="danger">Không cập nhật được trạng thái. Vui lòng thử lại.</Note>}
        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] text-left">
            <thead>
              <tr className="border-b border-ink">
                <th className={`${opsTh} w-[42%]`}>Tài nguyên</th>
                <th className={opsTh}>Nguồn</th>
                <th className={opsTh}>Loại</th>
                <th className={opsTh}>Ngôn ngữ</th>
                <th className={opsTh}>Trạng thái</th>
                <th className={`${opsTh} text-right`}>Thao tác</th>
              </tr>
            </thead>
            {filtered.length > 0 && (
              <tbody className="text-ink">
                {filtered.map((r) => (
                  <tr key={r.id} className="border-b border-border align-top">
                    <td className={`${opsTd} leading-snug`}>
                      <a
                        href={/^https?:\/\//i.test(r.url) ? r.url : undefined}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="hover:text-brand"
                      >
                        {r.title}
                      </a>
                      <span className="mt-1 block break-all text-[13px] font-normal text-slate-500">{r.url}</span>
                    </td>
                    <td className={`${opsTd} font-normal`}>{r.provider || '—'}</td>
                    <td className={`${opsTd} font-normal`}>
                      {r.resource_type === 'ROADMAP' ? 'Lộ trình tham khảo' : r.resource_type || '—'}
                      <span className="block text-[13px] text-slate-500">{r.is_free ? 'Miễn phí' : 'Trả phí'}</span>
                    </td>
                    <td className={`${opsTd} whitespace-nowrap font-normal`}>{LANGUAGE_LABEL[r.language?.toLowerCase()] ?? (r.language || '—')}</td>
                    <td className={`${opsTd} whitespace-nowrap font-semibold ${r.is_active ? 'text-brand' : 'text-slate-500'}`}>
                      {r.is_active ? 'Đang sử dụng' : 'Đã tắt'}
                    </td>
                    <td className={`${opsTd} whitespace-nowrap text-right`}>
                      <button
                        type="button"
                        className={`text-[15px] font-semibold transition-colors disabled:opacity-40 ${
                          r.is_active ? 'text-danger hover:text-red-800' : 'text-brand hover:text-brand-800'
                        }`}
                        disabled={toggle.isPending}
                        onClick={() => toggle.mutate(r)}
                      >
                        {r.is_active ? 'Tắt sử dụng' : 'Bật sử dụng'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            )}
          </table>
        </div>
        {filtered.length === 0 && !query.isError && (
          <OpsEmpty
            title={query.isLoading ? 'Đang tải tài nguyên…' : search ? 'Không tìm thấy tài nguyên phù hợp.' : 'Chưa có tài nguyên học.'}
          />
        )}
      </div>
    </section>
  );
}
