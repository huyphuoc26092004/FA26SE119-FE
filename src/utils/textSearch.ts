/**
 * Tìm kiếm văn bản phía FE: bỏ dấu tiếng Việt, tách từ và xếp hạng bằng BM25.
 * Dùng chung cho "Khám phá việc làm" và "CV của tôi" để hai ô tìm kiếm cư xử giống nhau.
 */

/** Chữ thường, bỏ dấu (đ → d), gộp khoảng trắng. */
export function foldText(value: string | null | undefined): string {
  return String(value ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Tách từ, giữ các ký tự hay gặp trong tên công nghệ (c++, c#, node.js). */
export function tokenize(value: string | null | undefined): string[] {
  return foldText(value)
    .split(/[^a-z0-9+#.]+/)
    .map((token) => token.replace(/^\.+|\.+$/g, ''))
    .filter(Boolean);
}

export interface SearchField<T> {
  /** Lấy nội dung trường từ bản ghi. */
  get: (item: T) => string | string[] | null | undefined;
  /** Trọng số: tiêu đề nặng hơn mô tả. Mặc định 1. */
  weight?: number;
}

export interface RankedItem<T> {
  item: T;
  score: number;
}

const K1 = 1.2;
const B = 0.75;

/**
 * BM25 nhiều trường (BM25F rút gọn): mỗi trường có trọng số, tần suất từ được cộng theo trọng số.
 * Chỉ giữ bản ghi chứa đủ mọi từ của truy vấn (giống cách tìm "AND" của các trang tuyển dụng),
 * từ cuối được khớp theo tiền tố để gõ dở vẫn ra kết quả.
 */
export function rankBm25<T>(items: T[], query: string, fields: SearchField<T>[]): RankedItem<T>[] {
  const terms = [...new Set(tokenize(query))];
  if (!terms.length) return items.map((item) => ({ item, score: 0 }));

  const docs = items.map((item) => {
    const tf = new Map<string, number>();
    let length = 0;
    fields.forEach((field) => {
      const raw = field.get(item);
      const text = Array.isArray(raw) ? raw.join(' ') : raw;
      const weight = field.weight ?? 1;
      tokenize(text).forEach((token) => {
        tf.set(token, (tf.get(token) ?? 0) + weight);
        length += weight;
      });
    });
    return { item, tf, length };
  });
  const avgLength = docs.reduce((sum, doc) => sum + doc.length, 0) / Math.max(docs.length, 1) || 1;
  const lastTerm = terms[terms.length - 1];

  const termFreq = (doc: (typeof docs)[number], term: string) => {
    if (term !== lastTerm || term.length < 2) return doc.tf.get(term) ?? 0;
    let total = 0;
    doc.tf.forEach((count, token) => {
      if (token.startsWith(term)) total += count;
    });
    return total;
  };

  const docFreq = new Map(terms.map((term) => [term, docs.filter((doc) => termFreq(doc, term) > 0).length]));
  const n = docs.length;

  return docs
    .map((doc) => {
      let score = 0;
      for (const term of terms) {
        const freq = termFreq(doc, term);
        if (!freq) return null;
        const df = docFreq.get(term) ?? 0;
        const idf = Math.log(1 + (n - df + 0.5) / (df + 0.5));
        score += idf * ((freq * (K1 + 1)) / (freq + K1 * (1 - B + (B * doc.length) / avgLength)));
      }
      return { item: doc.item, score };
    })
    .filter((row): row is RankedItem<T> => row !== null)
    .sort((a, b) => b.score - a.score);
}
