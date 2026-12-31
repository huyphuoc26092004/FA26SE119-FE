import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';

const source = readFileSync(new URL('../src/pages/candidate/ResumeEditPage.tsx', import.meta.url), 'utf8');
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
}).outputText;

function render({ query = '', hasWordDocument, state, isPending = false } = {}) {
  const exports = {};
  const modules = {
    'react/jsx-runtime': { jsx: (type, props) => ({ type, props }) },
    'react-router-dom': {
      Navigate: 'Navigate',
      useParams: () => ({ resumeId: 'owned-cv' }),
      useSearchParams: () => [new URLSearchParams(query)],
      useLocation: () => ({ state }),
    },
    '@tanstack/react-query': { useQuery: () => ({ data: { hasWordDocument }, isPending }) },
    '../../components/ui': { ErrorState: 'ErrorState', Loading: 'Loading' },
    '../../services/candidateService': {},
    './ResumeBuilderPage': { default: 'ResumeBuilderPage' },
  };
  runInNewContext(compiled, { exports, require: (name) => modules[name] });
  return exports.default();
}

test('editing a saved document CV opens the document editor', () => {
  const result = render({ hasWordDocument: true });
  assert.equal(result.type, 'Navigate');
  assert.equal(result.props.to, '/candidate/resumes/owned-cv?edit=word');
});

test('CVs without an editable document use the normal form', () => {
  assert.equal(render({ hasWordDocument: false }).type, 'ResumeBuilderPage');
  assert.equal(render({ isPending: true }).type, 'Loading');
});

test('explicit form, generation and pending-save flows stay in the form', () => {
  for (const query of ['mode=form', 'generation=session-1', 'returnTo=/candidate/jobs']) {
    assert.equal(render({ hasWordDocument: true, query }).type, 'ResumeBuilderPage');
  }
  assert.equal(render({ hasWordDocument: true, state: { pendingWord: {} } }).type, 'ResumeBuilderPage');
});
