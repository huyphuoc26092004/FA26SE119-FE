import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import ts from 'typescript';

const catalog = [
  { id: 'remote', title: 'React Developer', location: 'Remote' },
  { id: 'hanoi', title: 'React Developer', location: 'Hà Nội' },
  { id: 'danang', title: 'Java Developer', location: 'Đà Nẵng' },
  { id: 'hcm', title: 'React Developer', location: 'Hồ Chí Minh' },
].map((job) => ({ ...job, company: '', description: '', skills: [], type: '' }));

function mountFilters() {
  const slots = [];
  let index = 0;
  let requests = 0;
  let location = { status: 'idle' };
  const modules = new Map([
    ['react', {
      useMemo: (compute) => compute(),
      useState(initial) {
        const slot = index++;
        if (!(slot in slots)) slots[slot] = initial;
        return [slots[slot], (value) => { slots[slot] = value; }];
      },
    }],
    ['../../../utils/useUserLocation', { useUserLocation: () => ({
      state: location,
      request: () => { requests++; location = { status: 'asking' }; },
    }) }],
  ]);
  const load = (path) => {
    const exports = {};
    const { outputText } = ts.transpileModule(readFileSync(new URL('../src/' + path, import.meta.url), 'utf8'), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022 },
      fileName: path,
    });
    runInNewContext(outputText, { exports, require: (name) => modules.get(name) ?? {} });
    return exports;
  };
  const search = load('utils/textSearch.ts');
  modules.set('./textSearch', search);
  modules.set('../../../utils/textSearch', search);
  modules.set('../../../utils/vnLocation', load('utils/vnLocation.ts'));
  const { useJobCatalogFilters } = load('pages/candidate/jobs/JobCatalogFilters.tsx');
  return {
    render() { index = 0; return useJobCatalogFilters(catalog); },
    locate(state) { location = state; },
    get requests() { return requests; },
  };
}

const ids = (filters) => Array.from(filters.jobs, (job) => job.id);
const hoChiMinh = { status: 'ready', lat: 10.7769, lng: 106.7009 };

test('distance sort requests location and moves jobs without a known distance to the end', () => {
  const page = mountFilters();
  page.render().chooseSort('distance');
  assert.equal(page.requests, 1);
  assert.equal(page.render().jobs.length, 4);
  page.locate(hoChiMinh);
  assert.deepEqual(ids(page.render()), ['hcm', 'danang', 'hanoi', 'remote']);
});

test('nearby filtering combines keyword and radius, and keeps results available after denial', () => {
  const page = mountFilters();
  page.render().onSearchChange('React');
  page.render().toggleNearby();
  page.locate({ status: 'denied', message: 'Location denied' });
  assert.deepEqual(ids(page.render()).sort(), ['hanoi', 'hcm', 'remote']);
  page.locate(hoChiMinh);
  assert.deepEqual(ids(page.render()), ['hcm']);
  page.render().chooseSort('salary');
  assert.deepEqual(ids(page.render()), ['hcm']);
  page.render().resetFilters();
  assert.equal(page.render().jobs.length, 4);
});
