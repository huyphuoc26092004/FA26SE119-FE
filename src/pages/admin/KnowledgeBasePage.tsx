import { useState } from 'react';
import { authErrorMessage } from '../../services/authService';
import { LearningResourcesTab } from './LearningResourcesTab';
import { useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Note, Toast } from '../../components/admin/AdminKit';
import {
  FilterField,
  OpsEmpty,
  OpsHeadline,
  StatTabs,
  opsActionButton,
  opsInput,
  opsSectionTitle,
  OpsSelect,
  opsTd,
  opsTh,
} from '../../components/admin/OpsKit';
import {
  approveRagCourse,
  archiveRagCourse,
  getCourseSearchStatus,
  getRagCourses,
  indexRagCourse,
  searchRagCourses,
  type CourseSearchInput,
} from '../../services/ragService';

type Tab = 'courses' | 'resources';
const errorText = (error: unknown) => (error instanceof Error ? error.message : 'Có lỗi xảy ra.');

const COURSE_LABEL: Record<string, string> = { PENDING_REVIEW: 'Chờ duyệt', APPROVED: 'Đã duyệt', ARCHIVED: 'Đã lưu trữ' };
const PROVIDER_LABEL: Record<string, string> = { YOUTUBE: 'YouTube', COURSERA: 'Coursera', UDEMY: 'Udemy', GOOGLE: 'Google' };
const LANGUAGE_LABEL: Record<string, string> = { vi: 'Tiếng Việt', en: 'Tiếng Anh' };

const providerLabel = (value: string) => PROVIDER_LABEL[value.toUpperCase()] ?? (value || '—');
const languageLabel = (value: string) => LANGUAGE_LABEL[value.toLowerCase()] ?? (value || '—');

const actionLink = 'text-[15px] font-semibold transition-colors disabled:opacity-40';

export default function KnowledgeBasePage({ staff = false }: { staff?: boolean }) {
  const [params, setParams] = useSearchParams();
  const tab: Tab = !staff && params.get('tab') === 'resources' ? 'resources' : 'courses';
  const queryClient = useQueryClient();
  const [toast, setToast] = useState<string | null>(null);
  const showToast = (m: string) => {
    setToast(m);
    setTimeout(() => setToast(null), 3000);
  };

  const coursesQuery = useQuery({ queryKey: ['admin', 'rag-courses', staff], queryFn: () => getRagCourses(staff) });
  const courses = coursesQuery.data ?? [];
  const pending = courses.filter((c) => c.status === 'PENDING_REVIEW').length;

  const action = useMutation({
    mutationFn: ({ run }: { run: () => Promise<unknown>; done: string }) => run(),
    onSuccess: (_, { done }) => {
      queryClient.invalidateQueries({ queryKey: ['admin', 'rag-courses'] });
      showToast(done);
    },
    onError: (e) => showToast(errorText(e)),
  });

  return (
    <div className="space-y-[clamp(2rem,3.5vw,3rem)]">
      <OpsHeadline
        eyebrow="Nền tảng"
        line1="Khóa học."
        line2={staff ? 'Tìm nguồn học để gửi duyệt.' : 'Tìm và duyệt nguồn học.'}
        aside={
          <p className="flex items-baseline gap-3" role="status">
            <span className={`text-[clamp(2.5rem,4vw,3.5rem)] font-semibold leading-none tabular-nums ${pending > 0 ? 'text-danger' : 'text-slate-400'}`}>
              {coursesQuery.isLoading ? '–' : pending}
            </span>
            <span className="text-[15px] text-slate-600">khóa học chờ duyệt</span>
          </p>
        }
      />

      {!staff && (
        <StatTabs
          label="Nguồn học"
          value={tab}
          onChange={(t) => setParams(t === 'courses' ? {} : { tab: t }, { replace: true })}
          tabs={[
            { value: 'courses', label: 'Khoá học', sub: `${pending} chờ duyệt` },
            { value: 'resources', label: 'Tài nguyên học', sub: 'Tài liệu dùng trong lộ trình' },
          ]}
        />
      )}

      {tab === 'resources' ? (
        <LearningResourcesTab />
      ) : (
        <>
          <CourseSearch staff={staff} />

          <section>
            <div className="flex flex-wrap items-baseline justify-between gap-4 pb-4">
              <h2 className={opsSectionTitle}>Khoá học đề xuất</h2>
              <span className="text-[14px] text-slate-600">{courses.length} khóa học</span>
            </div>
            {coursesQuery.isError && <Note tone="danger">{errorText(coursesQuery.error)}</Note>}
            <div className="overflow-x-auto">
              <table className="w-full min-w-[820px] text-left">
                <thead>
                  <tr className="border-b border-ink">
                    <th className={`${opsTh} w-[38%]`}>Khóa học</th>
                    <th className={opsTh}>Nguồn</th>
                    <th className={opsTh}>Ngôn ngữ</th>
                    <th className={opsTh}>Học phí</th>
                    <th className={opsTh}>Kỹ năng</th>
                    <th className={`${opsTh} text-right`}>{staff ? 'Trạng thái' : 'Duyệt'}</th>
                  </tr>
                </thead>
                {courses.length > 0 && (
                  <tbody className="text-ink">
                    {courses.map((c) => (
                      <tr key={c.id} className="border-b border-border align-top">
                        <td className={`${opsTd} leading-snug`}>
                          <a href={c.url} target="_blank" rel="noreferrer" className="hover:text-brand">
                            {c.title}
                          </a>
                          {c.status !== 'PENDING_REVIEW' && (
                            <span className={`mt-1 block text-[13px] font-normal ${c.status === 'APPROVED' ? 'text-brand' : 'text-slate-500'}`}>
                              {COURSE_LABEL[c.status] ?? c.status}
                            </span>
                          )}
                        </td>
                        <td className={`${opsTd} font-normal`}>{providerLabel(c.provider)}</td>
                        <td className={`${opsTd} font-normal whitespace-nowrap`}>{languageLabel(c.language)}</td>
                        <td className={`${opsTd} font-normal whitespace-nowrap`}>{c.isFree ? 'Miễn phí' : 'Trả phí'}</td>
                        <td className={`${opsTd} font-normal`}>{c.skills.join(', ') || '—'}</td>
                        <td className={`${opsTd} whitespace-nowrap text-right`}>
                          {staff ? (
                            <span className="font-normal text-slate-600">{COURSE_LABEL[c.status] ?? c.status}</span>
                          ) : (
                            <span className="inline-flex gap-6">
                              {c.status === 'PENDING_REVIEW' && (
                                <button
                                  type="button"
                                  className={`${actionLink} text-brand hover:text-brand-800`}
                                  disabled={action.isPending}
                                  onClick={() => action.mutate({ run: () => approveRagCourse(c.id), done: 'Đã duyệt khoá học, hệ thống sẽ tự lập chỉ mục nền' })}
                                >
                                  Duyệt
                                </button>
                              )}
                              {c.status === 'APPROVED' && (
                                <button
                                  type="button"
                                  className={`${actionLink} text-brand hover:text-brand-800`}
                                  disabled={action.isPending}
                                  onClick={() => action.mutate({ run: () => indexRagCourse(c.id), done: 'Đã gửi lập chỉ mục' })}
                                >
                                  Lập chỉ mục
                                </button>
                              )}
                              {c.status !== 'ARCHIVED' ? (
                                <button
                                  type="button"
                                  className={`${actionLink} text-danger hover:text-red-800`}
                                  disabled={action.isPending}
                                  onClick={() => action.mutate({ run: () => archiveRagCourse(c.id), done: 'Đã lưu trữ khoá học' })}
                                >
                                  Lưu trữ
                                </button>
                              ) : (
                                <span className="font-normal text-slate-400">—</span>
                              )}
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                )}
              </table>
            </div>
            {courses.length === 0 && (
              <OpsEmpty
                title={coursesQuery.isLoading ? 'Đang tải khóa học…' : 'Chưa có khoá học nào.'}
                detail={coursesQuery.isLoading ? undefined : 'Tìm khóa học mới ở trên để thêm vào danh sách chờ duyệt.'}
              />
            )}
          </section>
        </>
      )}

      <Toast message={toast} />
    </div>
  );
}

function CourseSearch({ staff }: { staff: boolean }) {
  const queryClient = useQueryClient();
  const [input, setInput] = useState<CourseSearchInput>({ skill: '', language: 'vi', provider: 'ALL' });
  const status = useQuery({ queryKey: ['rag-course-search', staff], queryFn: () => getCourseSearchStatus(staff) });
  const search = useMutation({
    mutationFn: () => searchRagCourses(staff, { ...input, skill: input.skill.trim() }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['admin', 'rag-courses'] }),
  });
  return (
    <form
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (status.data?.configured && input.skill.trim() && !search.isPending) search.mutate();
      }}
    >
      <h2 className={opsSectionTitle}>Tìm khóa học mới</h2>
      <div className="grid items-end gap-x-[clamp(1.25rem,2vw,2.25rem)] gap-y-5 sm:grid-cols-2 lg:grid-cols-[minmax(0,2.2fr)_minmax(0,0.9fr)_minmax(0,0.8fr)_auto]">
        <FilterField label="Kỹ năng">
          <input
            className={opsInput}
            placeholder="Ví dụ: Spring Boot"
            value={input.skill}
            maxLength={150}
            required
            onChange={(event) => setInput({ ...input, skill: event.target.value })}
          />
        </FilterField>
        <FilterField label="Ngôn ngữ tìm kiếm">
          <OpsSelect
            value={input.language}
            onChange={(event) => setInput({ ...input, language: event.target.value as CourseSearchInput['language'] })}
          >
            <option value="vi">Tiếng Việt</option>
            <option value="en">Tiếng Anh</option>
          </OpsSelect>
        </FilterField>
        <FilterField label="Nguồn">
          <OpsSelect
            value={input.provider}
            onChange={(event) => setInput({ ...input, provider: event.target.value as CourseSearchInput['provider'] })}
          >
            <option value="ALL">Tất cả</option>
            <option value="YOUTUBE">YouTube</option>
            <option value="COURSERA">Coursera</option>
          </OpsSelect>
        </FilterField>
        <button className={opsActionButton} type="submit" disabled={!status.data?.configured || !input.skill.trim() || search.isPending}>
          {search.isPending ? 'Đang tìm…' : 'Tìm khóa học từ Google'}
        </button>
      </div>
      {status.isError && <Note tone="danger">{authErrorMessage(status.error, 'Không kiểm tra được cấu hình SerpApi.')}</Note>}
      {status.data?.configured === false && <Note>Backend chưa cấu hình SERPAPI_API_KEY.</Note>}
      {search.isError && <Note tone="danger">{authErrorMessage(search.error, 'Không tìm được khóa học từ Google.')}</Note>}
      {search.data && (
        <p role="status" className="text-sm text-slate-600">
          {search.data.found === 0
            ? 'Không tìm thấy link khóa học phù hợp.'
            : `Tìm thấy ${search.data.found} link. Đã gửi duyệt ${search.data.added}, bỏ qua ${search.data.duplicates} link đã có.`}
        </p>
      )}
    </form>
  );
}
