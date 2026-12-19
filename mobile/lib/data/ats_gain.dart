import 'models.dart';

/// Estimated points the ATS score would gain if the CV showed one missing
/// skill in its experience or projects, following the backend ats-v1 rubric
/// (same as the web src/utils/atsGain.ts):
/// - HARD_SKILLS: each JD skill weighs 1 (required) or 0.5 (preferred);
///   found in experience/projects = full credit, only in the skills list = 0.75.
/// - Overall score = weighted mean of the assessed groups.
/// An estimate, not a score the backend returned.
double? skillGainPoints(AtsResult r, AtsSkill skill) {
  final hard = r.dimensions.where((d) => d.code == 'HARD_SKILLS').firstOrNull;
  final total = r.dimensions.fold<num>(0, (s, d) => s + (d.weight ?? 0));
  if (hard?.weight == null || total == 0) return null;
  double weightOf(AtsSkill s) => s.required ? 1 : 0.5;
  final possible = r.skills.fold<double>(0, (s, k) => s + weightOf(k));
  if (possible == 0) return null;
  final credit = switch (skill.status) { 'missing' => 1.0, 'partial' => 0.25, _ => 0.0 };
  if (credit == 0) return null;
  final hardGain = 100 * weightOf(skill) * credit / possible;
  return ((hard!.weight! * hardGain / total) * 10).round() / 10;
}

String formatGain(double points, {bool vi = true}) {
  final text = points == points.roundToDouble() ? points.toStringAsFixed(0) : points.toStringAsFixed(1);
  return '+${vi ? text.replaceAll('.', ',') : text}%';
}
