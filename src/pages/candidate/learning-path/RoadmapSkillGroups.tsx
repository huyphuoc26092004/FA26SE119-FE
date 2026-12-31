export function RoadmapSkillGroups({ vi, required, improvements }: {
  vi: boolean;
  required?: string[];
  improvements?: { skill: string; score?: number }[];
}) {
  const groups = [
    {
      title: vi ? 'Kỹ năng bắt buộc theo JD' : 'Required JD skills',
      items: required?.map((skill) => ({ skill, score: undefined })),
      empty: vi ? 'JD chưa có danh sách kỹ năng được đánh dấu bắt buộc.' : 'No skills are marked as required in the JD.',
    },
    {
      title: vi ? 'Kỹ năng cần cải thiện' : 'Skills to improve',
      items: improvements,
      empty: improvements
        ? (vi ? 'Chưa ghi nhận kỹ năng cần cải thiện.' : 'No skills to improve have been identified.')
        : (vi ? 'Chưa có kết quả để xác định kỹ năng cần cải thiện.' : 'No results are available to identify skills to improve.'),
    },
  ];

  return (
    <div className="my-4 grid min-w-0 gap-4">
      {groups.map(({ title, items, empty }) => (
        <section key={title} aria-label={title} className="rounded-lg border border-border p-3">
          <h3 className="text-sm font-medium text-ink">{title}</h3>
          {items?.length ? (
            <ul className="mt-2 flex flex-wrap gap-2">
              {items.map(({ skill, score }) => (
                <li key={skill} className="rounded-md bg-surface px-2 py-1 text-[13px] text-ink">
                  {skill}{score != null && <span className="ml-1.5 tabular-nums text-slate-600">{score}%</span>}
                </li>
              ))}
            </ul>
          ) : <p className="mt-1 text-[13px] text-slate-600">{empty}</p>}
        </section>
      ))}
    </div>
  );
}
