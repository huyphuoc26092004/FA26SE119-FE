import 'dart:math' as math;

import 'text_search.dart';

/// Provinces with their spellings and centre point, same table as the web
/// (src/utils/vnLocation.ts). Used to group job locations and sort by distance.
class VnLocation {
  const VnLocation(this.key, this.label, this.aliases, [this.lat, this.lng]);
  final String key;
  final String label;
  final List<String> aliases;
  final double? lat, lng;
}

const vnLocations = [
  VnLocation('hcm', 'TP. Hồ Chí Minh', ['ho chi minh', 'hcm', 'tphcm', 'tp.hcm', 'sai gon', 'saigon', 'hochiminh'], 10.7769, 106.7009),
  VnLocation('hanoi', 'Hà Nội', ['ha noi', 'hanoi', 'hn'], 21.0285, 105.8542),
  VnLocation('danang', 'Đà Nẵng', ['da nang', 'danang'], 16.0544, 108.2022),
  VnLocation('haiphong', 'Hải Phòng', ['hai phong', 'haiphong'], 20.8449, 106.6881),
  VnLocation('cantho', 'Cần Thơ', ['can tho', 'cantho'], 10.0452, 105.7469),
  VnLocation('binhduong', 'Bình Dương', ['binh duong', 'thu dau mot', 'di an', 'thuan an'], 10.9804, 106.6519),
  VnLocation('dongnai', 'Đồng Nai', ['dong nai', 'bien hoa'], 10.9574, 106.8427),
  VnLocation('bariavungtau', 'Bà Rịa - Vũng Tàu', ['vung tau', 'ba ria'], 10.346, 107.0843),
  VnLocation('longan', 'Long An', ['long an', 'tan an'], 10.5356, 106.4137),
  VnLocation('bacninh', 'Bắc Ninh', ['bac ninh'], 21.1861, 106.0763),
  VnLocation('bacgiang', 'Bắc Giang', ['bac giang'], 21.2731, 106.1946),
  VnLocation('hungyen', 'Hưng Yên', ['hung yen'], 20.6464, 106.0511),
  VnLocation('haiduong', 'Hải Dương', ['hai duong'], 20.9373, 106.3146),
  VnLocation('vinhphuc', 'Vĩnh Phúc', ['vinh phuc', 'vinh yen'], 21.3089, 105.6049),
  VnLocation('thainguyen', 'Thái Nguyên', ['thai nguyen'], 21.5942, 105.8482),
  VnLocation('quangninh', 'Quảng Ninh', ['quang ninh', 'ha long'], 20.9517, 107.0805),
  VnLocation('thanhhoa', 'Thanh Hóa', ['thanh hoa'], 19.8067, 105.7852),
  VnLocation('nghean', 'Nghệ An', ['nghe an', 'vinh city', 'tp vinh'], 18.6796, 105.6813),
  VnLocation('hue', 'Huế', ['hue', 'thua thien'], 16.4637, 107.5909),
  VnLocation('quangnam', 'Quảng Nam', ['quang nam', 'hoi an', 'tam ky'], 15.5394, 108.0191),
  VnLocation('quangngai', 'Quảng Ngãi', ['quang ngai'], 15.1214, 108.8044),
  VnLocation('binhdinh', 'Bình Định', ['binh dinh', 'quy nhon'], 13.782, 109.2197),
  VnLocation('khanhhoa', 'Khánh Hòa', ['khanh hoa', 'nha trang'], 12.2388, 109.1967),
  VnLocation('lamdong', 'Lâm Đồng', ['lam dong', 'da lat', 'dalat'], 11.9404, 108.4583),
  VnLocation('daklak', 'Đắk Lắk', ['dak lak', 'daklak', 'buon ma thuot'], 12.6667, 108.05),
  VnLocation('tayninh', 'Tây Ninh', ['tay ninh'], 11.3101, 106.0983),
  VnLocation('angiang', 'An Giang', ['an giang', 'long xuyen'], 10.3864, 105.4352),
  VnLocation('kiengiang', 'Kiên Giang', ['kien giang', 'rach gia', 'phu quoc'], 10.0125, 105.0809),
  VnLocation('remote', 'Từ xa (Remote)', ['remote', 'tu xa', 'work from home', 'wfh']),
  VnLocation('overseas', 'Nước ngoài', ['overseas', 'nuoc ngoai', 'japan', 'nhat ban', 'singapore', 'korea', 'han quoc']),
];

final _byKey = {for (final l in vnLocations) l.key: l};
// Longer aliases first so "thu dau mot" wins over short ones.
final _aliases = [
  for (final l in vnLocations)
    for (final a in l.aliases) (alias: a, key: l.key),
]..sort((a, b) => b.alias.length.compareTo(a.alias.length));

VnLocation? locationByKey(String key) => _byKey[key];

/// Every province named in the text ("Hà Nội, Hồ Chí Minh" gives two).
List<String> locationKeys(String? text) {
  final folded = ' ${foldText(text).replaceAll(RegExp(r'[^a-z0-9.]+'), ' ')} ';
  if (folded.trim().isEmpty) return const [];
  final found = <String>[];
  for (final a in _aliases) {
    if (found.contains(a.key)) continue;
    // Short aliases (hn, hcm) must stand alone as a word.
    if (folded.contains(' ${a.alias} ') || (a.alias.length > 4 && folded.contains(a.alias))) found.add(a.key);
  }
  return found;
}

/// "Ho Chi Minh City, Vietnam" → "TP. Hồ Chí Minh".
String displayLocation(String? text) {
  final keys = locationKeys(text);
  if (keys.isEmpty) return (text ?? '').trim();
  return keys.map((k) => _byKey[k]?.label ?? k).join(', ');
}

double distanceKm(double lat1, double lng1, double lat2, double lng2) {
  double rad(double d) => d * math.pi / 180;
  final dLat = rad(lat2 - lat1), dLng = rad(lng2 - lng1);
  final h = math.pow(math.sin(dLat / 2), 2) + math.cos(rad(lat1)) * math.cos(rad(lat2)) * math.pow(math.sin(dLng / 2), 2);
  return 2 * 6371 * math.asin(math.sqrt(h));
}

/// Nearest distance from a province to any place of a job. Remote is 0 km;
/// unknown places give infinity so they sort last.
double nearestDistanceKm(String? jobLocation, String fromKey) {
  final from = _byKey[fromKey];
  final keys = locationKeys(jobLocation);
  if (keys.contains('remote')) return 0;
  if (from?.lat == null) return double.infinity;
  var best = double.infinity;
  for (final k in keys) {
    final l = _byKey[k];
    if (l?.lat == null) continue;
    best = math.min(best, distanceKm(from!.lat!, from.lng!, l!.lat!, l.lng!));
  }
  return best;
}
