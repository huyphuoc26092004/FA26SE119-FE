import { foldText } from './textSearch';

/**
 * Gợi ý địa điểm Việt Nam theo đơn vị hành chính mới (34 tỉnh/thành, phường/xã sau sáp nhập 2025).
 * Nguồn: API công khai provinces.open-api.vn (v2), gọi thẳng từ trình duyệt, không cần khoá.
 * Danh sách tỉnh có sẵn trong mã để gợi ý tức thì và vẫn chạy khi API lỗi;
 * phường/xã (hơn 3.000 mục) thì hỏi API theo từ khoá.
 */
const API = 'https://provinces.open-api.vn/api/v2';

export interface LocationSuggestion {
  /** Giá trị ghi vào ô, ví dụ "Phường Bến Thành, Hồ Chí Minh". */
  value: string;
  /** Dòng phụ, ví dụ "Phường · TP. Hồ Chí Minh". */
  hint: string;
  kind: 'province' | 'ward';
}

interface Province {
  code: number;
  name: string;
}

// Đúng như API trả về (12/2026); tên được làm mới từ API khi tải được.
let provinces: Province[] = [
  [1, 'Thành phố Hà Nội'], [4, 'Tỉnh Cao Bằng'], [8, 'Tỉnh Tuyên Quang'], [11, 'Tỉnh Điện Biên'],
  [12, 'Tỉnh Lai Châu'], [14, 'Tỉnh Sơn La'], [15, 'Tỉnh Lào Cai'], [19, 'Tỉnh Thái Nguyên'],
  [20, 'Tỉnh Lạng Sơn'], [22, 'Thành phố Quảng Ninh'], [24, 'Thành phố Bắc Ninh'], [25, 'Tỉnh Phú Thọ'],
  [31, 'Thành phố Hải Phòng'], [33, 'Tỉnh Hưng Yên'], [37, 'Tỉnh Ninh Bình'], [38, 'Tỉnh Thanh Hóa'],
  [40, 'Tỉnh Nghệ An'], [42, 'Tỉnh Hà Tĩnh'], [44, 'Tỉnh Quảng Trị'], [46, 'Thành phố Huế'],
  [48, 'Thành phố Đà Nẵng'], [51, 'Tỉnh Quảng Ngãi'], [52, 'Tỉnh Gia Lai'], [56, 'Tỉnh Khánh Hòa'],
  [66, 'Tỉnh Đắk Lắk'], [68, 'Tỉnh Lâm Đồng'], [75, 'Thành phố Đồng Nai'], [79, 'Thành phố Hồ Chí Minh'],
  [80, 'Tỉnh Tây Ninh'], [82, 'Tỉnh Đồng Tháp'], [86, 'Tỉnh Vĩnh Long'], [91, 'Tỉnh An Giang'],
  [92, 'Thành phố Cần Thơ'], [96, 'Tỉnh Cà Mau'],
].map(([code, name]) => ({ code: code as number, name: name as string }));

let provincesLoaded: Promise<void> | null = null;

/** "Thành phố Hồ Chí Minh" → "Hồ Chí Minh"; "Tỉnh Gia Lai" → "Gia Lai". */
export function shortProvinceName(name: string): string {
  return name.replace(/^(Thành phố|Tỉnh)\s+/i, '').trim();
}

function provinceHint(name: string): string {
  return name.startsWith('Thành phố') ? `TP. ${shortProvinceName(name)}` : name;
}

function loadProvinces(): Promise<void> {
  provincesLoaded ??= fetch(`${API}/p/`)
    .then((res) => (res.ok ? res.json() : Promise.reject(new Error(String(res.status)))))
    .then((data: Province[]) => {
      if (Array.isArray(data) && data.length) provinces = data.map(({ code, name }) => ({ code, name }));
    })
    .catch(() => {
      // Giữ danh sách có sẵn; lần sau thử lại.
      provincesLoaded = null;
    });
  return provincesLoaded;
}

// Cách viết tắt quen dùng → mã tỉnh/thành.
const PROVINCE_ALIASES: Record<string, number> = { hcm: 79, tphcm: 79, 'tp hcm': 79, 'sai gon': 79, saigon: 79, hn: 1 };

/** 0: khớp đầu tên, 1: khớp đầu một từ, 2: nằm giữa từ (chỉ khi gõ từ 3 ký tự), -1: không khớp. */
function matches(name: string, query: string): number {
  const folded = foldText(name);
  const short = foldText(shortProvinceName(name));
  if (short.startsWith(query)) return 0;
  if (` ${folded}`.includes(` ${query}`)) return 1;
  return query.length >= 3 && folded.includes(query) ? 2 : -1;
}

/** Tỉnh/thành khớp từ khoá, xếp: khớp đầu tên trước. Không cần mạng. */
export function searchProvinces(query: string, limit = 6): LocationSuggestion[] {
  const q = foldText(query);
  if (!q) return [];
  const alias = PROVINCE_ALIASES[q.replace(/\./g, '')];
  return provinces
    .map((p) => ({ p, rank: p.code === alias ? 0 : matches(p.name, q) }))
    .filter(({ rank }) => rank >= 0)
    .sort((a, b) => a.rank - b.rank)
    .slice(0, limit)
    .map(({ p }) => ({ value: shortProvinceName(p.name), hint: p.name.startsWith('Tỉnh') ? 'Tỉnh' : 'Thành phố', kind: 'province' as const }));
}

/** Phường/xã khớp từ khoá, lấy từ API. Ném lỗi khi gọi API thất bại (trừ khi bị huỷ). */
export async function searchWards(query: string, signal?: AbortSignal, limit = 6): Promise<LocationSuggestion[]> {
  const q = query.trim();
  if (foldText(q).length < 2) return [];
  await loadProvinces();
  const res = await fetch(`${API}/w/?search=${encodeURIComponent(q)}`, { signal });
  if (!res.ok) throw new Error(`Location API ${res.status}`);
  const data = (await res.json()) as { name: string; division_type: string; province_code: number }[];
  const byCode = new Map(provinces.map((p) => [p.code, p.name]));
  const folded = foldText(q);
  const ranked = data.map((w) => ({ w, rank: matches(w.name, folded) }));
  // API tìm gần đúng; có mục khớp thật thì bỏ các mục chỉ "na ná".
  const good = ranked.filter(({ rank }) => rank >= 0);
  return (good.length ? good.sort((a, b) => a.rank - b.rank) : ranked)
    .slice(0, limit)
    .map(({ w }) => {
      const province = byCode.get(w.province_code) ?? '';
      const type = w.division_type ? w.division_type[0].toUpperCase() + w.division_type.slice(1) : '';
      return {
        value: [w.name, shortProvinceName(province)].filter(Boolean).join(', '),
        hint: [type, provinceHint(province)].filter(Boolean).join(' · '),
        kind: 'ward' as const,
      };
    });
}
