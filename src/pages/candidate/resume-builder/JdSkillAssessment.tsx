import { useEffect, useState } from 'react';
import type { SkillItem } from '../../../types/domain';
import { ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { SKILL_LEVELS, SkillRubricButton, levelFromItem, levelInfo, type SkillLevelNumber } from '../../../components/common/SkillRubric';
import { useTranslation } from '../../../i18n';
import { sameSkill } from '../../../utils/skillTools';
import { JD_RUBRIC_THRESHOLD, jdLanguageEntries, summarizeJdSkills, type JdReview, type JdLanguage } from './jdSkills';

interface Props {
  required: string[];
  optional: string[];
  rubricTargets: ReadonlyMap<string, SkillLevelNumber>;
  languages: JdLanguage[];
  cvLanguage: "vi" | "en";
  jobId?: string;
  targetTitle: string;
  previous?: JdReview;
  /** Skills with levels from the career profile: used to pre-fill the JD skills the candidate has not rated yet. */
  profileSkills?: SkillItem[];
  findingJobs: boolean;
  findJobsError?: string;
  onFindJobs: () => void;
  onContinue: (review: JdReview) => void;
}

export function JdSkillAssessment({ required, optional, rubricTargets, languages, cvLanguage, jobId, targetTitle, previous, profileSkills, findingJobs, findJobsError, onFindJobs, onContinue }: Props) {
  const { isVietnamese: vi } = useTranslation();
  const tr = (vn: string, en: string) => vi ? vn : en;
  const names = [...required, ...optional];
  const [ratings, setRatings] = useState<Record<string, SkillLevelNumber>>(() => previous
    ? Object.fromEntries(names.map((name) => [name, levelFromItem(previous.skills.find((skill) => sameSkill(skill.name, name))?.level)]))
    : {});
  // Fill JD skills the candidate already rated in the profile (the profile may load after this step opens).
  const [prefilled, setPrefilled] = useState<string[]>([]);
  useEffect(() => {
    if (previous || !profileSkills?.length) return;
    const found = names.flatMap((name) => {
      const level = levelFromItem(profileSkills.find((skill) => sameSkill(skill.name, name))?.level);
      return level > 0 ? [[name, level] as const] : [];
    });
    if (!found.length) return;
    setRatings((current) => {
      const next = { ...current };
      for (const [name, level] of found) if (next[name] == null) next[name] = level;
      return next;
    });
    setPrefilled(found.map(([name]) => name));
  }, [profileSkills, previous]);
  const [evidence, setEvidence] = useState<Record<string, string>>(() => Object.fromEntries(
    languages.map(({ id }) => [id, previous?.languages.find((entry) => entry.id === "jd-language-" + id)?.level ?? ""]),
  ));
  const { complete, missing, warning, skills, rubric } = summarizeJdSkills(names, ratings, required, rubricTargets);
  const score = rubric && new Intl.NumberFormat(vi ? "vi-VN" : "en", { maximumFractionDigits: 2 }).format(rubric.percentage);
  const actionClass = 'inline-flex min-h-10 items-center gap-2 rounded-full border border-ink/20 px-4 text-sm font-medium text-ink hover:border-brand hover:text-brand disabled:opacity-50';

  return (
    <section aria-labelledby="jd-skill-title" className="mt-10 border-t border-border pt-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="jd-skill-title" tabIndex={-1} className="scroll-mt-6 text-2xl text-ink outline-none">{names.length ? tr('Kỹ năng của bạn so với JD', 'Your skills for this job') : tr('Ngoại ngữ', 'Languages')}</h2>
        {names.length > 0 && <SkillRubricButton text={tr('Xem thang đánh giá', 'View skill rubric')} />}
      </div>
      {names.length > 0 && <>
        <p className="mt-2 text-sm text-slate-600">{tr(
          'Chọn trình độ hiện tại cho từng kỹ năng. Các kỹ năng bạn có sẽ được điền vào CV.',
          'Rate your current level for each skill. The skills you have will be added to your CV.',
        )}</p>
        {prefilled.length > 0 && <p role="status" className="mt-1 text-sm text-slate-600">{tr(
          `Đã điền sẵn ${prefilled.length} kỹ năng theo trình độ trong hồ sơ của bạn. Bạn vẫn có thể đổi lại.`,
          `${prefilled.length} skills were pre-filled from your profile levels. You can still change them.`,
        )}</p>}
        <div className="mt-4 divide-y divide-border border-y border-border">
          {names.map((name) => {
            const target = rubricTargets.get(name);
            const level = target == null ? undefined : levelInfo(target);
            const met = target == null || !Object.hasOwn(ratings, name) ? undefined : ratings[name] >= target;
            return (
              <label key={name} className="grid items-center gap-2 py-3 sm:grid-cols-[minmax(0,1fr)_minmax(12rem,18rem)]">
                <span className="break-words text-sm font-medium text-ink">
                  {name}
                  {optional.includes(name) && <span className="ml-2 text-xs font-normal text-slate-600">{tr("Ưu tiên", "Preferred")}</span>}
                  {level && (
                    <span className="mt-1 block text-xs font-normal text-slate-600">
                      {tr("Mức JD", "JD level")} · {level.code} {level.label}
                      {met != null && target !== 0 && (
                        <span className={met ? "ml-2 text-brand" : "ml-2 text-amber-700"}>
                          {met ? tr("Đạt", "Meets level") : tr("Dưới mức", "Below level")}
                        </span>
                      )}
                    </span>
                  )}
                </span>
                <select className="w-full rounded-md border border-border bg-surface px-3 py-2 text-sm" value={Object.hasOwn(ratings, name) ? ratings[name] : ''}
                  onChange={(event) => {
                    const value = Number(event.target.value) as SkillLevelNumber;
                    setRatings((current) => ({ ...current, [name]: value }));
                  }}>
                  <option value="" disabled>{tr('Chọn trình độ', 'Select your level')}</option>
                  {SKILL_LEVELS.map(({ code, level, label }) => (
                    <option key={code} value={level}>{code} · {label}</option>
                  ))}
                </select>
              </label>
            );
          })}
        </div>
      </>}
      {languages.length > 0 && (
        <div className={names.length ? "mt-8" : "mt-2"}>
          {names.length > 0 && <h3 className="text-lg font-medium text-ink">{tr("Ngoại ngữ", "Languages")}</h3>}
          <p className="mt-2 text-sm text-slate-600">{tr(
            "Nhập chứng chỉ hoặc điểm của bạn để đưa vào mục Ngoại ngữ trong CV. Có thể để trống.",
            "Enter a certificate or score for the Languages section of your CV. You can leave it blank.",
          )}</p>
          <div className="mt-4 divide-y divide-border border-y border-border">
            {languages.map((entry) => (
              <label key={entry.id} className="grid items-center gap-2 py-3 sm:grid-cols-[minmax(0,1fr)_minmax(12rem,18rem)]">
                <span className="text-sm font-medium text-ink">{vi ? entry.vi : entry.en}</span>
                <input type="text" maxLength={100} value={evidence[entry.id] ?? ""}
                  placeholder={entry.id === "en" ? "IELTS 7.0 / TOEIC 850" : tr("Chứng chỉ hoặc điểm", "Certificate or score")}
                  className="w-full rounded-md border border-border bg-surface px-3 py-2 text-sm"
                  onChange={(event) => setEvidence({ ...evidence, [entry.id]: event.target.value })} />
              </label>
            ))}
          </div>
        </div>
      )}
      {complete && required.length > 0 && !rubric && (
        <p className="mt-5 text-sm text-slate-600">
          {tr("JD chưa có mức rubric cho các kỹ năng bắt buộc nên chưa thể tính tỷ lệ đáp ứng theo trình độ.", "The JD has no rubric levels for its required skills, so a proficiency match cannot be calculated.")}
        </p>
      )}
      {rubric && (
        <p role="status" className="mt-5 text-sm text-ink">
          {tr(
            "Bạn đạt mức JD ở " + rubric.met + "/" + rubric.total + " kỹ năng bắt buộc có mức rubric (" + score + "%).",
            "You meet the JD level for " + rubric.met + "/" + rubric.total + " required skills with a rubric level (" + score + "%).",
          )}
        </p>
      )}
      {complete && warning && (
        <div className="mt-5 rounded-xl border border-amber-300 bg-amber-50 p-4 sm:p-5">
          <p role="status" className="text-sm font-medium text-amber-950">{rubric ? tr(
            "Mức đáp ứng rubric dưới " + JD_RUBRIC_THRESHOLD + "%. Bạn vẫn có thể tiếp tục tạo CV với các kỹ năng mình có.",
            "Your rubric score is below " + JD_RUBRIC_THRESHOLD + "%. You can still create a CV with the skills you have.",
          ) : tr(
            `Bạn chưa có ${missing}/${required.length} kỹ năng JD yêu cầu, hơn một nửa. Bạn vẫn có thể tiếp tục tạo CV với các kỹ năng mình có.`,
            `You haven't acquired ${missing} of the ${required.length} required skills, more than half. You can still create a CV with the skills you have.`,
          )}</p>
          {targetTitle && (
            <div className="mt-4">
              <p className="text-sm text-amber-950">{tr(
                `Bạn muốn tìm việc cho vị trí “${targetTitle}”? Hệ thống sẽ cập nhật Vị trí mục tiêu trong hồ sơ và gợi ý việc dựa trên hồ sơ của bạn.`,
                `Want to find jobs for “${targetTitle}”? We'll update your profile's target position and recommend jobs using your profile.`,
              )}</p>
              <button type="button" className={actionClass + ' mt-2'} disabled={findingJobs} onClick={onFindJobs}>
                {findingJobs ? tr('Đang cập nhật hồ sơ…', 'Updating profile…') : tr('Tìm việc theo vị trí này', 'Find jobs for this position')}
                <ArrowRight size={14} aria-hidden="true" />
              </button>
              {findJobsError && <p role="alert" className="mt-2 text-sm text-danger">{findJobsError}</p>}
            </div>
          )}
          {jobId && (
            <div className="mt-4">
              <p className="text-sm text-amber-950">{tr('Bạn muốn cải thiện kỹ năng để ứng tuyển vào công việc này?', 'Want to build the skills to apply for this job?')}</p>
              <Link className={actionClass + ' mt-2'} to={`/candidate/learning-path?${new URLSearchParams({ jobId, build: '1' })}`}>
                {tr('Tạo lộ trình học theo JD', 'Build a learning path for this job')}
                <ArrowRight size={14} aria-hidden="true" />
              </Link>
            </div>
          )}
        </div>
      )}
      <button type="button" disabled={!complete || findingJobs} onClick={() => onContinue({ skills, languages: jdLanguageEntries(languages, evidence, cvLanguage) })}
        className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-full bg-ink px-5 text-sm font-medium text-white hover:bg-brand disabled:opacity-50">
        {tr('Tiếp tục chọn mẫu CV', 'Continue to CV templates')}
        <ArrowRight size={15} aria-hidden="true" />
      </button>
    </section>
  );
}
