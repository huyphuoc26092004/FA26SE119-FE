export function assessmentJobTitle(title: string): string {
  return /^full[\s-]*stack\s+python$/i.test(title.trim()) ? 'Python' : title;
}
