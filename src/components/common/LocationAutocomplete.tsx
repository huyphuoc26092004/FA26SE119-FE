import { useEffect, useId, useRef, useState, type InputHTMLAttributes, type KeyboardEvent } from 'react';
import { Loader2, MapPin } from 'lucide-react';
import { searchProvinces, searchWards, type LocationSuggestion } from '../../utils/vnAdminSearch';

type InputProps = Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'onSelect'>;

/**
 * Ô nhập địa điểm có gợi ý khi gõ: tỉnh/thành gợi ý ngay, phường/xã lấy từ API địa giới hành chính.
 * Người dùng vẫn gõ tự do được (VD: Singapore, Remote); gợi ý chỉ giúp ghi đúng tên.
 */
export function LocationAutocomplete({
  value,
  onChange,
  onPick,
  onEnter,
  provincesOnly = false,
  className = '',
  ...inputProps
}: InputProps & {
  value: string;
  onChange: (value: string) => void;
  /** Gọi khi chọn một gợi ý; mặc định chỉ ghi giá trị vào ô. */
  onPick?: (value: string) => void;
  /** Enter khi không có gợi ý nào đang được chọn. */
  onEnter?: () => void;
  /** Chỉ gợi ý tỉnh/thành, không hỏi phường/xã. */
  provincesOnly?: boolean;
}) {
  const listId = useId();
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [wards, setWards] = useState<LocationSuggestion[]>([]);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const typed = useRef(false);

  const query = value.trim();
  const provinces = open ? searchProvinces(query, provincesOnly ? 8 : 4) : [];

  useEffect(() => {
    if (provincesOnly || !open || !typed.current || query.length < 2) {
      setWards([]);
      setLoading(false);
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    const timer = window.setTimeout(() => {
      searchWards(query, controller.signal)
        .then((items) => { setWards(items); setFailed(false); })
        .catch((err: unknown) => {
          if ((err as { name?: string })?.name === 'AbortError') return;
          setWards([]);
          setFailed(true);
        })
        .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    }, 300);
    return () => { controller.abort(); window.clearTimeout(timer); };
  }, [query, open, provincesOnly]);

  const seen = new Set<string>();
  const options = [...provinces, ...wards].filter((o) => !seen.has(o.value) && seen.add(o.value) && o.value !== query);
  const showList = open && typed.current && query.length > 0 && (options.length > 0 || loading || failed);

  const pick = (option: LocationSuggestion) => {
    typed.current = false;
    setOpen(false);
    setActive(-1);
    if (onPick) onPick(option.value);
    else onChange(option.value);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown' && options.length) {
      e.preventDefault();
      setOpen(true);
      setActive((i) => (i + 1) % options.length);
    } else if (e.key === 'ArrowUp' && options.length) {
      e.preventDefault();
      setActive((i) => (i <= 0 ? options.length - 1 : i - 1));
    } else if (e.key === 'Escape' && showList) {
      e.preventDefault();
      setOpen(false);
    } else if (e.key === 'Enter') {
      if (showList && active >= 0 && options[active]) {
        e.preventDefault();
        pick(options[active]);
      } else if (onEnter) {
        e.preventDefault();
        setOpen(false);
        onEnter();
      }
    }
  };

  return (
    <div className="relative w-full">
      <input
        {...inputProps}
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={showList}
        aria-controls={listId}
        aria-activedescendant={showList && active >= 0 ? `${listId}-${active}` : undefined}
        autoComplete="off"
        value={value}
        onChange={(e) => {
          typed.current = true;
          setOpen(true);
          setActive(-1);
          onChange(e.target.value);
        }}
        onFocus={(e) => { setOpen(true); inputProps.onFocus?.(e); }}
        onBlur={(e) => { setOpen(false); inputProps.onBlur?.(e); }}
        onKeyDown={onKeyDown}
        className={className}
      />
      {showList && (
        <ul
          id={listId}
          role="listbox"
          className="absolute left-0 right-0 top-full z-40 mt-1 max-h-72 overflow-y-auto rounded-xl border border-ink/15 bg-canvas py-1 shadow-lg"
        >
          {options.map((option, i) => (
            <li
              key={option.value}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={i === active}
              // mousedown để chọn trước khi ô mất focus và danh sách đóng lại.
              onMouseDown={(e) => { e.preventDefault(); pick(option); }}
              onMouseEnter={() => setActive(i)}
              className={`flex cursor-pointer items-start gap-2.5 px-3 py-2 text-sm ${i === active ? 'bg-ink/5' : ''}`}
            >
              <MapPin size={15} aria-hidden="true" className="mt-0.5 shrink-0 text-slate-500" />
              <span className="min-w-0">
                <span className="block truncate text-ink">{option.value}</span>
                <span className="block truncate text-xs text-slate-500">{option.hint}</span>
              </span>
            </li>
          ))}
          {loading && (
            <li role="presentation" className="flex items-center gap-2 px-3 py-2 text-xs text-slate-500">
              <Loader2 size={13} className="animate-spin" aria-hidden="true" /> Đang tìm phường/xã…
            </li>
          )}
          {failed && !loading && (
            <li role="presentation" className="px-3 py-2 text-xs text-slate-500">
              Không tải được gợi ý phường/xã. Bạn vẫn có thể gõ tay.
            </li>
          )}
        </ul>
      )}
    </div>
  );
}
