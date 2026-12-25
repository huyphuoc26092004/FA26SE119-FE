import { Plus, Sparkles } from 'lucide-react';
import type { SkillItem } from '../../../types/domain';
import { SKILL_LEVELS, SkillRubricButton, itemFromLevel, levelFromItem, type SkillLevelNumber } from '../../../components/common/SkillRubric';
import { sameSkill } from '../../../utils/skillTools';

/**
 * Gợi ý kỹ năng tìm thấy trong mô tả kinh nghiệm/dự án: bấm để thêm vào CV.
 */
export function SkillSuggestions({ suggestions, onAdd, title = 'Gợi ý từ kinh nghiệm và dự án của bạn' }: {
  suggestions: string[];
  onAdd: (skills: string[]) => void;
  title?: string;
}) {
  if (!suggestions.length) return null;
  return (
    <div className="mt-5 rounded-xl border border-brand/25 bg-brand/[0.04] px-4 py-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="inline-flex items-center gap-1.5 text-[13px] text-brand">
          <Sparkles size={14} aria-hidden="true" /> {title}
        </p>
        {suggestions.length > 1 && (
          <button type="button" onClick={() => onAdd(suggestions)} className="text-[13px] text-ink underline underline-offset-4 hover:text-brand">
            Thêm tất cả ({suggestions.length})
          </button>
        )}
      </div>
      <ul className="mt-2.5 flex flex-wrap gap-2">
        {suggestions.map((skill) => (
          <li key={skill}>
            <button
              type="button"
              onClick={() => onAdd([skill])}
              className="inline-flex items-center gap-1 rounded-full border border-dashed border-brand/50 bg-canvas px-3 py-1 text-sm text-ink transition-colors hover:border-brand hover:text-brand"
            >
              <Plus size={13} aria-hidden="true" />
              {skill}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * Chọn mức L1–L4 cho từng kỹ năng đã thêm. Mức được lưu vào CV (detailedSkills)
 * để so khớp và tạo bài đánh giá, nhưng không in lên CV.
 */
export function SkillLevelEditor({ skills, detailed, onChange }: {
  skills: string[];
  detailed: SkillItem[] | undefined;
  onChange: (next: SkillItem[]) => void;
}) {
  if (!skills.length) return null;
  const levelOf = (skill: string) => levelFromItem(detailed?.find((d) => sameSkill(d.name, skill))?.level);
  const setLevel = (skill: string, level: SkillLevelNumber) => {
    const others = (detailed ?? []).filter((d) => !sameSkill(d.name, skill) && skills.some((s) => sameSkill(s, d.name)));
    const prev = detailed?.find((d) => sameSkill(d.name, skill));
    const nextLevel = itemFromLevel(level);
    onChange(nextLevel || prev?.category ? [...others, { ...prev, name: skill, level: nextLevel }] : others);
  };
  const rated = skills.filter((s) => levelOf(s) > 0).length;
  return (
    <section className="mt-8">
      <div className="flex flex-wrap items-center gap-2">
        <p className="text-[13px] text-slate-500">Mức độ từng kỹ năng</p>
        <SkillRubricButton />
        <span className="ml-auto text-[13px] tabular-nums text-slate-500">{rated}/{skills.length} đã chọn mức</span>
      </div>
      <p className="mt-1 text-[13px] leading-6 text-slate-500">
        Không bắt buộc. Mức độ chỉ dùng để so khớp với JD và tạo bài đánh giá kỹ năng, không hiện trên CV.
      </p>
      <ul className="mt-3 divide-y divide-border border-y border-border">
        {skills.map((skill) => {
          const current = levelOf(skill);
          return (
            <li key={skill} className="flex flex-col gap-2 py-2.5 sm:flex-row sm:items-center sm:justify-between">
              <span className="text-sm text-ink">{skill}</span>
              <div role="radiogroup" aria-label={`Mức ${skill}`} className="flex flex-wrap gap-1">
                {SKILL_LEVELS.filter((l) => l.level > 0).map((l) => {
                  const on = current === l.level;
                  return (
                    <button
                      key={l.code}
                      type="button"
                      role="radio"
                      aria-checked={on}
                      title={`${l.code} · ${l.label}: ${l.desc}`}
                      onClick={() => setLevel(skill, on ? 0 : (l.level as SkillLevelNumber))}
                      className={`rounded-full border px-2.5 py-0.5 text-xs tabular-nums transition-colors ${
                        on ? 'border-brand bg-brand text-white' : 'border-ink/15 text-slate-600 hover:border-ink hover:text-ink'
                      }`}
                    >
                      {l.code} <span className="hidden sm:inline">{l.label}</span>
                    </button>
                  );
                })}
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
