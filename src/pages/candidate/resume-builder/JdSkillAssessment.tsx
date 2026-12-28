import { useState } from 'react';
import type { SkillItem } from '../../../types/domain';
import { ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { SKILL_LEVELS, SkillRubricButton, type SkillLevelNumber } from '../../../components/common/SkillRubric';
import { useTranslation } from '../../../i18n';
import { JD_RUBRIC_THRESHOLD, jdLanguageEntries, jdSkillRatings, summarizeJdSkills, type JdReview, type JdLanguage } from './jdSkills';

const LEVEL_NAMES_VI = ['Chưa biết', 'Cơ bản', 'Khá', 'Thành thạo', 'Chuyên gia'];
const LEVEL_NAMES_EN = ['None', 'Beginner', 'Intermediate', 'Advanced', 'Expert'];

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
  const [edits, setEdits] = useState<Record<string, SkillLevelNumber>>({});
  const ratings = jdSkillRatings(names, edits, profileSkills, previous);
  const [evidence, setEvidence] = useState<Record<string, string>>(() => Object.fromEntries(
    languages.map(({ id }) => [id, previous?.languages.find((entry) => entry.id === "jd-language-" + id)?.level ?? ""]),
  ));
  const { complete, missing, warning, skills, rubric } = summarizeJdSkills(names, ratings, required, rubricTargets);
  const score = rubric && new Intl.NumberFormat(vi ? "vi-VN" : "en", { maximumFractionDigits: 2 }).format(rubric.percentage);
  const levelName = (level: number) => (vi ? LEVEL_NAMES_VI : LEVEL_NAMES_EN)[level] ?? '';
  const actionClass = 'inline-flex min-h-10 items-center gap-2 rounded-full border border-ink/20 px-4 text-sm font-medium text-ink hover:border-brand hover:text-brand disabled:opacity-50';

  return (
    <section aria-labelledby="jd-skill-title" className="mt-10 border-t border-border pt-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="jd-skill-title" tabIndex={-1} className="scroll-mt-6 text-2xl text-ink outline-none">{names.length ? tr('Kỹ năng của bạn so với JD', 'Your skills for this job') : tr('Ngoại ngữ', 'Languages')}</h2>
        {names.length > 0 && <SkillRubricButton text={tr('Xem thang đánh giá', 'View skill rubric')} />}
      </div>
      {names.length > 0 && <>
        <p className="mt-2 text-sm text-slate-600">{tr(
          'Chọn mức bạn đang có cho từng kỹ năng. Các kỹ năng từ mức Cơ bản trở lên sẽ được điền vào CV.',
          'Pick your current level for each skill. Skills at Beginner or above will be added to your CV.',
        )}</p>
        <div className="mt-4 divide-y divide-border border-y border-border">
          {names.map((name) => {
            const value = Object.hasOwn(ratings, name) ? ratings[name] : undefined;
            const target = rubricTargets.get(name);
            return (
              <div key={name} role="radiogroup" aria-label={name}
                className="grid items-center gap-x-6 gap-y-2 py-2.5 lg:grid-cols-[minmax(0,1fr)_10rem_auto]">
                <span className="break-words text-sm font-medium text-ink">
                  {name}
                  <span className="ml-2 text-xs font-normal text-slate-500">
                    {required.includes(name) ? tr("Bắt buộc", "Required") : tr("Ưu tiên", "Preferred")}
                  </span>
                </span>
                <span className="text-xs text-slate-500">
                  {target ? tr("JD cần mức ", "JD needs ") + levelName(target) : ""}
                </span>
                <div className="flex flex-wrap gap-1">
                  {SKILL_LEVELS.map(({ level, code }) => {
                    const selected = value === level;
                    return (
                      <button key={level} type="button" role="radio" aria-checked={selected} title={code}
                        onClick={() => setEdits((current) => ({ ...current, [name]: level }))}
                        className={"min-h-9 min-w-[6.5rem] rounded-full px-3 text-sm transition-colors " + (selected
                          ? "bg-brand-50 font-semibold text-brand"
                          : "text-slate-600 hover:bg-ink/5 hover:text-ink")}>
                        {levelName(level)}
                      </button>
                    );
                  })}
                </div>
              </div>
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
      <button type="button" disabled={!complete || findingJobs} onClick={() => onContinue({ skills, ratings, languages: jdLanguageEntries(languages, evidence, cvLanguage) })}
        className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-full bg-ink px-5 text-sm font-medium text-white hover:bg-brand disabled:opacity-50">
        {tr('Tiếp tục chọn mẫu CV', 'Continue to CV templates')}
        <ArrowRight size={15} aria-hidden="true" />
      </button>
    </section>
  );
}
