import ReactMarkdown, { type Components } from 'react-markdown';
import remarkGfm from 'remark-gfm';

/**
 * Renders an AI prompt (stored as Markdown) in the admin pages.
 * Styled by hand because the project has no typography plugin.
 */
const components: Components = {
  h1: ({ children }) => <h3 className="mt-5 mb-2 text-base font-semibold text-slate-900 first:mt-0">{children}</h3>,
  h2: ({ children }) => <h4 className="mt-5 mb-2 text-[15px] font-semibold text-slate-900 first:mt-0">{children}</h4>,
  h3: ({ children }) => <h5 className="mt-4 mb-1.5 text-sm font-semibold text-slate-900 first:mt-0">{children}</h5>,
  h4: ({ children }) => <h6 className="mt-4 mb-1.5 text-sm font-semibold text-slate-800 first:mt-0">{children}</h6>,
  p: ({ children }) => <p className="my-2 leading-7 first:mt-0 last:mb-0">{children}</p>,
  ul: ({ children }) => <ul className="my-2 list-disc space-y-1 pl-5 leading-7">{children}</ul>,
  ol: ({ children }) => <ol className="my-2 list-decimal space-y-1 pl-5 leading-7">{children}</ol>,
  li: ({ children }) => <li className="pl-1">{children}</li>,
  strong: ({ children }) => <strong className="font-semibold text-slate-900">{children}</strong>,
  a: ({ children, href }) => (
    <a href={href} target="_blank" rel="noreferrer" className="text-brand underline underline-offset-2">
      {children}
    </a>
  ),
  blockquote: ({ children }) => (
    <blockquote className="my-3 border-l-2 border-border pl-3 text-slate-600">{children}</blockquote>
  ),
  hr: () => <hr className="my-4 border-border" />,
  code: ({ children, className }) =>
    className ? (
      <code className={className}>{children}</code>
    ) : (
      <code className="rounded bg-slate-100 px-1 py-0.5 font-mono text-[0.85em] text-slate-800">{children}</code>
    ),
  pre: ({ children }) => (
    <pre className="my-3 overflow-x-auto whitespace-pre-wrap break-words rounded-control border border-border bg-slate-50 p-3 font-mono text-xs leading-6">
      {children}
    </pre>
  ),
  table: ({ children }) => (
    <div className="my-3 overflow-x-auto">
      <table className="w-full border-collapse text-left text-xs">{children}</table>
    </div>
  ),
  th: ({ children }) => <th className="border-b border-border px-2 py-1.5 font-semibold text-slate-800">{children}</th>,
  td: ({ children }) => <td className="border-b border-border px-2 py-1.5 align-top">{children}</td>,
};

export function PromptMarkdown({ source, className = '' }: { source: string; className?: string }) {
  if (!source.trim()) {
    return <p className={`text-slate-500 italic ${className}`}>Chưa có nội dung.</p>;
  }
  return (
    <div className={`break-words text-sm text-slate-700 ${className}`}>
      <ReactMarkdown remarkPlugins={[remarkGfm]} components={components}>
        {source}
      </ReactMarkdown>
    </div>
  );
}
