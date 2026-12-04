import 'package:html/dom.dart' as dom;
import 'package:html/parser.dart' show parse;

/// Splits a job post (original HTML, or text flattened to one line) into
/// titled sections. Port of the web's `jobContent.ts`, so both show the same.
class JobSection {
  JobSection(this.title, this.blocks);
  final String? title;
  final List<JobBlock> blocks;
}

enum BlockKind { heading, paragraph, bullet }

class JobBlock {
  const JobBlock(this.kind, this.text);
  final BlockKind kind;
  final String text;
}

String _clean(String v) => v.replaceAll(RegExp(r'[\s ]+'), ' ').trim();
final _bullet = RegExp(r'^[•\-–*+●▪■◦·]\s*');

const _knownHeadings = [
  'Top 3 Reasons To Join Us', 'Job Description', 'Your Role & Responsibilities', 'Your Role and Responsibilities',
  'Responsibilities', 'Your Skills and Experience', 'Skills and Experience', "Why You'll Love Working Here",
  'Why You’ll Love Working Here', 'What We Offer', 'Mô tả công việc', 'Yêu cầu ứng viên', 'Yêu cầu công việc',
  'Quyền lợi được hưởng', 'Quyền lợi ứng viên', 'Quyền lợi',
];

class _Builder {
  final sections = <JobSection>[];
  String? _title;
  var _blocks = <JobBlock>[];
  final _seen = <String>{};

  void heading(String value) {
    final text = _clean(value).replaceFirst(RegExp(r':$'), '');
    if (text.isEmpty) return;
    flush();
    _title = text;
  }

  /// Bold text inside a titled section is a smaller heading, not a new section.
  void subheading(String value) {
    final text = _clean(value).replaceFirst(RegExp(r':$'), '');
    if (text.isEmpty) return;
    _title == null ? heading(text) : _blocks.add(JobBlock(BlockKind.heading, text));
  }

  void paragraph(String text) {
    for (final line in text.split(RegExp(r'\n+')).map(_clean).where((l) => l.isNotEmpty)) {
      _bullet.hasMatch(line) ? bullet(line.replaceFirst(_bullet, '')) : _blocks.add(JobBlock(BlockKind.paragraph, line));
    }
  }

  void bullet(String text) {
    final item = _clean(text);
    if (item.isNotEmpty) _blocks.add(JobBlock(BlockKind.bullet, item));
  }

  void flush() {
    // The crawler appends some sections twice; keep the first copy of each long line.
    final blocks = _blocks.where((b) => b.kind == BlockKind.heading || b.text.length < 20 || _seen.add(b.text)).toList();
    while (blocks.isNotEmpty && blocks.last.kind == BlockKind.heading) {
      blocks.removeLast();
    }
    if (blocks.isNotEmpty) sections.add(JobSection(_title, blocks));
    _title = null;
    _blocks = [];
  }
}

const _blockTags = {'p', 'div', 'section', 'article', 'ul', 'ol', 'li', 'table', 'blockquote'};
final _headingTag = RegExp(r'^h[1-6]$');

bool _isBoldHeading(dom.Element el) {
  final text = _clean(el.text);
  return text.isNotEmpty && text.length <= 80 && el.querySelectorAll('strong,b').map((b) => _clean(b.text)).join(' ') == text;
}

String _textWithBreaks(dom.Node node) => node is dom.Element && node.localName == 'br'
    ? '\n'
    : node.nodes.isEmpty ? node.text ?? '' : node.nodes.map(_textWithBreaks).join();

void _walk(dom.Element node, _Builder out) {
  var inline = '';
  void flushInline() {
    if (_clean(inline).isNotEmpty) out.paragraph(inline);
    inline = '';
  }

  for (final child in node.nodes) {
    if (child is dom.Text) {
      // Line breaks in the HTML source are only spaces; <br> makes real ones.
      inline += child.text.replaceAll(RegExp(r'\s+'), ' ');
      continue;
    }
    if (child is! dom.Element) continue;
    final tag = child.localName ?? '';
    if (_headingTag.hasMatch(tag)) {
      flushInline();
      out.heading(child.text);
    } else if (tag == 'ul' || tag == 'ol') {
      flushInline();
      for (final li in child.children.where((c) => c.localName == 'li')) {
        li.querySelector('ul,ol') != null ? _walk(li, out) : out.bullet(li.text);
      }
    } else if (tag == 'br') {
      inline += '\n';
    } else if (tag == 'p' || tag == 'li') {
      flushInline();
      if (_isBoldHeading(child)) {
        out.subheading(child.text);
      } else {
        tag == 'li' ? out.bullet(child.text) : out.paragraph(_textWithBreaks(child));
      }
    } else if (_blockTags.contains(tag) || child.querySelector('${_blockTags.join(',')},h1,h2,h3,h4,h5,h6') != null) {
      flushInline();
      tag == 'div' && _isBoldHeading(child) && child.querySelector('p,ul,ol,div') == null ? out.subheading(child.text) : _walk(child, out);
    } else if (tag != 'script' && tag != 'style') {
      inline += _textWithBreaks(child);
    }
  }
  flushInline();
}

List<JobSection> parseJobHtml(String html) {
  final out = _Builder();
  final body = parse(html).body;
  if (body != null) _walk(body, out);
  out.flush();
  return out.sections;
}

List<JobSection> parseJobText(String text) {
  final pattern = RegExp('(${_knownHeadings.map(RegExp.escape).join('|')})\\s*:?');
  final out = _Builder();
  void body(String chunk) {
    final broken = chunk
        .replaceAllMapped(RegExp(r'\s*([•●▪■◦])\s*'), (m) => '\n${m[1]} ')
        .replaceAllMapped(RegExp(r'\s+(-|–|\+)\s+(?=\p{Lu})', unicode: true), (m) => '\n${m[1]} ');
    if (_clean(broken).isEmpty) return;
    if (broken.trim().contains('\n')) return out.paragraph(broken);
    final sentences = _clean(broken).split(RegExp(r'(?<=[.!?;])\s+(?=\p{Lu})', unicode: true));
    sentences.length > 2 ? sentences.forEach(out.bullet) : out.paragraph(broken);
  }

  var last = 0;
  for (final m in pattern.allMatches(text)) {
    body(text.substring(last, m.start));
    out.heading(m[1]!);
    last = m.end;
  }
  body(text.substring(last));
  out.flush();
  return out.sections;
}

List<JobSection> parseJobContent(String? html, String text) {
  final fromHtml = html == null ? const <JobSection>[] : parseJobHtml(html);
  return fromHtml.isNotEmpty ? fromHtml : parseJobText(text);
}
