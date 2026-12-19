import 'dart:math' as math;

/// Client-side search, same rules as the web (src/utils/textSearch.ts):
/// Vietnamese diacritics folded, tokens ranked with BM25 over weighted fields.

const _from = 'àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ';
const _to = 'aaaaaaaaaaaaaaaaaeeeeeeeeeeeiiiiiooooooooooooooooouuuuuuuuuuuyyyyyd';
final _map = {for (var i = 0; i < _from.length; i++) _from[i]: _to[i]};

/// Lower case, no diacritics (đ → d), single spaces.
String foldText(String? value) {
  final lower = (value ?? '').toLowerCase();
  final b = StringBuffer();
  for (final ch in lower.split('')) {
    b.write(_map[ch] ?? ch);
  }
  return b.toString().replaceAll(RegExp(r'\s+'), ' ').trim();
}

/// Tokens; keeps characters common in tech names (c++, c#, node.js).
List<String> tokenize(String? value) => foldText(value)
    .split(RegExp(r'[^a-z0-9+#.]+'))
    .map((t) => t.replaceAll(RegExp(r'^\.+|\.+$'), ''))
    .where((t) => t.isNotEmpty)
    .toList();

class SearchField<T> {
  const SearchField(this.get, {this.weight = 1});
  final String Function(T item) get;
  final double weight;
}

/// BM25F (k1 1.2, b 0.75). Keeps only items containing every query term;
/// the last term matches as a prefix so half-typed words still find results.
/// Returns the items best first; an empty query returns them unchanged.
List<T> rankBm25<T>(List<T> items, String query, List<SearchField<T>> fields) {
  final terms = tokenize(query).toSet().toList();
  if (terms.isEmpty) return items;
  const k1 = 1.2, b = 0.75;
  final docs = [
    for (final item in items)
      () {
        final tf = <String, double>{};
        var length = 0.0;
        for (final f in fields) {
          for (final t in tokenize(f.get(item))) {
            tf[t] = (tf[t] ?? 0) + f.weight;
            length += f.weight;
          }
        }
        return (item: item, tf: tf, length: length);
      }(),
  ];
  final avg = docs.isEmpty ? 1.0 : (docs.fold<double>(0, (s, d) => s + d.length) / docs.length).clamp(1e-9, double.infinity);
  final last = terms.last;
  double freq(({T item, Map<String, double> tf, double length}) d, String term) {
    if (term != last || term.length < 2) return d.tf[term] ?? 0;
    return d.tf.entries.where((e) => e.key.startsWith(term)).fold(0, (s, e) => s + e.value);
  }

  final df = {for (final t in terms) t: docs.where((d) => freq(d, t) > 0).length};
  final n = docs.length;
  final scored = <(T, double)>[];
  for (final d in docs) {
    var score = 0.0;
    var ok = true;
    for (final t in terms) {
      final f = freq(d, t);
      if (f == 0) {
        ok = false;
        break;
      }
      final idf = math.log(1 + (n - df[t]! + 0.5) / (df[t]! + 0.5));
      score += idf * (f * (k1 + 1)) / (f + k1 * (1 - b + b * d.length / avg));
    }
    if (ok) scored.add((d.item, score));
  }
  scored.sort((a, b) => b.$2.compareTo(a.$2));
  return [for (final s in scored) s.$1];
}
