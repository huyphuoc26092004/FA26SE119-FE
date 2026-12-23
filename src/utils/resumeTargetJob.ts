/**
 * Remembers which job a CV was generated for, so the CV–job fit page can open on that job.
 * BE keeps this link only on the generation session (not on the resume), so it is stored in the browser.
 */
const KEY = 'resume-target-jobs';

function read(): Record<string, string> {
  try {
    const value = JSON.parse(localStorage.getItem(KEY) || '{}');
    return value && typeof value === 'object' ? value as Record<string, string> : {};
  } catch {
    return {};
  }
}

export function rememberResumeTargetJob(resumeId: string, jobId: string) {
  const all = read();
  if (all[resumeId] === jobId) return;
  all[resumeId] = jobId;
  try { localStorage.setItem(KEY, JSON.stringify(all)); } catch { /* storage unavailable */ }
}

export function resumeTargetJob(resumeId?: string | null): string | undefined {
  return resumeId ? read()[resumeId] : undefined;
}
