import { useMemo, useState } from 'react';
import { useLocation, useSearchParams } from 'react-router-dom';
import { useQueries, useQuery } from '@tanstack/react-query';
import { Check, Copy } from 'lucide-react';
import { InfoRow, Modal, Note } from '../../components/admin/AdminKit';
import {
  FilterField,
  FilterGrid,
  OpsEmpty,
  OpsHeadline,
  OpsPager,
  StatTabs,
  opsInput,
  opsOutlineButton,
  OpsSelect,
  opsTd,
  opsTh,
  statusInfo,
} from '../../components/admin/OpsKit';
import { getMonitoring } from '../../services/adminService';
import { getManagedUsers } from '../../services/userService';
import { formatDateTime } from '../../services/supportService';
import { num, str, type ApiRow } from '../../services/candidateMappers';

type Category = 'logs' | 'ai-usage' | 'indexing-jobs' | 'vector-stores' | 'crawl-runs' | 'audit';
type LogTab = Exclude<Category, 'audit'>;
type TimeFilter = 'ALL' | '24h' | '7d' | '30d' | 'custom';
type ActionCategory = 'ALL' | 'create' | 'update' | 'delete' | 'job' | 'other';

const PAGE_SIZE = 10;

const LOG_TABS: { value: LogTab; label: string }[] = [
  { value: 'logs', label: 'Nhật ký hệ thống' },
  { value: 'ai-usage', label: 'Lượt gọi AI' },
  { value: 'indexing-jobs', label: 'Lập chỉ mục vector' },
  { value: 'vector-stores', label: 'Kho vector' },
  { value: 'crawl-runs', label: 'Thu thập việc làm' },
];

const ACTION_TABS: { value: ActionCategory; label: string }[] = [
  { value: 'ALL', label: 'Tất cả' },
  { value: 'create', label: 'Tạo mới & Nạp liệu' },
  { value: 'update', label: 'Cập nhật & Sửa đổi' },
  { value: 'delete', label: 'Xoá & Khóa' },
  { value: 'job', label: 'Tác vụ tự động' },
];

/** Câu hiện khi tab chưa có bản ghi nào. */
const EMPTY_TEXT: Record<Category, string> = {
  logs: 'Chưa có lỗi nào được ghi nhận.',
  'ai-usage': 'Chưa có lượt gọi AI nào.',
  'indexing-jobs': 'Chưa có tác vụ lập chỉ mục nào.',
  'vector-stores': 'Chưa có kho vector nào.',
  'crawl-runs': 'Chưa có lượt thu thập việc làm nào.',
  audit: 'Chưa có thay đổi nào được ghi nhận.',
};

/** Cột hiển thị cho từng nhóm; nhóm khác lấy vài cột đầu. */
const COLUMNS: Partial<Record<Category, string[]>> = {
  logs: ['created_at', 'level', 'component', 'event_type', 'message'],
  audit: ['created_at', 'action', 'entity_type', 'entity_id', 'actor_user_id', 'ip_address'],
  'ai-usage': ['created_at', 'feature_code', 'provider', 'model_name', 'total_tokens', 'status'],
  'indexing-jobs': ['created_at', 'entity_type', 'status', 'attempt_count', 'error_message'],
  'crawl-runs': ['started_at', 'source_site', 'keyword', 'status', 'inserted_count', 'error_message'],
};

const COLUMN_LABELS_VI: Record<string, string> = {
  created_at: 'Thời gian',
  started_at: 'Bắt đầu lúc',
  action: 'Hành động',
  entity_type: 'Loại đối tượng',
  entity_id: 'ID đối tượng',
  actor_user_id: 'Người thực hiện',
  ip_address: 'Địa chỉ IP',
  level: 'Mức độ',
  component: 'Thành phần',
  event_type: 'Sự kiện',
  message: 'Thông điệp',
  feature_code: 'Tính năng',
  provider: 'Nhà cung cấp',
  model_name: 'Mô hình AI',
  total_tokens: 'Tổng token',
  status: 'Trạng thái',
  attempt_count: 'Số lần thử',
  error_message: 'Lỗi',
  source_site: 'Nguồn việc',
  keyword: 'Từ khoá',
  inserted_count: 'Đã nạp',
};

/** Cột số căn phải. */
const NUMERIC = new Set(['total_tokens']);

/** Bộ lọc thêm cho các tab nhật ký hệ thống (ngoài mức độ, tính năng, trạng thái). */
const TAB_FILTERS: Partial<Record<Category, { key: string; label: string }[]>> = {
  logs: [
    { key: 'component', label: 'Thành phần' },
    { key: 'event_type', label: 'Sự kiện' },
  ],
  'ai-usage': [
    { key: 'provider', label: 'Nhà cung cấp' },
    { key: 'model_name', label: 'Mô hình' },
  ],
  'indexing-jobs': [{ key: 'entity_type', label: 'Đối tượng' }],
  'vector-stores': [
    { key: 'provider', label: 'Nhà cung cấp' },
    { key: 'status', label: 'Trạng thái' },
  ],
  'crawl-runs': [{ key: 'source_site', label: 'Nguồn' }],
};

const isTime = (key: string) => key.endsWith('_at') || key === 'timestamp';
const cell = (row: ApiRow, key: string) => {
  const value = row[key];
  if (value === null || value === undefined || value === '') return '—';
  if (isTime(key)) return formatDateTime(value);
  if (NUMERIC.has(key)) return num(value).toLocaleString('vi-VN');
  return typeof value === 'object' ? JSON.stringify(value) : str(value);
};
const distinct = (list: ApiRow[], key: string) => Array.from(new Set(list.map((r) => str(r[key])).filter(Boolean))).sort();
const shortId = (id: string) => (id.length > 16 ? `${id.slice(0, 8)}...${id.slice(-4)}` : id);

function getActionCategory(action: string): ActionCategory {
  const a = action.toUpperCase();
  if (/CREATE|IMPORT|INSERT|PUBLISH|INDEX|ADD|REGISTER|UPLOAD/.test(a)) return 'create';
  if (/UPDATE|EDIT|PATCH|MODIFY|RESTORE|RENAME|CHANGE|ASSIGN/.test(a)) return 'update';
  if (/DELETE|REMOVE|SUSPEND|LOCK|REVOKE|DROP|CANCEL/.test(a)) return 'delete';
  if (/CRAWL|JOB|RUN|BATCH|SYNC|QUEUE|EXTRACT/.test(a)) return 'job';
  return 'other';
}

/** Hành động xoá/khoá hiện chữ đỏ, còn lại màu mực. */
const actionTone = (action: string) =>
  /DELETE|REMOVE|SUSPEND|LOCK|REVOKE|DROP|FAIL|ERROR/i.test(action) ? 'text-danger' : 'text-ink';

const isLogTab = (value: string | null): value is LogTab => LOG_TABS.some((t) => t.value === value);

/** /admin/logs và /admin/audit — 100 dòng mới nhất của từng nhóm giám sát. */
export default function SystemLogsPage() {
  const isAudit = useLocation().pathname.endsWith('/audit');
  const [params, setParams] = useSearchParams();
  const tabParam = params.get('tab');
  const tab: LogTab = isLogTab(tabParam) ? tabParam : 'logs';
  const category: Category = isAudit ? 'audit' : tab;

  // Search & Filters
  const [search, setSearch] = useState('');
  const [actionCategory, setActionCategory] = useState<ActionCategory>('ALL');
  const [selectedAction, setSelectedAction] = useState<string>('ALL');
  const [selectedEntityType, setSelectedEntityType] = useState<string>('ALL');
  const [selectedActor, setSelectedActor] = useState<string>('ALL');
  const [timeFilter, setTimeFilter] = useState<TimeFilter>('ALL');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  // Additional filters for other tabs
  const [selectedLevel, setSelectedLevel] = useState<string>('ALL');
  const [selectedStatus, setSelectedStatus] = useState<string>('ALL');
  const [selectedFeature, setSelectedFeature] = useState<string>('ALL');
  const [extra, setExtra] = useState<Record<string, string>>({});

  // Modal detail
  const [open, setOpen] = useState<ApiRow | null>(null);
  const [copied, setCopied] = useState(false);

  // Queries: tab đang xem + số bản ghi của các tab còn lại (cùng khoá cache).
  const query = useQuery({
    queryKey: ['admin', 'monitoring', category],
    queryFn: () => getMonitoring(category),
  });
  const tabCounts = useQueries({
    queries: (isAudit ? [] : LOG_TABS).map((t) => ({
      queryKey: ['admin', 'monitoring', t.value],
      queryFn: () => getMonitoring(t.value),
    })),
  });
  const usersQuery = useQuery({
    queryKey: ['admin', 'monitoring-users'],
    queryFn: () => getManagedUsers(),
    staleTime: 60_000,
  });

  const list = useMemo(() => query.data ?? [], [query.data]);
  const userMap = useMemo(() => {
    const map = new Map<string, { name: string; email: string; role: string }>();
    for (const u of usersQuery.data ?? []) {
      map.set(u.id, { name: u.name, email: u.email, role: u.role });
    }
    return map;
  }, [usersQuery.data]);

  const columns = COLUMNS[category] ?? Object.keys(list[0] ?? {}).slice(0, 6);

  const distinctActions = useMemo(() => distinct(list, 'action'), [list]);
  const distinctEntityTypes = useMemo(() => distinct(list, 'entity_type'), [list]);
  const distinctActors = useMemo(() => distinct(list, 'actor_user_id'), [list]);
  const distinctLevels = useMemo(() => distinct(list, 'level'), [list]);
  const distinctStatuses = useMemo(() => distinct(list, 'status'), [list]);
  const distinctFeatures = useMemo(() => distinct(list, 'feature_code'), [list]);

  const extraOptions = useMemo(
    () =>
      (isAudit ? [] : (TAB_FILTERS[tab] ?? []))
        .map((f) => ({ ...f, values: distinct(list, f.key) }))
        .filter((f) => f.values.length > 0),
    [isAudit, tab, list],
  );

  // Số bản ghi theo nhóm hành động (tab của Nhật ký kiểm toán).
  const actionCounts = useMemo(() => {
    const counts: Record<ActionCategory, number> = { ALL: list.length, create: 0, update: 0, delete: 0, job: 0, other: 0 };
    for (const r of list) counts[getActionCategory(str(r.action))] += 1;
    return counts;
  }, [list]);

  // Filter application
  const q = search.trim().toLowerCase();
  const shown = useMemo(() => {
    let result = list;

    if (q) {
      result = result.filter((r) => {
        const full = JSON.stringify(r).toLowerCase();
        const actorName = userMap.get(str(r.actor_user_id))?.name?.toLowerCase() ?? '';
        return full.includes(q) || actorName.includes(q);
      });
    }

    if (isAudit) {
      if (actionCategory !== 'ALL') {
        result = result.filter((r) => getActionCategory(str(r.action)) === actionCategory);
      }
      if (selectedAction !== 'ALL') {
        result = result.filter((r) => str(r.action) === selectedAction);
      }
      if (selectedEntityType !== 'ALL') {
        result = result.filter((r) => str(r.entity_type) === selectedEntityType);
      }
      if (selectedActor !== 'ALL') {
        result = result.filter((r) => str(r.actor_user_id) === selectedActor);
      }
    } else {
      if (selectedLevel !== 'ALL') {
        result = result.filter((r) => str(r.level).toUpperCase() === selectedLevel.toUpperCase());
      }
      if (selectedStatus !== 'ALL') {
        result = result.filter((r) => str(r.status).toUpperCase() === selectedStatus.toUpperCase());
      }
      if (selectedFeature !== 'ALL') {
        result = result.filter((r) => str(r.feature_code) === selectedFeature);
      }
      for (const [key, value] of Object.entries(extra)) {
        if (value !== 'ALL') result = result.filter((r) => str(r[key]) === value);
      }
    }

    if (timeFilter !== 'ALL') {
      const now = Date.now();
      const getRowTime = (r: ApiRow) => {
        const raw = r.created_at || r.started_at || r.timestamp;
        return raw ? new Date(str(raw)).getTime() : 0;
      };
      const hours = { '24h': 24, '7d': 24 * 7, '30d': 24 * 30 } as const;
      if (timeFilter === 'custom') {
        if (dateFrom) {
          const fromTs = new Date(`${dateFrom}T00:00:00`).getTime();
          result = result.filter((r) => getRowTime(r) >= fromTs);
        }
        if (dateTo) {
          const toTs = new Date(`${dateTo}T23:59:59.999`).getTime();
          result = result.filter((r) => getRowTime(r) <= toTs);
        }
      } else {
        const since = now - hours[timeFilter] * 60 * 60 * 1000;
        result = result.filter((r) => getRowTime(r) >= since);
      }
    }

    return result;
  }, [
    list,
    q,
    isAudit,
    actionCategory,
    selectedAction,
    selectedEntityType,
    selectedActor,
    timeFilter,
    dateFrom,
    dateTo,
    selectedLevel,
    selectedStatus,
    selectedFeature,
    extra,
    userMap,
  ]);

  const hasActiveFilters = Boolean(
    q ||
      selectedAction !== 'ALL' ||
      selectedEntityType !== 'ALL' ||
      selectedActor !== 'ALL' ||
      timeFilter !== 'ALL' ||
      dateFrom ||
      dateTo ||
      selectedLevel !== 'ALL' ||
      selectedStatus !== 'ALL' ||
      selectedFeature !== 'ALL' ||
      Object.values(extra).some((v) => v !== 'ALL'),
  );

  // Trang hiện tại; tự về trang 1 khi đổi tab hoặc bộ lọc.
  const filterKey = JSON.stringify([category, q, actionCategory, selectedAction, selectedEntityType, selectedActor, timeFilter, dateFrom, dateTo, selectedLevel, selectedStatus, selectedFeature, extra]);
  const [pageState, setPageState] = useState({ key: filterKey, page: 1 });
  const pageCount = Math.max(1, Math.ceil(shown.length / PAGE_SIZE));
  const page = Math.min(pageState.key === filterKey ? pageState.page : 1, pageCount);
  const pageRows = shown.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  /** Bỏ mọi điều kiện lọc; giữ nguyên tab nhóm hành động đang chọn. */
  const resetFilters = () => {
    setSearch('');
    setSelectedAction('ALL');
    setSelectedEntityType('ALL');
    setSelectedActor('ALL');
    setTimeFilter('ALL');
    setDateFrom('');
    setDateTo('');
    setSelectedLevel('ALL');
    setSelectedStatus('ALL');
    setSelectedFeature('ALL');
    setExtra({});
  };

  const changeTab = (next: LogTab) => {
    setParams(next === 'logs' ? {} : { tab: next }, { replace: true });
    resetFilters();
  };

  const handleCopyJson = (data: unknown) => {
    navigator.clipboard.writeText(JSON.stringify(data, null, 2));
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleExportCsv = () => {
    if (shown.length === 0) return;
    const header = columns.join(',');
    const rowsText = shown
      .map((r) =>
        columns
          .map((c) => {
            const val = r[c];
            const text = val === null || val === undefined ? '' : typeof val === 'object' ? JSON.stringify(val) : str(val);
            return `"${text.replace(/"/g, '""')}"`;
          })
          .join(','),
      )
      .join('\n');
    const blob = new Blob([`${header}\n${rowsText}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${isAudit ? 'audit' : category}-logs-${Date.now()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const actorLabel = (actorId: string) => {
    const user = userMap.get(actorId);
    return user ? `${user.name} (${user.role})` : shortId(actorId);
  };

  // ─── Ô lọc theo từng tab ────────────────────────────────────────────────────
  const timeField = (
    <FilterField key="time" label="Thời gian">
      <OpsSelect value={timeFilter} onChange={(e) => setTimeFilter(e.target.value as TimeFilter)}>
        <option value="ALL">Tất cả thời gian</option>
        <option value="24h">24 giờ qua</option>
        <option value="7d">7 ngày qua</option>
        <option value="30d">30 ngày qua</option>
        <option value="custom">Tuỳ chọn ngày…</option>
      </OpsSelect>
    </FilterField>
  );

  const selectFields = isAudit
    ? [
        <FilterField key="action" label="Hành động">
          <OpsSelect value={selectedAction} onChange={(e) => setSelectedAction(e.target.value)}>
            <option value="ALL">Tất cả ({distinctActions.length})</option>
            {distinctActions.map((act) => (
              <option key={act} value={act}>
                {act}
              </option>
            ))}
          </OpsSelect>
        </FilterField>,
        <FilterField key="entity" label="Đối tượng">
          <OpsSelect value={selectedEntityType} onChange={(e) => setSelectedEntityType(e.target.value)}>
            <option value="ALL">Tất cả ({distinctEntityTypes.length})</option>
            {distinctEntityTypes.map((ent) => (
              <option key={ent} value={ent}>
                {ent}
              </option>
            ))}
          </OpsSelect>
        </FilterField>,
        <FilterField key="actor" label="Người thực hiện">
          <OpsSelect value={selectedActor} onChange={(e) => setSelectedActor(e.target.value)}>
            <option value="ALL">Tất cả</option>
            {distinctActors.map((actorId) => (
              <option key={actorId} value={actorId}>
                {actorLabel(actorId)}
              </option>
            ))}
          </OpsSelect>
        </FilterField>,
      ]
    : [
        tab === 'logs' && distinctLevels.length > 0 && (
          <FilterField key="level" label="Mức độ">
            <OpsSelect value={selectedLevel} onChange={(e) => setSelectedLevel(e.target.value)}>
              <option value="ALL">Tất cả mức độ</option>
              {distinctLevels.map((lvl) => (
                <option key={lvl} value={lvl}>
                  {lvl}
                </option>
              ))}
            </OpsSelect>
          </FilterField>
        ),
        tab === 'ai-usage' && distinctFeatures.length > 0 && (
          <FilterField key="feature" label="Tính năng">
            <OpsSelect value={selectedFeature} onChange={(e) => setSelectedFeature(e.target.value)}>
              <option value="ALL">Tất cả tính năng</option>
              {distinctFeatures.map((f) => (
                <option key={f} value={f}>
                  {f}
                </option>
              ))}
            </OpsSelect>
          </FilterField>
        ),
        distinctStatuses.length > 0 && ['indexing-jobs', 'crawl-runs', 'ai-usage'].includes(tab) && (
          <FilterField key="status" label="Trạng thái">
            <OpsSelect value={selectedStatus} onChange={(e) => setSelectedStatus(e.target.value)}>
              <option value="ALL">Tất cả trạng thái</option>
              {distinctStatuses.map((s) => (
                <option key={s} value={s}>
                  {statusInfo(s).label}
                </option>
              ))}
            </OpsSelect>
          </FilterField>
        ),
        ...extraOptions.map((f) => (
          <FilterField key={f.key} label={f.label}>
            <OpsSelect
              value={extra[f.key] ?? 'ALL'}
              onChange={(e) => setExtra((prev) => ({ ...prev, [f.key]: e.target.value }))}
            >
              <option value="ALL">Tất cả</option>
              {f.values.map((v) => (
                <option key={v} value={v}>
                  {f.key === 'status' ? statusInfo(v).label : v}
                </option>
              ))}
            </OpsSelect>
          </FilterField>
        )),
      ].filter(Boolean);

  const fields = [
    <FilterField key="search" label="Tìm kiếm">
      <input
        className={opsInput}
        placeholder={isAudit ? 'Nội dung, ID, người thực hiện' : 'Lọc theo nội dung'}
        value={search}
        onChange={(e) => setSearch(e.target.value)}
      />
    </FilterField>,
    ...selectFields,
    timeField,
  ];

  // ─── Ô bảng ────────────────────────────────────────────────────────────────
  const renderCell = (row: ApiRow, c: string, isLast: boolean) => {
    const align = isLast || NUMERIC.has(c) ? 'text-right' : '';
    if (c === 'action') {
      const actionStr = str(row[c]);
      return (
        <td key={c} className={`${opsTd} whitespace-nowrap ${actionTone(actionStr)} ${align}`}>
          {actionStr || '—'}
        </td>
      );
    }
    if (c === 'actor_user_id') {
      const actorId = str(row[c]);
      return (
        <td key={c} className={`${opsTd} max-w-[18rem] truncate ${align}`} title={actorId}>
          {actorId ? actorLabel(actorId) : '—'}
        </td>
      );
    }
    if (c === 'entity_id') {
      const eid = str(row[c]);
      return (
        <td key={c} className={`${opsTd} whitespace-nowrap font-normal text-slate-500 ${align}`} title={eid}>
          {eid ? shortId(eid) : '—'}
        </td>
      );
    }
    if (c === 'status' && str(row[c])) {
      const info = statusInfo(str(row[c]));
      return (
        <td key={c} className={`${opsTd} whitespace-nowrap font-semibold ${info.tone} ${align}`}>
          {info.label}
        </td>
      );
    }
    const isError = (c === 'level' && /ERROR/i.test(str(row[c]))) || (c === 'error_message' && str(row[c]));
    return (
      <td
        key={c}
        className={`${opsTd} max-w-[28rem] truncate ${isTime(c) ? 'whitespace-nowrap tabular-nums' : ''} ${NUMERIC.has(c) ? 'tabular-nums' : ''} ${isError ? 'text-danger' : ''} ${align}`}
        title={c === 'message' || c === 'error_message' ? str(row[c]) : undefined}
      >
        {cell(row, c)}
      </td>
    );
  };

  const from = shown.length === 0 ? 0 : (page - 1) * PAGE_SIZE + 1;
  const to = Math.min(page * PAGE_SIZE, shown.length);
  const summary =
    list.length === 0
      ? '0 bản ghi'
      : shown.length === 0
        ? `0 / ${list.length} bản ghi phù hợp bộ lọc.`
        : `Hiển thị ${from}–${to} trong ${shown.length}${shown.length === list.length ? '' : ` / ${list.length}`} bản ghi mới nhất. Bấm một dòng để xem đầy đủ.`;

  return (
    <div className="space-y-[clamp(1.75rem,3vw,2.5rem)]">
      <OpsHeadline
        eyebrow="Vận hành"
        line1={isAudit ? 'Nhật ký kiểm toán.' : 'Nhật ký hệ thống.'}
        line2={isAudit ? 'Ai đã thay đổi gì.' : 'Lỗi, lượt gọi AI và tác vụ nền.'}
        aside={
          <button type="button" onClick={handleExportCsv} disabled={shown.length === 0} className={opsOutlineButton}>
            Xuất CSV
          </button>
        }
      />

      {isAudit ? (
        <StatTabs
          label="Nhóm hành động"
          value={actionCategory}
          onChange={setActionCategory}
          tabs={ACTION_TABS.map((t) => ({ ...t, sub: `${actionCounts[t.value]} bản ghi` }))}
        />
      ) : (
        <StatTabs
          label="Nhóm nhật ký"
          value={tab}
          onChange={changeTab}
          tabs={LOG_TABS.map((t, i) => {
            const data = tabCounts[i]?.data;
            return { ...t, sub: data ? `${data.length} bản ghi` : tabCounts[i]?.isError ? 'Không tải được' : '…' };
          })}
        />
      )}

      <div className="space-y-4">
        <FilterGrid count={fields.length}>{fields}</FilterGrid>
        {timeFilter === 'custom' && (
          <div className="flex flex-wrap items-end gap-x-6 gap-y-3">
            <FilterField label="Từ ngày">
              <input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} className={`${opsInput} w-44`} />
            </FilterField>
            <FilterField label="Đến ngày">
              <input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} className={`${opsInput} w-44`} />
            </FilterField>
          </div>
        )}
      </div>

      {query.isError && <Note tone="danger">Không tải được dữ liệu giám sát.</Note>}

      <section>
        <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2 pb-3 text-[14px] text-slate-600">
          <p>{query.isLoading ? 'Đang tải…' : summary}</p>
          {hasActiveFilters && (
            <button type="button" onClick={resetFilters} className="font-medium text-brand hover:text-brand-800">
              Xoá bộ lọc
            </button>
          )}
        </div>

        {shown.length === 0 ? (
          <>
            <div className="border-b border-ink" />
            {query.isLoading ? (
              <OpsEmpty title="Đang tải bản ghi…" />
            ) : list.length === 0 ? (
              <OpsEmpty title={EMPTY_TEXT[category]} detail="Bản ghi mới sẽ hiện ở đây." />
            ) : (
              <OpsEmpty title="Không có bản ghi nào phù hợp bộ lọc." detail="Thử bỏ bớt điều kiện lọc." />
            )}
          </>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] text-left">
                <thead>
                  <tr className="border-b border-ink">
                    {columns.map((c, i) => (
                      <th key={c} className={`${opsTh} ${i === columns.length - 1 || NUMERIC.has(c) ? 'text-right' : ''}`}>
                        {COLUMN_LABELS_VI[c] ?? c}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="text-ink">
                  {pageRows.map((row, i) => (
                    <tr
                      key={str(row.id) || i}
                      onClick={() => setOpen(row)}
                      onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), setOpen(row))}
                      tabIndex={0}
                      className="cursor-pointer border-b border-border transition-colors hover:bg-slate-100/70 focus-visible:bg-slate-100/70 focus-visible:outline-none"
                    >
                      {columns.map((c, ci) => renderCell(row, c, ci === columns.length - 1))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <OpsPager page={page} pageCount={pageCount} onChange={(next) => setPageState({ key: filterKey, page: next })} />
          </>
        )}
      </section>

      {open && (
        <Modal title="Chi tiết bản ghi" width="max-w-3xl" onClose={() => setOpen(null)}>
          <div className="space-y-6">
            <dl>
              <InfoRow label="Thời gian">{formatDateTime(open.created_at || open.started_at || open.timestamp)}</InfoRow>
              {Boolean(open.action) && (
                <InfoRow label="Hành động">
                  <span className={actionTone(str(open.action))}>{str(open.action)}</span>
                </InfoRow>
              )}
              {Boolean(open.status) && (
                <InfoRow label="Trạng thái">
                  <span className={statusInfo(str(open.status)).tone}>{statusInfo(str(open.status)).label}</span>
                </InfoRow>
              )}
              {Boolean(open.entity_type) && <InfoRow label="Loại đối tượng">{str(open.entity_type)}</InfoRow>}
              {Boolean(open.entity_id) && (
                <InfoRow label="ID đối tượng">
                  <span className="break-all font-mono text-[13px]">{str(open.entity_id)}</span>
                </InfoRow>
              )}
              {Boolean(open.actor_user_id) && (
                <InfoRow label="Người thực hiện">
                  {userMap.get(str(open.actor_user_id)) && (
                    <span className="block">
                      {userMap.get(str(open.actor_user_id))?.name} ({userMap.get(str(open.actor_user_id))?.role})
                    </span>
                  )}
                  <span className="break-all font-mono text-[12px] text-slate-500">{str(open.actor_user_id)}</span>
                </InfoRow>
              )}
              {Boolean(open.ip_address) && <InfoRow label="Địa chỉ IP">{str(open.ip_address)}</InfoRow>}
              {Boolean(open.error_message) && (
                <InfoRow label="Lỗi" tone="danger">
                  <span className="whitespace-pre-wrap break-words">{str(open.error_message)}</span>
                </InfoRow>
              )}
            </dl>

            <div>
              <div className="mb-2 flex items-center justify-between">
                <span className="text-[13px] text-slate-600">Dữ liệu thô (JSON)</span>
                <button
                  type="button"
                  onClick={() => handleCopyJson(open)}
                  className="inline-flex items-center gap-1.5 text-[13px] font-medium text-brand hover:text-brand-800"
                >
                  {copied ? <Check size={14} /> : <Copy size={14} />}
                  <span>{copied ? 'Đã sao chép' : 'Sao chép JSON'}</span>
                </button>
              </div>
              <pre className="max-h-[360px] overflow-auto border-y border-border py-4 font-mono text-[12px] leading-5 text-slate-700">
                {JSON.stringify(open, null, 2)}
              </pre>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
