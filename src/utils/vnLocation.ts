import { foldText } from './textSearch';

/**
 * Bảng địa điểm dùng chung cho "Khám phá việc làm" và "CV của tôi":
 * gom các cách viết khác nhau (HCM, Sài Gòn, Ho Chi Minh City...) về một tên chuẩn,
 * kèm toạ độ trung tâm để sắp xếp theo khoảng cách tới người dùng.
 */
export interface VnLocation {
  key: string;
  label: string;
  lat?: number;
  lng?: number;
  aliases: string[];
}

export const VN_LOCATIONS: VnLocation[] = [
  { key: 'hcm', label: 'TP. Hồ Chí Minh', lat: 10.7769, lng: 106.7009, aliases: ['ho chi minh', 'hcm', 'tphcm', 'tp.hcm', 'sai gon', 'saigon', 'hochiminh'] },
  { key: 'hanoi', label: 'Hà Nội', lat: 21.0285, lng: 105.8542, aliases: ['ha noi', 'hanoi', 'hn'] },
  { key: 'danang', label: 'Đà Nẵng', lat: 16.0544, lng: 108.2022, aliases: ['da nang', 'danang'] },
  { key: 'haiphong', label: 'Hải Phòng', lat: 20.8449, lng: 106.6881, aliases: ['hai phong', 'haiphong'] },
  { key: 'cantho', label: 'Cần Thơ', lat: 10.0452, lng: 105.7469, aliases: ['can tho', 'cantho'] },
  { key: 'binhduong', label: 'Bình Dương', lat: 10.9804, lng: 106.6519, aliases: ['binh duong', 'thu dau mot', 'di an', 'thuan an'] },
  { key: 'dongnai', label: 'Đồng Nai', lat: 10.9574, lng: 106.8427, aliases: ['dong nai', 'bien hoa'] },
  { key: 'bariavungtau', label: 'Bà Rịa - Vũng Tàu', lat: 10.346, lng: 107.0843, aliases: ['vung tau', 'ba ria'] },
  { key: 'longan', label: 'Long An', lat: 10.5356, lng: 106.4137, aliases: ['long an', 'tan an'] },
  { key: 'bacninh', label: 'Bắc Ninh', lat: 21.1861, lng: 106.0763, aliases: ['bac ninh'] },
  { key: 'bacgiang', label: 'Bắc Giang', lat: 21.2731, lng: 106.1946, aliases: ['bac giang'] },
  { key: 'hungyen', label: 'Hưng Yên', lat: 20.6464, lng: 106.0511, aliases: ['hung yen'] },
  { key: 'haiduong', label: 'Hải Dương', lat: 20.9373, lng: 106.3146, aliases: ['hai duong'] },
  { key: 'vinhphuc', label: 'Vĩnh Phúc', lat: 21.3089, lng: 105.6049, aliases: ['vinh phuc', 'vinh yen'] },
  { key: 'thainguyen', label: 'Thái Nguyên', lat: 21.5942, lng: 105.8482, aliases: ['thai nguyen'] },
  { key: 'quangninh', label: 'Quảng Ninh', lat: 20.9517, lng: 107.0805, aliases: ['quang ninh', 'ha long'] },
  { key: 'thanhhoa', label: 'Thanh Hóa', lat: 19.8067, lng: 105.7852, aliases: ['thanh hoa'] },
  { key: 'nghean', label: 'Nghệ An', lat: 18.6796, lng: 105.6813, aliases: ['nghe an', 'vinh city', 'tp vinh'] },
  { key: 'hue', label: 'Huế', lat: 16.4637, lng: 107.5909, aliases: ['hue', 'thua thien'] },
  { key: 'quangnam', label: 'Quảng Nam', lat: 15.5394, lng: 108.0191, aliases: ['quang nam', 'hoi an', 'tam ky'] },
  { key: 'quangngai', label: 'Quảng Ngãi', lat: 15.1214, lng: 108.8044, aliases: ['quang ngai'] },
  { key: 'binhdinh', label: 'Bình Định', lat: 13.782, lng: 109.2197, aliases: ['binh dinh', 'quy nhon'] },
  { key: 'khanhhoa', label: 'Khánh Hòa', lat: 12.2388, lng: 109.1967, aliases: ['khanh hoa', 'nha trang'] },
  { key: 'lamdong', label: 'Lâm Đồng', lat: 11.9404, lng: 108.4583, aliases: ['lam dong', 'da lat', 'dalat'] },
  { key: 'daklak', label: 'Đắk Lắk', lat: 12.6667, lng: 108.05, aliases: ['dak lak', 'daklak', 'buon ma thuot'] },
  { key: 'tayninh', label: 'Tây Ninh', lat: 11.3101, lng: 106.0983, aliases: ['tay ninh'] },
  { key: 'angiang', label: 'An Giang', lat: 10.3864, lng: 105.4352, aliases: ['an giang', 'long xuyen'] },
  { key: 'kiengiang', label: 'Kiên Giang', lat: 10.0125, lng: 105.0809, aliases: ['kien giang', 'rach gia', 'phu quoc'] },
  // Các tỉnh/thành còn lại trong danh sách 34 đơn vị sau sáp nhập 2025 (gợi ý ở ô địa điểm có thể trả về).
  { key: 'caobang', label: 'Cao Bằng', lat: 22.6657, lng: 106.2577, aliases: ['cao bang'] },
  { key: 'tuyenquang', label: 'Tuyên Quang', lat: 21.8233, lng: 105.2141, aliases: ['tuyen quang', 'ha giang'] },
  { key: 'dienbien', label: 'Điện Biên', lat: 21.386, lng: 103.0168, aliases: ['dien bien'] },
  { key: 'laichau', label: 'Lai Châu', lat: 22.3964, lng: 103.4583, aliases: ['lai chau'] },
  { key: 'sonla', label: 'Sơn La', lat: 21.3256, lng: 103.9188, aliases: ['son la'] },
  { key: 'laocai', label: 'Lào Cai', lat: 22.4856, lng: 103.9707, aliases: ['lao cai', 'yen bai', 'sapa'] },
  { key: 'langson', label: 'Lạng Sơn', lat: 21.8537, lng: 106.7615, aliases: ['lang son'] },
  { key: 'phutho', label: 'Phú Thọ', lat: 21.3227, lng: 105.4019, aliases: ['phu tho', 'viet tri'] },
  { key: 'ninhbinh', label: 'Ninh Bình', lat: 20.2506, lng: 105.9745, aliases: ['ninh binh', 'nam dinh', 'phu ly'] },
  { key: 'hatinh', label: 'Hà Tĩnh', lat: 18.3428, lng: 105.9057, aliases: ['ha tinh'] },
  { key: 'quangtri', label: 'Quảng Trị', lat: 17.4689, lng: 106.6223, aliases: ['quang tri', 'quang binh', 'dong hoi'] },
  { key: 'gialai', label: 'Gia Lai', lat: 13.9833, lng: 108.0, aliases: ['gia lai', 'pleiku'] },
  { key: 'dongthap', label: 'Đồng Tháp', lat: 10.3602, lng: 106.3597, aliases: ['dong thap', 'cao lanh', 'tien giang', 'my tho'] },
  { key: 'vinhlong', label: 'Vĩnh Long', lat: 10.2537, lng: 105.9722, aliases: ['vinh long', 'ben tre', 'tra vinh'] },
  { key: 'camau', label: 'Cà Mau', lat: 9.1769, lng: 105.1524, aliases: ['ca mau', 'bac lieu'] },
  { key: 'remote',label: 'Từ xa (Remote)', aliases: ['remote', 'tu xa', 'work from home', 'wfh'] },
  { key: 'overseas', label: 'Nước ngoài', aliases: ['overseas', 'nuoc ngoai', 'japan', 'nhat ban', 'singapore', 'korea', 'han quoc'] },
];

const BY_KEY = new Map(VN_LOCATIONS.map((loc) => [loc.key, loc]));
// Bí danh dài khớp trước để "thu dau mot" không bị "hn" chen vào.
const ALIASES = VN_LOCATIONS
  .flatMap((loc) => loc.aliases.map((alias) => ({ alias, key: loc.key })))
  .sort((a, b) => b.alias.length - a.alias.length);

export const locationByKey = (key: string) => BY_KEY.get(key);

/** Mọi địa điểm chuẩn xuất hiện trong chuỗi (một tin có thể ghi "Hà Nội, Hồ Chí Minh"). */
export function locationKeys(text: string | null | undefined): string[] {
  const folded = ` ${foldText(text).replace(/[^a-z0-9.]+/g, ' ')} `;
  if (!folded.trim()) return [];
  const found: string[] = [];
  for (const { alias, key } of ALIASES) {
    if (found.includes(key)) continue;
    // Bí danh ngắn (hn, hcm) phải đứng riêng một từ.
    if (folded.includes(` ${alias} `) || (alias.length > 4 && folded.includes(alias))) found.push(key);
  }
  return found;
}

/** Tên hiển thị chuẩn hoá: "Ho Chi Minh City, Vietnam" → "TP. Hồ Chí Minh". */
export function displayLocation(text: string | null | undefined): string {
  const keys = locationKeys(text);
  if (!keys.length) return String(text ?? '').trim();
  return keys.map((key) => BY_KEY.get(key)?.label ?? key).join(', ');
}

/** Khoảng cách theo đường chim bay (km). */
export function distanceKm(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const rad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

/**
 * Khoảng cách gần nhất từ người dùng tới một trong các địa điểm của tin.
 * Tin không có địa điểm xác định được xếp cuối.
 */
export function nearestDistanceKm(text: string | null | undefined, user: { lat: number; lng: number }): number {
  const keys = locationKeys(text);
  const distances = keys
    .map((key) => BY_KEY.get(key))
    .filter((loc): loc is VnLocation & { lat: number; lng: number } => loc?.lat != null && loc.lng != null)
    .map((loc) => distanceKm(user, loc));
  return distances.length ? Math.min(...distances) : Infinity;
}

/** Địa điểm chuẩn gần toạ độ nhất (để hiện "Bạn đang ở gần Hà Nội"). */
export function nearestLocation(user: { lat: number; lng: number }): VnLocation | undefined {
  let best: VnLocation | undefined;
  let bestDistance = Infinity;
  VN_LOCATIONS.forEach((loc) => {
    if (loc.lat == null || loc.lng == null) return;
    const d = distanceKm(user, { lat: loc.lat, lng: loc.lng });
    if (d < bestDistance) {
      bestDistance = d;
      best = loc;
    }
  });
  return best;
}
