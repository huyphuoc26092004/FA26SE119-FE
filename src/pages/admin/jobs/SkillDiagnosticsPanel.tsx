import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Note, outlineButton } from '../../../components/admin/AdminKit';
import {
  getAdminSkill, getSkillDiagnostics, reanalyzeSkillProficiency, saveAdminSkill, searchAdminSkills,
  type SkillDiagnostic, type SkillProficiencyStatus, type SkillRubricLevel,
} from '../../../services/adminJobService';
import { crawlErrorMessage } from '../../../services/jobCrawlService';

export type SkillEditorTarget = { kind: 'skills' | 'rubrics'; id?: string; name?: string };

const labels: Record<string, string> = {
  EXTRACTION_OMITTED: 'Có trong JD nhưng thiếu trong kết quả bóc tách',
  POSSIBLE_UNKNOWN_SKILL: 'Có thể là kỹ năng chưa được nhận diện',
  REVIEW_CLAUSE: 'Câu yêu cầu cần kiểm tra thủ công',
  RUBRIC_FALLBACK: 'Thiếu rubric riêng, đang dùng rubric thay thế',
  AI_OMITTED: 'AI không trả kết quả cho kỹ năng',
  INVALID_RESULT: 'Kết quả AI không hợp lệ',
  INSUFFICIENT_EVIDENCE: 'JD chưa đủ bằng chứng để xác định mức độ',
};

const inputStyle = 'w-full rounded border border-border bg-white px-3 py-2';
const skillTypes = ['SKILL', 'TECHNOLOGY', 'TOOL', 'COMPETENCY', 'KNOWLEDGE', 'SOFT_SKILL', 'LANGUAGE', 'CATEGORY', 'LEARNING_TOPIC'];
const slug = (name: string) => name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .replace(/đ/g, 'd').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

function suggestedAction(issue: SkillDiagnostic): { label: string; target: SkillEditorTarget } | undefined {
  if (issue.code === 'RUBRIC_FALLBACK' && issue.skillId)
    return { label: 'Thêm rubric', target: { kind: 'rubrics', id: issue.skillId } };
  if (issue.code === 'POSSIBLE_UNKNOWN_SKILL' || issue.code === 'REVIEW_CLAUSE')
    return { label: 'Thêm kỹ năng', target: { kind: 'skills', name: issue.skillName ?? '' } };
  if (issue.code === 'EXTRACTION_OMITTED' && issue.skillId)
    return { label: 'Sửa kỹ năng hoặc bí danh', target: { kind: 'skills', id: issue.skillId } };
}

export function SkillDiagnosticsPanel({ staff, canManage, jobId, jobStatus, onEdit, onQueued }: {
  staff: boolean; canManage: boolean; jobId: string; jobStatus: SkillProficiencyStatus;
  onEdit: (target: SkillEditorTarget) => void; onQueued: () => void;
}) {
  const queryClient = useQueryClient();
  const key = ['skill-diagnostics', staff, jobId];
  const query = useQuery({ queryKey: key, queryFn: () => getSkillDiagnostics(staff, jobId), refetchInterval: 10000 });
  const run = useMutation({
    mutationFn: () => reanalyzeSkillProficiency(jobId),
    onSuccess: async ({ queued }) => {
      if (queued) onQueued();
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: key }),
        queryClient.invalidateQueries({ queryKey: ['skill-proficiency-monitor'] }),
      ]);
    },
  });

  if (query.isPending) return <p>Đang tải chẩn đoán…</p>;
  if (query.error) return <Note tone="danger">{crawlErrorMessage(query.error, 'Không tải được chẩn đoán.')}</Note>;
  const data = query.data;
  if (!data) return null;

  return (
    <div className="space-y-3 rounded border border-border p-4">
      <div className="flex flex-wrap gap-2">
        {canManage && <button type="button" className={outlineButton}
          disabled={run.isPending || jobStatus === 'PROCESSING'} onClick={() => run.mutate()}>Chạy lại phân tích</button>}
        {canManage && <button type="button" className={outlineButton} onClick={() => onEdit({ kind: 'skills' })}>
          Thêm kỹ năng từ JD
        </button>}
      </div>
      {run.error && <Note tone="danger">{crawlErrorMessage(run.error, 'Không thể đưa job vào hàng đợi.')}</Note>}
      {run.isSuccess && !run.data.queued && <p role="status">Job đang được xử lý hoặc đã hết hiệu lực.</p>}
      {data.stale && <p>Kết quả cũ dùng JD hoặc phiên bản dữ liệu khác. Chạy lại để cập nhật.</p>}
      {data.verified && <p>Job đang dùng bản bóc tách đã xác minh. Chạy lại vẫn giữ các yêu cầu đã xác minh.</p>}
      {data.extractionStatus === 'TRUNCATED' && <p>JD vượt giới hạn bóc tách. Hãy đối chiếu lại yêu cầu gốc.</p>}
      {data.extractionStatus === 'MISSING_SOURCE' && <p>Không có yêu cầu JD dùng được để đối chiếu kỹ năng.</p>}
      {data.issues.length === 0 ? <p>Chưa phát hiện vấn đề trong dữ liệu hiện có.</p> : (
        <ul className="space-y-3">
          {data.issues.map((issue, index) => {
            const action = suggestedAction(issue);
            return (
              <li key={index} className="space-y-1 border-b border-border pb-3">
                <p className="font-medium">{labels[issue.code] ?? issue.code}{issue.skillName && ` · ${issue.skillName}`}</p>
                {issue.evidence && <p className="text-slate-700">{issue.evidence}</p>}
                {issue.detail && <p className="text-slate-600">{issue.detail}</p>}
                {canManage && action && <button type="button" className={outlineButton} onClick={() => onEdit(action.target)}>
                  {action.label}
                </button>}
              </li>
            );
          })}
        </ul>
      )}
      {data.jd && <details><summary className="cursor-pointer">Xem JD gốc</summary>
        <pre className="mt-2 max-h-80 overflow-auto whitespace-pre-wrap font-sans">{data.jd}</pre>
      </details>}
    </div>
  );
}

export function SkillCatalogPanel({ showCatalog, target, onEdit }: {
  showCatalog: boolean; target?: SkillEditorTarget; onEdit: (target?: SkillEditorTarget) => void;
}) {
  const [search, setSearch] = useState('');
  const list = useQuery({
    queryKey: ['admin-skills', search], queryFn: () => searchAdminSkills(search), enabled: showCatalog,
  });
  return (
    <div className="space-y-4 rounded border border-border p-4">
      {target && <SkillEditor key={`${target.kind}:${target.id ?? target.name ?? ''}`} target={target} close={() => onEdit(undefined)} />}
      {showCatalog && <>
        <div className="flex gap-2">
          <input aria-label="Tìm kỹ năng" placeholder="Tìm kỹ năng theo tên hoặc ID" className={inputStyle}
            value={search} onChange={(event) => setSearch(event.target.value)} />
          <button type="button" className={outlineButton} onClick={() => onEdit({ kind: 'skills' })}>Thêm kỹ năng</button>
        </div>
        {list.isPending && <p>Đang tải kỹ năng…</p>}
        {list.error && <Note tone="danger">{crawlErrorMessage(list.error, 'Không tải được danh mục kỹ năng.')}</Note>}
        {list.data?.length === 0 && <p>Không tìm thấy kỹ năng.</p>}
        {list.data && <div className="max-h-80 overflow-auto">
          <ul className="divide-y divide-border">
            {list.data.map((skill) => (
              <li key={skill.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span>{skill.name} <small className="text-slate-600">{skill.id}</small></span>
                <div className="flex gap-2">
                  <button type="button" className={outlineButton} onClick={() => onEdit({ kind: 'skills', id: skill.id })}>Sửa kỹ năng</button>
                  <button type="button" className={outlineButton} onClick={() => onEdit({ kind: 'rubrics', id: skill.id })}>
                    {skill.hasRubric ? 'Sửa rubric' : 'Thêm rubric'}
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </div>}
      </>}
    </div>
  );
}

function SkillEditor({ target, close }: { target: SkillEditorTarget; close: () => void }) {
  const queryClient = useQueryClient();
  const [id, setId] = useState(target.id ?? slug(target.name ?? ''));
  const [name, setName] = useState(target.name ?? '');
  const [domain, setDomain] = useState('GENERAL');
  const [type, setType] = useState('TECHNOLOGY');
  const [aliases, setAliases] = useState('');
  const [levels, setLevels] = useState<SkillRubricLevel[]>([]);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => { form.current?.focus(); }, []);
  const editor = useQuery({
    queryKey: ['admin-skill-editor', target.id ?? 'new'],
    queryFn: () => getAdminSkill(target.id ?? '~new'),
    refetchOnWindowFocus: false,
  });
  useEffect(() => {
    if (!editor.data) return;
    const { skill, rubric, template } = editor.data;
    if (skill) {
      setName(skill.name);
      setDomain(skill.domain);
      setType(skill.type);
      setAliases(skill.aliases.join('\n'));
    }
    setLevels(rubric?.levels ?? template);
  }, [editor.data]);
  const mutation = useMutation({
    mutationFn: (remove: boolean) => {
      const data = editor.data;
      if (!data) throw new Error('Chưa tải dữ liệu.');
      const version = target.kind === 'skills' ? data.skillVersion : data.rubricVersion;
      const fields = target.kind === 'skills' ? {
        name, domain, type, aliases: aliases.split('\n').map((alias) => alias.trim()).filter(Boolean), create: !target.id,
      } : { levels: levels.map((level) => ({ ...level, indicators: level.indicators.map((item) => item.trim()).filter(Boolean) })) };
      return saveAdminSkill(target.kind, id.trim(), remove ? { version, delete: true } : { version, ...fields });
    },
    onSuccess: () => {
      setConfirmDelete(false);
      void queryClient.invalidateQueries({ queryKey: ['admin-skill-editor'] });
      void queryClient.invalidateQueries({ queryKey: ['admin-skills'] });
      void queryClient.invalidateQueries({ queryKey: ['skill-diagnostics'] });
      void queryClient.invalidateQueries({ queryKey: ['skill-proficiency-monitor'] });
    },
  });

  function submit(event: FormEvent) {
    event.preventDefault();
    mutation.mutate(false);
  }

  function setLevel(index: number, change: Partial<SkillRubricLevel>) {
    setLevels((current) => current.map((level, position) => position === index ? { ...level, ...change } : level));
  }

  return (
    <form ref={form} tabIndex={-1} className="space-y-3" onSubmit={submit}>
      <div className="flex items-center justify-between gap-3">
        <h3 className="font-semibold">{target.kind === 'skills'
          ? (target.id ? 'Sửa kỹ năng' : 'Thêm kỹ năng') : `Rubric · ${name || id}`}</h3>
        <button type="button" className={outlineButton} onClick={close}>Đóng</button>
      </div>
      {editor.isPending && <p>Đang tải…</p>}
      {editor.error && <Note tone="danger">{crawlErrorMessage(editor.error, 'Không tải được dữ liệu chỉnh sửa.')}</Note>}
      {mutation.isSuccess && <p role="status">{mutation.variables ? 'Đã xóa khỏi file JSON.' : 'Đã lưu vào file JSON.'}</p>}
      {mutation.error && <Note tone="danger">{crawlErrorMessage(mutation.error, 'Không lưu được file JSON.')}</Note>}
      {editor.data && <fieldset className="space-y-3" disabled={mutation.isPending}>
        {target.kind === 'skills' ? (
          <div className="grid gap-3 sm:grid-cols-2">
            <label>Tên kỹ năng<input required maxLength={100} className={inputStyle} value={name}
              onChange={(event) => { if (!target.id && id === slug(name)) setId(slug(event.target.value)); setName(event.target.value); }} /></label>
            <label>ID<input required readOnly={!!target.id} pattern="[a-z0-9][a-z0-9\-]*" maxLength={100}
              className={inputStyle} value={id} onChange={(event) => setId(event.target.value)} /></label>
            <label>Nhóm<input required maxLength={80} className={inputStyle} value={domain}
              onChange={(event) => setDomain(event.target.value)} /></label>
            <label>Loại<select className={inputStyle} value={type} onChange={(event) => setType(event.target.value)}>
              {skillTypes.map((value) => <option key={value}>{value}</option>)}
            </select></label>
            <label className="sm:col-span-2">Bí danh, mỗi dòng một tên<textarea rows={3} className={inputStyle}
              value={aliases} onChange={(event) => setAliases(event.target.value)} /></label>
          </div>
        ) : (
          levels.map((level, index) => <div key={level.level} className="grid gap-2 rounded border border-border p-3 sm:grid-cols-2">
            <h4 className="font-medium sm:col-span-2">Mức {level.level} · {level.label}</h4>
            <label>Mô tả<textarea required maxLength={1000} rows={3} className={inputStyle} value={level.description}
              onChange={(event) => setLevel(index, { description: event.target.value })} /></label>
            <label>Tiêu chí, mỗi dòng một mục<textarea required rows={3} className={inputStyle} value={level.indicators.join('\n')}
              onChange={(event) => setLevel(index, { indicators: event.target.value.split('\n') })} /></label>
          </div>)
        )}
        <div className="flex flex-wrap gap-2">
          <button type="submit" className={outlineButton} disabled={target.kind === 'rubrics' && levels.length !== 5}>Lưu vào JSON</button>
          {(target.kind === 'skills' ? editor.data.skill : editor.data.rubric) && (
            <button type="button" className={outlineButton} onClick={() => setConfirmDelete(true)}>Xóa</button>
          )}
        </div>
        {confirmDelete && <div className="flex flex-wrap items-center gap-2" role="alert">
          <span>Xóa {target.kind === 'skills' ? 'kỹ năng' : 'rubric riêng'} {name} khỏi file JSON?</span>
          <button type="button" className={outlineButton} onClick={() => mutation.mutate(true)}>Xác nhận xóa</button>
          <button type="button" className={outlineButton} onClick={() => setConfirmDelete(false)}>Hủy</button>
        </div>}
      </fieldset>}
    </form>
  );
}
