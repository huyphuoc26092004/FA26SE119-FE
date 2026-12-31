export type ListFieldKind = 'text' | 'number' | 'date' | 'choice';
export type CustomListField = { id: string; label: string; kind: ListFieldKind; options: string[] };
export type ListColumn = number | CustomListField;

const kindCodes = { text: 'T', number: 'N', date: 'D', choice: 'C' } as const;
export const columnKey = (column: ListColumn) => typeof column === 'number' ? String(column) : column.id;

const encode = (value: string) => Array.from(new TextEncoder().encode(value), (byte) => byte.toString(16).padStart(2, '0')).join('');
const decode = (value: string) => new TextDecoder('utf-8', { fatal: true })
  .decode(Uint8Array.from(value.match(/../g) ?? [], (byte) => Number.parseInt(byte, 16)));

export function encodeListColumns(columns: ListColumn[]) {
  return columns.map((column) => typeof column === 'number' ? String(column + 1)
    : `X${column.id}${kindCodes[column.kind]}${[column.label, ...column.options].map(encode).join('Y')}`).join('Z');
}

export function decodeListColumns(spec: string, count: number): ListColumn[] | undefined {
  if (spec.length > 5000) return;
  const columns: ListColumn[] = [];
  try {
    for (const item of spec.split('Z')) {
      if (/^[1-8]$/.test(item) && Number(item) <= count) {
        columns.push(Number(item) - 1);
        continue;
      }
      const match = /^X([a-f0-9]{8})([TNDC])([a-f0-9]+(?:Y[a-f0-9]+)*)$/.exec(item);
      if (!match || match[3].split('Y').some((part) => part.length % 2)) return;
      const [label, ...options] = match[3].split('Y').map(decode);
      const kind = (Object.keys(kindCodes) as ListFieldKind[]).find((key) => kindCodes[key] === match[2])!;
      if (!label.trim() || label.length > 50 || options.some((value) => !value.trim() || value.length > 40)
        || (kind === 'choice' ? options.length < 2 || options.length > 6 || new Set(options).size !== options.length : options.length > 0)) return;
      columns.push({ id: match[1], label, kind, options });
    }
  } catch {
    return;
  }
  if (columns.length <= count + 3 && columns.filter((column) => typeof column !== 'number').length <= 3
    && new Set(columns.map(columnKey)).size === columns.length) return columns;
}
