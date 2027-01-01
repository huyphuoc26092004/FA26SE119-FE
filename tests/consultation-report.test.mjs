import { after, before, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'vite';
import react from '@vitejs/plugin-react';
import axios from 'axios';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

let server, client, service, careerService, reportFields, Editor, View, requests, reply;
const priorStorage = globalThis.sessionStorage;
before(async () => {
  globalThis.sessionStorage = { getItem: () => null, setItem() {}, removeItem() {} };
  server = await createServer({ configFile: false, plugins: [react()], server: { middlewareMode: true, hmr: false, ws: false }, optimizeDeps: { noDiscovery: true }, appType: 'custom' });
  service = await server.ssrLoadModule('/src/services/consultationReportService.ts');
  careerService = await server.ssrLoadModule('/src/services/careerReportService.ts');
  reportFields = await server.ssrLoadModule('/src/components/consultation/careerReportFields.ts');
  ({ default: View } = await server.ssrLoadModule('/src/components/consultation/CareerReportView.tsx'));
  ({ apiClient: client } = await server.ssrLoadModule('/src/services/apiClient.ts'));
  ({ default: Editor } = await server.ssrLoadModule('/src/components/consultation/ConsultationReportEditor.tsx'));
  client.defaults.adapter = async (config) => {
    requests.push(config);
    const data = await reply(config);
    return { config, data, status: 200, statusText: 'OK', headers: {} };
  };
});
beforeEach(() => { requests = []; reply = () => { throw new Error('Unexpected request; live APIs are forbidden in this test'); }; });
after(async () => { await server?.close(); globalThis.sessionStorage = priorStorage; });

const report = (status, version, advice = {}) => ({ consultationId: 'booked-thread', candidateId: 'candidate', consultantId: 'advisor', resumeId: null, jobId: null, status, version, advice });
const completeAdvice = () => service.normalizeConsultationAdvice({ cvAdvice: { summary: 'Improve quantified outcomes' }, careerAdvice: { recommendedPositioning: 'Target backend roles' }, applicationAdvice: { summary: 'Tailor the application to the JD' } });

test('candidate reading a report only requests shared advice and normalizes a hidden draft as empty', async () => {
  reply = () => report('EMPTY', 0, null);
  const result = await service.getConsultationAdviceReport('booked-thread');
  assert.equal(result.status, 'EMPTY');
  assert.equal(result.advice.cvAdvice.summary, '');
  assert.deepEqual(result.advice.interviewAdvice.technicalTips, []);
  assert.deepEqual(requests.map((item) => [item.method, item.url]), [['get', '/consultations/booked-thread/advice']]);
});

test('booked-session draft and publication use versioned report writes without messages', async () => {
  const advice = completeAdvice();
  reply = ({ data }) => { const input = JSON.parse(data); return report(input.status, input.expectedVersion + 1, input.advice); };
  const draft = await service.saveConsultationAdviceReport('booked-thread', { expectedVersion: 0, status: 'DRAFT', advice });
  const published = await service.saveConsultationAdviceReport('booked-thread', { expectedVersion: draft.version, status: 'PUBLISHED', advice });
  assert.equal(draft.version, 1);
  assert.equal(published.version, 2);
  assert.equal(published.status, 'PUBLISHED');
  assert.ok(requests.every((item) => item.method === 'put' && item.url === '/consultations/booked-thread/advice'));
  assert.deepEqual(requests.map((item) => JSON.parse(item.data).expectedVersion), [0, 1]);
});

test('stale version errors propagate without overwriting or falling back to chat', async () => {
  reply = (config) => { throw new axios.AxiosError('Conflict', 'ERR_BAD_REQUEST', config, {}, { status: 409, data: { detail: 'A newer version exists' }, config, headers: {} }); };
  await assert.rejects(service.saveConsultationAdviceReport('booked-thread', { expectedVersion: 1, status: 'PUBLISHED', advice: completeAdvice() }), /newer version/);
  assert.equal(requests.length, 1);
  assert.equal(requests[0].url, '/consultations/booked-thread/advice');
});

test('private notes retain their own expected version and never enter shared advice', async () => {
  const input = { expectedVersion: 3, notes: 'Private interview preparation', rubric: { cvQuality: 7, technicalDepth: 6, communication: 8, marketReadiness: 5 } };
  reply = ({ data }) => ({ ...JSON.parse(data), consultationId: 'booked-thread', consultantId: 'advisor', version: 4 });
  const saved = await service.saveConsultationPrivateNotes('booked-thread', input);
  assert.equal(saved.version, 4);
  assert.equal(requests[0].url, '/consultations/booked-thread/private-notes');
  assert.deepEqual(JSON.parse(requests[0].data), input);
  assert.equal(requests.length, 1);
});

test('publication requires CV, career and application guidance while optional pillars receive safe defaults', () => {
  const advice = completeAdvice();
  assert.equal(service.consultationPublishError(advice), null);
  for (const incomplete of [{ ...advice, cvAdvice: { ...advice.cvAdvice, summary: ' ' } }, { ...advice, careerAdvice: { ...advice.careerAdvice, recommendedPositioning: '' } }, { ...advice, applicationAdvice: undefined }]) assert.ok(service.consultationPublishError(incomplete));
});

test('consultant workspace exposes persistent draft/publication controls only for writable sessions', () => {
  const render = (writable) => {
    const cache = new QueryClient();
    cache.setQueryData(careerService.careerReportKey('booked-thread', 'consultant'), { status: 'DRAFT', version: 1, content: {} });
    cache.setQueryData(['consultation-private-notes', 'booked-thread'], { consultationId: 'booked-thread', consultantId: 'advisor', notes: 'Private note', rubric: {}, version: 0 });
    try { return renderToStaticMarkup(React.createElement(QueryClientProvider, { client: cache }, React.createElement(Editor, { consultationId: 'booked-thread', candidateName: 'Candidate', candidateRole: 'Backend', writable }))); }
    finally { cache.clear(); }
  };
  const active = render(true);
  assert.match(active, /Lưu bản nháp/);
  assert.match(active, /Công bố báo cáo/);
  assert.match(active, /Xem trước/);
  assert.match(active, /Thêm vị trí/);
  assert.match(active, /Thêm kỹ năng/);
  assert.match(active, /Thêm giai đoạn/);
  assert.match(active, /Private note/);
  const inactive = render(false);
  assert.doesNotMatch(inactive, /Lưu bản nháp|Công bố báo cáo/);
  assert.match(inactive, /disabled=""/);
  assert.equal(requests.length, 0);
});

test('career report uses versioned draft, publication and withdrawal operations', async () => {
  const content = { overview: { summary: 'Overview' }, conclusion: { direction: 'Backend' } };
  reply = ({ data }) => {
    const input = JSON.parse(data);
    return { status: input.status, version: input.expectedVersion + 1 };
  };
  let version = 0;
  for (const status of ['DRAFT', 'PUBLISHED', 'DRAFT', 'PUBLISHED', 'UNPUBLISHED']) {
    const saved = await careerService.saveCareerReport('booked-thread', version, status, status === 'UNPUBLISHED' ? undefined : content);
    version = saved.version;
  }
  assert.equal(version, 5);
  assert.ok(requests.every(({ method, url }) => method === 'put' && url === '/consultations/booked-thread/career-report'));
  assert.deepEqual(JSON.parse(requests[4].data), { expectedVersion: 4, status: 'UNPUBLISHED' });
});

test('preview hides empty sections and renders one progress bar for one valid fit score', () => {
  const render = (content) => renderToStaticMarkup(React.createElement(View, { report: { status: 'DRAFT', content } }));
  assert.doesNotMatch(render({}), /Tổng quan năng lực|Khoảng cách kỹ năng|Mức lương kỳ vọng/);
  const preview = render({ positions: [{ title: 'Backend developer', fitPercent: 0 }, { title: 'QA analyst' }] });
  assert.match(preview, /Backend developer/);
  assert.equal((preview.match(/<progress/g) ?? []).length, 1);
  assert.doesNotMatch(preview, /Mức lương kỳ vọng|<textarea/);
});

test('publication validates sections and list entries before confirmation', () => {
  assert.ok(reportFields.publishError({}));
  const content = { overview: { summary: 'Summary' }, conclusion: { direction: 'Backend' } };
  assert.equal(reportFields.publishError(content), undefined);
  assert.ok(reportFields.publishError({ ...content, positions: [{}] }));
  assert.ok(reportFields.publishError({ ...content, skillGaps: [{ name: 'SQL' }] }));
  assert.ok(reportFields.publishError({ ...content, roadmap: [{}] }));
  assert.equal(reportFields.publishError({ ...content, skillGaps: [{ name: 'SQL', assessment: 'INSUFFICIENT_DATA' }] }), undefined);
});
