export function WorkflowGuide({ title, steps }: { title: string; steps: readonly string[] }) {
  return (
    <section className="mt-10 border-t border-slate-400 pt-6">
      <p className="text-[15px] leading-7 text-ink">{title}</p>
      <ol className="mt-4 grid sm:grid-cols-2 lg:grid-cols-4">
        {steps.map((step, index) => (
          <li key={step} className={`border-b border-border py-4 pr-4 ${index > 0 ? 'lg:border-l lg:pl-5' : ''} ${index % 2 === 1 ? 'sm:border-l sm:pl-5' : ''}`}>
            <span className="text-xs tabular-nums text-slate-500">{String(index + 1).padStart(2, '0')}</span>
            <span className="mt-1 block text-[15px] text-slate-700">{step}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}
