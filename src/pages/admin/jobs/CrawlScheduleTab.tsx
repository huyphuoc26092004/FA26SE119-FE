import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Loader2, Plus } from 'lucide-react';
import {
  CheckBox,
  EmptyRow,
  InfoRow,
  Note,
  SectionHead,
  SubHead,
  brandLink,
  dangerLink,
  fieldLabel,
  pad2,
  primaryButton,
  underlineInput,
} from '../../../components/admin/AdminKit';
import { crawlErrorMessage, runJobCrawl, updateCrawlSettings } from '../../../services/jobCrawlService';
import type { CrawlSettings, CrawlSource } from '../../../types/jobCrawl';
import { CrawlSelectionFields, isSelectionComplete, isSourceComplete } from './CrawlSourceFields';
import { describeDelay, describeSource, emptySelection, expandSelection, formatDateTime, type CrawlSelection } from './crawlFormat';

const DELAY_PRESETS = ['PT1H', 'PT3H', 'PT6H', 'PT12H', 'PT24H', 'PT168H'];

/** Remount with key={settings.version} so the form picks up freshly loaded settings. */
export function CrawlScheduleTab({ settings, onSaved }: { settings: CrawlSettings; onSaved: (message: string) => void }) {
  const queryClient = useQueryClient();
  const [enabled, setEnabled] = useState(settings.enabled);
  const [fixedDelay, setFixedDelay] = useState(settings.fixedDelay);
  const [sources, setSources] = useState<CrawlSource[]>(settings.sources);
  const [adding, setAdding] = useState(false);
  const [selection, setSelection] = useState<CrawlSelection>(emptySelection);
  const [processedSources, setProcessedSources] = useState(0);
  const sameSource = (a: CrawlSource, b: CrawlSource) =>
    a.sourceSite === b.sourceSite &&
    a.keyword.toLowerCase() === b.keyword.toLowerCase() &&
    a.roleCategory.toLowerCase() === b.roleCategory.toLowerCase() &&
    a.location.toLowerCase() === b.location.toLowerCase();
  // Tổ hợp mới, bỏ những nguồn đã có trong lịch.
  const newSources = expandSelection(selection).filter((n) => !sources.some((s) => sameSource(s, n)));
  const roomLeft = 20 - sources.length;

  const mutation = useMutation({
    mutationFn: () => updateCrawlSettings({ enabled, fixedDelay, actorId: settings.actorId, sources }),
    onSuccess: (saved) => {
      queryClient.setQueryData(['admin', 'crawl-settings'], saved);
      onSaved('Đã lưu lịch thu thập tự động.');
    },
  });

  const collection = useMutation({
    mutationFn: async (savedSources: CrawlSource[]) => {
      setProcessedSources(0);
      const issues: string[] = [];
      for (const [index, source] of savedSources.entries()) {
        try {
          const run = await runJobCrawl({ ...source, urls: [] });
          if (run.status !== 'COMPLETED') {
            issues.push(`${describeSource(source)}: ${run.status === 'PARTIAL' ? 'Thu thập một phần' : 'Chưa hoàn tất'}`);
          }
        } catch (error) {
          issues.push(`${describeSource(source)}: ${crawlErrorMessage(error, 'Không thu thập được tin.')}`);
        }
        setProcessedSources(index + 1);
        void queryClient.invalidateQueries({ queryKey: ['admin', 'crawl-runs'] });
      }
      return { total: savedSources.length, issues };
    },
  });

  const canSave =
    !mutation.isPending && !collection.isPending && sources.every(isSourceComplete) && sources.length <= 20 && (!enabled || sources.length > 0) && fixedDelay.trim() !== '';

  return (
    <div className="space-y-12">
      <section className="space-y-6">
        <SectionHead index="01" title="Chạy tự động" meta={settings.configurationSource === 'DATABASE' ? `Phiên bản ${settings.version}` : 'Đang dùng cấu hình từ .env'} />
        <CheckBox
          checked={enabled}
          onChange={setEnabled}
          label="Bật thu thập định kỳ"
          description="Backend lần lượt chạy từng nguồn bên dưới, nghỉ theo chu kỳ đã chọn giữa hai lần chạy."
        />
        <div className="grid gap-x-8 gap-y-4 sm:grid-cols-[minmax(0,16rem)_minmax(0,1fr)] sm:items-end">
          <label className="block">
            <span className={fieldLabel}>Chu kỳ (ISO-8601, ví dụ PT6H)</span>
            <input className={underlineInput} value={fixedDelay} onChange={(e) => setFixedDelay(e.target.value.toUpperCase())} />
          </label>
          <div className="flex flex-wrap gap-x-5 gap-y-2 pb-2.5 text-[13px]">
            {DELAY_PRESETS.map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setFixedDelay(p)}
                className={`border-b pb-px transition-colors ${fixedDelay === p ? 'border-ink text-ink' : 'border-transparent text-slate-500 hover:text-ink'}`}
              >
                {describeDelay(p)}
              </button>
            ))}
          </div>
        </div>
        <p className="text-[13px] text-slate-500">Mỗi {describeDelay(fixedDelay)} một lần.</p>
      </section>

      <section className="space-y-6">
        <SectionHead
          index="02"
          title="Nguồn thu thập"
          meta={`${sources.length}/20`}
          action={
            <button type="button" className={brandLink} disabled={sources.length >= 20} onClick={() => setAdding((v) => !v)}>
              <Plus size={14} /> {adding ? 'Đóng' : 'Thêm nguồn'}
            </button>
          }
        />
        <div className="space-y-3">
          <button
            type="button"
            className={primaryButton}
            disabled={settings.sources.length === 0 || mutation.isPending || collection.isPending}
            onClick={() => collection.mutate(settings.sources)}
          >
            {collection.isPending && <Loader2 size={16} className="animate-spin" />}
            Thu thập ngay ({settings.sources.length} nguồn đã lưu)
          </button>
          <div role="status">
            {collection.isPending && (
              <p className="text-sm text-slate-600">Đã xử lý {processedSources}/{settings.sources.length} nguồn. Giữ trang mở đến khi hoàn tất.</p>
            )}
            {collection.data && (
              <p className="text-sm text-slate-600">
                Đã xử lý {collection.data.total} nguồn. {collection.data.issues.length > 0
                  ? `${collection.data.issues.length} nguồn cần xem lại.`
                  : 'Tất cả nguồn đã hoàn tất.'} Xem chi tiết trong lịch sử thu thập.
              </p>
            )}
          </div>
          {!!collection.data?.issues.length && (
            <Note tone="danger">
              <ul className="list-disc space-y-1 pl-4">
                {collection.data.issues.map((issue) => <li key={issue}>{issue}</li>)}
              </ul>
            </Note>
          )}
        </div>
        {adding && (
          <div className="space-y-5 border-b border-border pb-8">
            <SubHead title="Chọn nguồn cần thêm" />
            <CrawlSelectionFields value={selection} onChange={setSelection} />
            <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
              <button
                type="button"
                className={primaryButton}
                disabled={!isSelectionComplete(selection) || newSources.length === 0 || newSources.length > roomLeft}
                onClick={() => {
                  setSources((l) => [...l, ...newSources]);
                  setSelection(emptySelection());
                  setAdding(false);
                }}
              >
                Thêm {newSources.length} nguồn
              </button>
              <span className={`text-[13px] ${newSources.length > roomLeft ? 'text-danger' : 'text-slate-500'}`}>
                {newSources.length > roomLeft
                  ? `Lịch chỉ còn chỗ cho ${roomLeft} nguồn (tối đa 20). Bỏ bớt lựa chọn.`
                  : 'Mỗi tổ hợp trang × từ khoá × vai trò × địa điểm thành một nguồn trong lịch.'}
              </span>
            </div>
          </div>
        )}
        {sources.length === 0 && <EmptyRow>Chưa có nguồn nào.</EmptyRow>}
        {sources.length > 0 && (
          <ul>
            {sources.map((source, i) => (
              <li key={`${describeSource(source)}-${i}`} className="grid gap-1 border-b border-border py-3 md:grid-cols-[2.5rem_minmax(0,1fr)_12rem_auto] md:items-baseline md:gap-6">
                <span className="text-xs tabular-nums text-slate-500">{pad2(i + 1)}</span>
                <span className="text-[15px] text-ink">{describeSource(source)}</span>
                <span className="text-[13px] text-slate-600">
                  {source.limit} tin · {source.maxPages} trang
                </span>
                <button type="button" className={dangerLink} onClick={() => setSources((l) => l.filter((_, j) => j !== i))}>
                  Xoá
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="space-y-6">
        {settings.configurationSource === 'DATABASE' && (
          <dl>
            <InfoRow label="Cập nhật lần cuối">{formatDateTime(settings.updatedAt)}</InfoRow>
          </dl>
        )}
        {settings.configurationSource === 'ENVIRONMENT' && (
          <Note>Lịch hiện lấy từ biến JOB_COLLECTION_* trong .env. Sau khi lưu ở đây, backend dùng cấu hình trong cơ sở dữ liệu.</Note>
        )}
        {mutation.isError && (
          <Note tone="danger">
            <span className="whitespace-pre-line">{crawlErrorMessage(mutation.error, 'Không lưu được lịch.')}</span>
          </Note>
        )}
        <button type="button" className={primaryButton} disabled={!canSave} onClick={() => mutation.mutate()}>
          {mutation.isPending && <Loader2 size={16} className="animate-spin" />}
          Lưu lịch tự động
        </button>
      </section>
    </div>
  );
}
