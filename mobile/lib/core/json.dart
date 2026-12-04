/// Helpers for reading backend JSON. They follow the same rules as the web
/// app's `candidateMappers.ts`, so both apps show the same values.
typedef Json = Map<String, dynamic>;

/// Rows of a JSON array response.
List<Json> asList(dynamic body) =>
    body is List ? body.whereType<Map>().map((e) => Json.from(e)).toList() : const [];

Json asMap(dynamic body) => body is Map ? Json.from(body) : <String, dynamic>{};

/// First non-empty value among [keys]. Supports dotted paths (`tier.display_name`).
dynamic pick(Json j, List<String> keys) {
  for (final k in keys) {
    dynamic cur = j;
    for (final part in k.split('.')) {
      cur = cur is Map ? cur[part] : null;
    }
    if (cur != null && cur != '') return cur;
  }
  return null;
}

/// Trimmed text, or null when missing or blank.
String? str(Json j, List<String> keys) {
  final text = pick(j, keys)?.toString().trim();
  return text == null || text.isEmpty ? null : text;
}

num? number(Json j, List<String> keys) {
  final v = pick(j, keys);
  if (v is num) return v;
  if (v is String) return num.tryParse(v);
  return null;
}

int integer(Json j, List<String> keys, [int fallback = 0]) => number(j, keys)?.round() ?? fallback;

bool flag(Json j, List<String> keys) => pick(j, keys) == true;

/// Strings from `["a"]` or from objects, whose shape varies in AI results.
List<String> texts(dynamic value) {
  if (value is! List) return const [];
  return value
      .map((e) => e is Map
          ? e['name'] ?? e['skill'] ?? e['skill_name'] ?? e['title'] ?? e['text'] ?? e['description'] ?? e['reason']
          : e)
      .map((e) => e?.toString().trim() ?? '')
      .where((e) => e.isNotEmpty)
      .toList();
}

List<String> strings(Json j, List<String> keys) => texts(pick(j, keys));

List<Json> maps(Json j, List<String> keys) => asList(pick(j, keys));

DateTime? date(Json j, List<String> keys) {
  final v = pick(j, keys);
  return v is String ? DateTime.tryParse(v)?.toLocal() : null;
}
