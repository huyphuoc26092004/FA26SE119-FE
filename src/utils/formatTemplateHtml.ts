export async function formatTemplateHtml(source: string): Promise<string> {
  if (!source.trim()) return source;

  const [{ format }, html, postcss] = await Promise.all([
    import('prettier/standalone'),
    import('prettier/plugins/html'),
    import('prettier/plugins/postcss'),
  ]);

  const formatted = await format(source, {
    parser: 'html',
    plugins: [html, postcss],
    htmlWhitespaceSensitivity: 'css',
    printWidth: 100,
    tabWidth: 2,
  });

  if (formatted.length > 200_000) {
    throw new Error('HTML sau khi định dạng vượt quá 200.000 ký tự.');
  }
  return formatted;
}
