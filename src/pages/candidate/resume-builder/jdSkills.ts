import { itemFromLevel, levelFromItem, type SkillLevelNumber } from '../../../components/common/SkillRubric';
import type { Job, LanguageItem, SkillItem } from '../../../types/domain';
import { canonicalSkill, dedupeSkills, extractSkills, sameSkill } from '../../../utils/skillTools';
import { foldText } from '../../../utils/textSearch';

const LANGUAGES = [
  { id: 'en', vi: 'Tiếng Anh', en: 'English', aliases: /\b(?:tieng anh|english|ielts|toeic|toefl|pte academic)\b/ },
  { id: 'ja', vi: 'Tiếng Nhật', en: 'Japanese', aliases: /\b(?:tieng nhat|japanese|jlpt)\b/ },
  { id: 'ko', vi: 'Tiếng Hàn', en: 'Korean', aliases: /\b(?:tieng han|korean|topik)\b/ },
  { id: 'zh', vi: 'Tiếng Trung', en: 'Chinese', aliases: /\b(?:tieng trung|tieng hoa|chinese|mandarin|cantonese|hsk)\b/ },
  { id: 'fr', vi: 'Tiếng Pháp', en: 'French', aliases: /\b(?:tieng phap|french|delf|dalf|tcf)\b/ },
  { id: 'de', vi: 'Tiếng Đức', en: 'German', aliases: /\b(?:tieng duc|german|goethe|testdaf)\b/ },
  { id: 'es', vi: 'Tiếng Tây Ban Nha', en: 'Spanish', aliases: /\b(?:tieng tay ban nha|spanish|dele|siele)\b/ },
  { id: 'vi', vi: 'Tiếng Việt', en: 'Vietnamese', aliases: /\b(?:tieng viet|vietnamese)\b/ },
  { id: 'ru', vi: 'Tiếng Nga', en: 'Russian', aliases: /\b(?:tieng nga|russian|torfl)\b/ },
  { id: 'th', vi: 'Tiếng Thái', en: 'Thai', aliases: /\b(?:tieng thai|thai)\b/ },
] as const;

export type JdLanguage = Pick<(typeof LANGUAGES)[number], 'id' | 'vi' | 'en'>;

interface JdSkillSources {
  catalog?: string[];
  storedRequired?: string[];
  analyzedRequired: string[];
  analyzedPreferred: string[];
}

export function jdAssessmentFields({ catalog, storedRequired, analyzedRequired, analyzedPreferred }: JdSkillSources) {
  const languageText = [...(catalog ?? []), ...analyzedRequired, ...analyzedPreferred].map(foldText);
  const languages: JdLanguage[] = LANGUAGES.filter(({ aliases }) => languageText.some((name) => aliases.test(name)));
  const skillNames = (names: string[]) => dedupeSkills(names.map(canonicalSkill)).filter((name) =>
    !LANGUAGES.some(({ aliases }) => aliases.test(foldText(name))),
  );

  // System JDs use the skills attached to the posting. Analysis text can describe other requirements.
  const available = skillNames(catalog ?? extractSkills([...analyzedRequired, ...analyzedPreferred].join('\n')));
  const requiredSource = storedRequired ?? (catalog == null ? extractSkills(analyzedRequired.join('\n')) : analyzedRequired);
  const required = available.filter((name) =>
    requiredSource.some((skill) => sameSkill(skill, name)) ||
    (catalog != null && !storedRequired && !requiredSource.length && !analyzedPreferred.some((skill) => sameSkill(skill, name))),
  );
  const optional = available.filter((name) => !required.includes(name));
  return { required, optional, languages };
}

export const JD_RUBRIC_THRESHOLD = 70;

export function jdRubricTargets(names: string[], analysis: Job["skillProficiencyAnalysis"]) {
  const targets = new Map<string, SkillLevelNumber>();
  for (const result of analysis?.results ?? []) {
    const level = result.required_level;
    if (result.status !== "ASSESSED" || level == null || !Number.isInteger(level) || level < 0 || level > 4) continue;
    const name = names.find((skill) => sameSkill(skill, result.skill_name));
    if (name && level > (targets.get(name) ?? -1)) targets.set(name, level as SkillLevelNumber);
  }
  return targets;
}

export function summarizeJdSkills(
  names: string[],
  ratings: Record<string, SkillLevelNumber>,
  required = names,
  targets: ReadonlyMap<string, SkillLevelNumber> = new Map(),
) {
  const answered = names.filter((name) => Object.hasOwn(ratings, name));
  const missing = required.filter((name) => Object.hasOwn(ratings, name) && ratings[name] === 0).length;
  const skills = answered.flatMap((name): SkillItem[] => {
    const level = itemFromLevel(ratings[name]);
    return level ? [{ name, level }] : [];
  });
  const comparable = required.filter((name) => (targets.get(name) ?? 0) > 0);
  const complete = answered.length === names.length;
  const met = comparable.filter((name) => ratings[name] >= targets.get(name)!).length;
  const rubric = complete && comparable.length > 0 ? {
    met,
    total: comparable.length,
    percentage: met / comparable.length * 100,
  } : null;
  const warning = complete && (rubric ? met * 100 < rubric.total * JD_RUBRIC_THRESHOLD : missing * 2 > required.length);
  return { complete, missing, warning, skills, rubric };
}

export interface JdReview {
  skills: SkillItem[];
  languages: LanguageItem[];
  ratings?: Record<string, SkillLevelNumber>;
}

export function jdSkillRatings(
  names: string[],
  edits: Record<string, SkillLevelNumber>,
  profileSkills: SkillItem[] = [],
  previous?: JdReview,
) {
  const entries = names.flatMap((name): [string, SkillLevelNumber][] => {
    if (Object.hasOwn(edits, name)) return [[name, edits[name]]];
    if (previous?.ratings) {
      const saved = Object.entries(previous.ratings).find(([skill]) => sameSkill(skill, name));
      if (saved) return [[name, saved[1]]];
    } else if (previous) {
      // Older reviews stored only the skills above L0.
      return [[name, levelFromItem(previous.skills.find((skill) => sameSkill(skill.name, name))?.level)]];
    }
    const skill = profileSkills.find((item) => sameSkill(item.name, name) && levelFromItem(item.level) > 0);
    if (!skill) return [];
    return [[name, levelFromItem(skill.level)]];
  });
  return Object.fromEntries(entries);
}

export function jdLanguageEntries(languages: JdLanguage[], evidence: Record<string, string>, language: 'vi' | 'en'): LanguageItem[] {
  return languages.flatMap((entry) => {
    const level = evidence[entry.id]?.trim();
    return level ? [{ id: 'jd-language-' + entry.id, name: entry[language], level }] : [];
  });
}

const storageKey = (sessionId: string) => 'ccv-jd-skills:' + sessionId;

export function readJdReview(sessionId: string): { review: JdReview; needsConfirmation: boolean } | undefined {
  try {
    const value = sessionStorage.getItem(storageKey(sessionId));
    const parsed = value ? JSON.parse(value) : undefined;
    if (Array.isArray(parsed)) return { review: { skills: parsed, languages: [] }, needsConfirmation: true };
    if (Array.isArray(parsed?.skills) && Array.isArray(parsed?.languages)) {
      return { review: parsed, needsConfirmation: false };
    }
  } catch {
    // Router state can still carry the review to the builder.
  }
  return undefined;
}

export function saveJdReview(sessionId: string, review: JdReview) {
  try {
    sessionStorage.setItem(storageKey(sessionId), JSON.stringify(review));
  } catch {
    // Router state can still carry the review to the builder.
  }
}
