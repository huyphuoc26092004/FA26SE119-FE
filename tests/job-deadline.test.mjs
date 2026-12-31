import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { createServer } from 'vite';

let server;
let notifications;
let deadlines;
const now = Date.parse('2026-12-31T04:00:00Z');
const day = 24 * 60 * 60 * 1000;
const job = (deadline) => ({ validThrough: new Date(deadline).toISOString() });

before(async () => {
  server = await createServer({ configFile: false, server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom' });
  notifications = await server.ssrLoadModule('/src/app/notifications.ts');
  deadlines = await server.ssrLoadModule('/src/utils/jobDeadline.ts');
});

after(async () => {
  await server?.close();
});

test('warns only for future deadlines at most three days away', () => {
  const { upcomingJobDeadline } = deadlines;
  assert.equal(upcomingJobDeadline(job(now + 1), now), now + 1);
  assert.equal(upcomingJobDeadline(job(now + 3 * day), now), now + 3 * day);
  assert.equal(upcomingJobDeadline(job(now + 3 * day + 1), now), null);
  assert.equal(upcomingJobDeadline(job(now), now), null);
  assert.equal(upcomingJobDeadline({ validThrough: 'invalid' }, now), null);
  assert.equal(upcomingJobDeadline(undefined, now), null);
});

test('deadline confirmation respects cancel and continue', async (t) => {
  const { confirmJobDeadline } = deadlines;
  const { settleDialog, useNotificationStore } = notifications;
  t.mock.method(Date, 'now', () => now);
  assert.equal(await confirmJobDeadline(job(now + 4 * day), true), true);
  assert.equal(useNotificationStore.getState().dialog, null);
  const decline = confirmJobDeadline(job(now + day), true);
  settleDialog(useNotificationStore.getState().dialog, null);
  assert.equal(await decline, false);
  const accept = confirmJobDeadline(job(now + day), false);
  settleDialog(useNotificationStore.getState().dialog, '');
  assert.equal(await accept, true);
});

test('another confirmation cannot send a duplicate request while one dialog is open', async () => {
  const { dialogs, settleDialog, useNotificationStore } = notifications;
  const first = dialogs.confirm('Continue?');
  assert.equal(await dialogs.confirm('Continue?'), false);
  settleDialog(useNotificationStore.getState().dialog, '');
  assert.equal(await first, true);
});

test('input is returned as submitted and abort closes a pending dialog', async () => {
  const { dialogs, settleDialog, useNotificationStore } = notifications;
  const input = dialogs.input('Describe the issue');
  settleDialog(useNotificationStore.getState().dialog, 'Payment did not arrive');
  assert.equal(await input, 'Payment did not arrive');
  const controller = new AbortController();
  const request = dialogs.confirm({ message: 'Submit?', signal: controller.signal });
  controller.abort();
  assert.equal(await request, false);
  assert.equal(useNotificationStore.getState().dialog, null);
});

test('a loading toast updates in place and repeated API errors are deduplicated', () => {
  const { toast, notifyFailure, useNotificationStore } = notifications;
  const id = toast.loading('Saving');
  assert.equal(toast.loading('Saving'), id);
  toast.update(id, 'Saved', 'success');
  const error = new Error('private stack detail');
  try {
    notifyFailure(error, 'Could not save');
    notifyFailure(error, 'Second message for the same error');
    const items = useNotificationStore.getState().toasts;
    assert.equal(items.length, 2);
    assert.equal(items[0].id, id);
    assert.equal(items[0].tone, 'success');
    assert.equal(items[1].message, 'Could not save');
  } finally {
    useNotificationStore.getState().toasts.forEach((item) => toast.dismiss(item.id));
  }
});
