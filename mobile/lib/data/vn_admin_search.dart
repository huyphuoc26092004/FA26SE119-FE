import 'package:dio/dio.dart';

import 'text_search.dart';

/// Vietnamese places after the 2025 merger (34 provinces/cities, new wards), as on the web
/// (src/utils/vnAdminSearch.ts). Provinces are built in so suggestions work offline; wards
/// (3,000+) come from the public API provinces.open-api.vn (v2), no key needed.
const _api = 'https://provinces.open-api.vn/api/v2';

class LocationSuggestion {
  const LocationSuggestion(this.value, this.hint);

  /// Text written into the field, e.g. "Phường Bến Thành, Hồ Chí Minh".
  final String value;

  /// Second line, e.g. "Phường · TP. Hồ Chí Minh".
  final String hint;
}

var _provinces = <int, String>{
  1: 'Thành phố Hà Nội', 4: 'Tỉnh Cao Bằng', 8: 'Tỉnh Tuyên Quang', 11: 'Tỉnh Điện Biên', 12: 'Tỉnh Lai Châu', 14: 'Tỉnh Sơn La',
  15: 'Tỉnh Lào Cai', 19: 'Tỉnh Thái Nguyên', 20: 'Tỉnh Lạng Sơn', 22: 'Thành phố Quảng Ninh', 24: 'Thành phố Bắc Ninh', 25: 'Tỉnh Phú Thọ',
  31: 'Thành phố Hải Phòng', 33: 'Tỉnh Hưng Yên', 37: 'Tỉnh Ninh Bình', 38: 'Tỉnh Thanh Hóa', 40: 'Tỉnh Nghệ An', 42: 'Tỉnh Hà Tĩnh',
  44: 'Tỉnh Quảng Trị', 46: 'Thành phố Huế', 48: 'Thành phố Đà Nẵng', 51: 'Tỉnh Quảng Ngãi', 52: 'Tỉnh Gia Lai', 56: 'Tỉnh Khánh Hòa',
  66: 'Tỉnh Đắk Lắk', 68: 'Tỉnh Lâm Đồng', 75: 'Thành phố Đồng Nai', 79: 'Thành phố Hồ Chí Minh', 80: 'Tỉnh Tây Ninh', 82: 'Tỉnh Đồng Tháp',
  86: 'Tỉnh Vĩnh Long', 91: 'Tỉnh An Giang', 92: 'Thành phố Cần Thơ', 96: 'Tỉnh Cà Mau',
};

final _dio = Dio(BaseOptions(baseUrl: _api, connectTimeout: const Duration(seconds: 8), receiveTimeout: const Duration(seconds: 10)));
Future<void>? _loaded;

/// "Thành phố Hồ Chí Minh" → "Hồ Chí Minh"; "Tỉnh Gia Lai" → "Gia Lai".
String shortProvinceName(String name) => name.replaceFirst(RegExp(r'^(Thành phố|Tỉnh)\s+', caseSensitive: false), '').trim();

String _provinceHint(String name) => name.startsWith('Thành phố') ? 'TP. ${shortProvinceName(name)}' : name;

Future<void> _loadProvinces() => _loaded ??= () async {
      try {
        final data = (await _dio.get<List<dynamic>>('/p/')).data ?? const [];
        final next = {for (final p in data.whereType<Map>()) if (p['code'] is int && p['name'] is String) p['code'] as int: p['name'] as String};
        if (next.isNotEmpty) _provinces = next;
      } catch (_) {
        // Keep the built-in list; try again next time.
        _loaded = null;
      }
    }();

const _aliases = {'hcm': 79, 'tphcm': 79, 'tp hcm': 79, 'sai gon': 79, 'saigon': 79, 'hn': 1};

/// 0: the name starts with it, 1: a word starts with it, 2: inside a word (3+ letters), -1: no match.
int _rank(String name, String query) {
  final folded = foldText(name);
  if (foldText(shortProvinceName(name)).startsWith(query)) return 0;
  if (' $folded'.contains(' $query')) return 1;
  return query.length >= 3 && folded.contains(query) ? 2 : -1;
}

/// Provinces matching [query]; works without network.
List<LocationSuggestion> searchProvinces(String query, {int limit = 6}) {
  final q = foldText(query);
  if (q.isEmpty) return const [];
  final alias = _aliases[q.replaceAll('.', '')];
  final ranked = [
    for (final e in _provinces.entries)
      if ((e.key == alias ? 0 : _rank(e.value, q)) case final r when r >= 0) (e.value, r),
  ]..sort((a, b) => a.$2.compareTo(b.$2));
  return [for (final (name, _) in ranked.take(limit)) LocationSuggestion(shortProvinceName(name), name.startsWith('Tỉnh') ? 'Tỉnh' : 'Thành phố')];
}

/// Wards matching [query], from the API. Empty when the API cannot be reached.
Future<List<LocationSuggestion>> searchWards(String query, {int limit = 6}) async {
  final q = query.trim();
  if (foldText(q).length < 2) return const [];
  await _loadProvinces();
  try {
    final data = (await _dio.get<List<dynamic>>('/w/', queryParameters: {'search': q})).data ?? const [];
    final folded = foldText(q);
    final rows = [
      for (final w in data.whereType<Map>())
        if (w['name'] is String) (w, _rank(w['name'] as String, folded)),
    ];
    final good = rows.where((r) => r.$2 >= 0).toList()..sort((a, b) => a.$2.compareTo(b.$2));
    return [
      for (final (w, _) in (good.isEmpty ? rows : good).take(limit))
        () {
          final province = _provinces[w['province_code']] ?? '';
          final type = (w['division_type'] as String?) ?? '';
          return LocationSuggestion(
            [w['name'] as String, shortProvinceName(province)].where((s) => s.isNotEmpty).join(', '),
            [if (type.isNotEmpty) type[0].toUpperCase() + type.substring(1), if (province.isNotEmpty) _provinceHint(province)].join(' · '),
          );
        }(),
    ];
  } catch (_) {
    return const [];
  }
}
