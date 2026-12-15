import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { randomUUID } from 'node:crypto';
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { setImmediate as tick } from 'node:timers/promises';
import { join } from 'node:path';
import { Service } from '../plugins/turncompass/service.mjs';
import {
  analysisArgs,
  effortNames,
  projectMessages,
  scrub,
  prepare,
  checkResult,
} from '../plugins/turncompass/codex.mjs';
const A = { threadId: randomUUID() },
  B = { threadId: randomUUID() };
const input = {
  model: 'gpt-6.3-astra',
  level: 'high',
  goal: '只给首页配色调整的方案',
  context: '项目历史',
  scope: '只给方案',
  mode: '任务规划',
  preference: '平衡',
};
const result = {
  model: 'GPT-6.2 Sol',
  effort: 'Medium',
  reason: '单点调整。',
  title: '配色',
  diagnosis: '已支持蓝色。',
  steps: ['核对主题'],
  checks: ['验证可读性'],
  prompt: '准备方案。',
};
const catalog = async () => [
  { id: 'gpt-6.3-astra', levels: Object.keys(effortNames) },
  { id: 'gpt-6.2-sol', levels: ['low', 'medium', 'high'] },
];
function build(t, custom = {}) {
  const dataRoot = mkdtempSync(join(tmpdir(), 'turncompass-unit-'));
  const svc = new Service({
    dataRoot,
    catalog,
    source: async (id, n) => ({ id, count: 42, complete: true, text: '历史资料' }),
    enumerate: async () => ({ items: [{ id: B.threadId }] }),
    runner: async () => result,
    ...custom,
  });
  t.after(() => {
    svc.dispose();
    rmSync(dataRoot, { recursive: true, force: true });
  });
  return svc;
}
test('model and all seven levels go into the actual argv, not the generated task text', () => {
  for (const level of Object.keys(effortNames)) {
    const a = analysisArgs(input.model, level, 'out');
    assert.equal(a[a.indexOf('-m') + 1], input.model);
    assert.ok(a.includes('model_reasoning_effort="' + level + '"'));
    assert.ok(a.includes('--ephemeral') && a.includes('read-only') && a.at(-1) === '-');
    assert.ok(a.includes('plugins') && a.includes('hooks') && a.includes('shell_tool'));
  }
  assert.throws(() => analysisArgs('../bad', 'low', 'out'));
  assert.throws(() => analysisArgs(input.model, 'unknown', 'out'));
});
test('context identity must come from host; manual selection must follow an explicit list', async (t) => {
  const s = build(t);
  const a = await s.handle(A, 'current', { id: B.threadId, limit: 5 });
  assert.equal(a.id, A.threadId);
  assert.equal(a.complete, true);
  assert.equal((await s.handle(B, 'current')).id, B.threadId);
  await assert.rejects(s.handle({}, 'current', { id: A.threadId }));
  await assert.rejects(s.handle(A, 'select', { id: B.threadId }));
  await s.handle(A, 'list');
  const selected = await s.handle(A, 'select', {id:B.threadId});
  assert.equal(selected.id,B.threadId);
  assert.ok(selected.snapshot);
  assert.equal((await s.handle(A,'preview',{snapshot:selected.snapshot,index:0})).text,'历史资料');
  await assert.rejects(s.handle(B, 'select', { id: B.threadId }));
});
test('consulting advice preserves goal, uses model, and isolates job access and records', async (t) => {
  let calls = 0;
  const s = build(t, {
    runner: async (x) => {
      calls++;
      assert.equal(x.level, 'high');
      assert.equal(x.model, input.model);
      assert.equal(x.goal, input.goal);
      return result;
    },
  });
  await s.handle(A, 'preferences', {save:true});
  const j = await s.handle(A, 'start', input);
  await tick();
  assert.equal(calls, 1);
  assert.deepEqual((await s.handle(A, 'poll', { id: j.id })).record.result, result);
  await assert.rejects(s.handle(B, 'poll', { id: j.id }));
  const h = await s.handle(A, 'history');
  assert.equal(h.items.length, 1);
  assert.equal((await s.handle(B, 'history')).items.length, 0);
  await assert.rejects(s.handle(B, 'restore', { id: j.id }));
  await assert.rejects(s.handle(B, 'edit', { id: j.id, edited: 'other' }));
  await s.handle(A, 'edit', { id: j.id, edited: '我的新指令', favorite: true });
  assert.equal((await s.handle(A, 'restore', { id: j.id })).edited, '我的新指令');
  await s.handle(A, 'clear');
  assert.equal((await s.handle(A, 'history')).items.length, 0);
});
test('turn extraction filters out internal/tool/analysis output and masks secrets', () => {
  const row = projectMessages([
    {
      items: [
        { type: 'agentMessage', phase: 'commentary', text: 'HIDDEN' },
        { type: 'reasoning', summary: ['HIDDEN'] },
        { type: 'commandExecution', command: 'HIDDEN' },
        { type: 'agentMessage', phase: 'final_answer', text: '完成' },
      ],
    },
    {
      items: [
        {
          type: 'userMessage',
          content: [
            { type: 'text', text: '检查 api_key=fixture-secret' },
            { type: 'image', url: 'HIDDEN' },
          ],
        },
      ],
    },
  ]);
  assert(!row.text.includes('HIDDEN') && !row.text.includes('fixture-secret'));
  assert.match(row.text, /用户.*检查.*已隐藏.*\n\n(?:【第 2 轮】\n)?助手.*完成/);
  assert.equal(row.count, 2);
  const s = 'Bearer sample-value, +86 13800138000';
  assert(!scrub(s).includes('sample-value'));
  assert(!scrub(s).includes('13800138000'));
  assert.equal(scrub(scrub(s)), scrub(s));
});
test('cancel stops this thread only and does not store late responses', async (t) => {
  const s = build(t, {
    runner: (x, signal) => new Promise((done) => signal.addEventListener('abort', () => done(result))),
  });
  const j = await s.handle(A, 'start', input);
  await assert.rejects(s.handle(A, 'start', input));
  await assert.rejects(s.handle(B, 'cancel', { id: j.id }));
  assert.equal((await s.handle(A, 'init')).job.id, j.id);
  await s.handle(A, 'cancel', { id: j.id });
  await tick();
  assert.equal((await s.handle(A, 'poll', { id: j.id })).status, 'cancelled');
  assert.equal((await s.handle(A, 'history')).items.length, 0);
});
test('no fallback to rules when model is unavailable or analysis fails', async (t) => {
  const s = build(t, {
    runner: async () => {
      throw Error('offline');
    },
  });
  await assert.rejects(s.handle(A, 'start', { ...input, model: 'gpt-6.2-sol', level: 'persistent' }));
  await assert.rejects(s.handle(A, 'start', { ...input, model: 'not-found' }));
  const j = await s.handle(A, 'start', input);
  await tick();
  let row = await s.handle(A, 'poll', { id: j.id });
  assert.equal(row.status, 'failed');
  assert.equal(row.message, 'offline');
  assert(!row.record);
  assert.throws(() => prepare({ ...input, goal: ' ', context: '', supplement: '' }));
  assert.throws(() => checkResult({ ...result, effort: 'Persistent' }));
});
test('one composer supports new tasks, conversations, and materials without a mode switch', () => {
  const { mode, ...request } = input;
  const fresh = prepare({ ...request, context: '' });
  assert.equal(fresh.goal, request.goal);
  assert.equal(fresh.context, '');
  assert.ok(!Object.hasOwn(fresh, 'mode'));
  const review = prepare({ ...request, goal: '  ', supplement: '新记录' });
  assert.match(review.goal, /复盘/);
  assert.equal(review.context, request.context);
  assert.equal(review.supplement, '新记录');
  const doc = prepare({ ...request, goal: '', context: '', supplement: '只有一份文档' });
  assert.match(doc.goal, /补充材料/);
  assert.doesNotMatch(doc.goal, /复盘这段会话/);
  for (const previous of [mode, '会话复盘']) {
    const restored = prepare({ ...request, mode: previous });
    assert.equal(restored.goal, request.goal);
    assert.equal(restored.context, request.context);
    assert.ok(!Object.hasOwn(restored, 'mode'));
  }
});
test('a generated fallback is not persisted as a goal typed by the user', async t => {
  const received = [];
  const service = build(t, { runner: async x => { received.push(x); return result; } });
  const {snapshot} = await service.handle(A, 'current');
  const job = await service.handle(A, 'start', {...input, context:'', goal:'', snapshot});
  await tick();
  const {record} = await service.handle(A, 'poll', {id:job.id});
  assert.equal(record.input.goal, '');
  assert.equal(record.input.conversation.snapshot, snapshot);
  assert.match(received[0].goal, /复盘/);
  assert.equal(received[0].context, '历史资料');
});
test('turn off autosave, keep explicit favorites and model preferences', async (t) => {
  const s = build(t);
  await s.handle(A, 'preferences', {
    save: false,
    auto: false,
    model: input.model,
    level: 'xhigh',
    limit: 5,
  });
  const j = await s.handle(A, 'start', input);
  await tick();
  assert.equal((await s.handle(A, 'history')).items.length, 0);
  assert.equal((await s.handle(B, 'init')).settings.auto, false);
  assert.equal((await s.handle(A, 'init')).settings.level, 'xhigh');
  await s.handle(A, 'edit', { id: j.id, favorite: true });
  assert.equal((await s.handle(A, 'history')).items[0].favorite, true);
});
test('first launch does not automatically load a chat or save its analysis', async (t) => {
  const s = build(t);
  const {settings}=await s.handle(A,'init');
  assert.equal(settings.auto,false);
  assert.equal(settings.save,false);
  await s.handle(A,'start',input);
  await tick();
  assert.equal((await s.handle(A,'history')).items.length,0);
});
test('optional snapshot does not follow a symlink, read non-project files or inspect home', async (t) => {
  const { projectSummary } = await import('../plugins/turncompass/project.mjs');
  const { symlinkSync } = await import('node:fs');
  const s = build(t);
  writeFileSync(join(s.dataRoot, 'README.md'), '我的项目\napi_key=unit-secret');
  writeFileSync(join(s.dataRoot, 'private.txt'), 'private-not-included');
  symlinkSync(join(s.dataRoot, 'private.txt'), join(s.dataRoot, 'HANDOFF.md'));
  const r = await projectSummary(s.dataRoot);
  assert.match(r.text, /我的项目/);
  assert(!r.text.includes('unit-secret') && !r.text.includes('private-not-included'));
  await assert.rejects(s.handle({}, 'project', { path: s.dataRoot, id: A.threadId }));
  await assert.rejects(projectSummary('/'));
});
