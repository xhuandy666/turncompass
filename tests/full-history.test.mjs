import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { tmpdir } from 'node:os';
import { mkdtempSync, rmSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import {
  analyzeAll,
  historyPages,
  modelChunks,
  splitText,
} from '../plugins/turncompass/conversation.mjs';
import { projectMessages, scrub } from '../plugins/turncompass/codex.mjs';
import { Service } from '../plugins/turncompass/service.mjs';
const model = 'gpt-6.3-astra',
  level = 'medium',
  goal = '只给方案',
  supplement = '补充文档：按卷号筛选';
const ask = { model, level, mode: '任务规划', goal, scope: '只给方案', preference: '平衡', supplement };
const runnerResult = { title: '验收', prompt: '准备索引方案' };
const host = { threadId: randomUUID() },
  second = { threadId: randomUUID() };
const mk = (n) => ({
  id: String(n),
  items: [
    { type: 'userMessage', content: [{ type: 'text', text: '需求' + n }] },
    { type: 'agentMessage', phase: 'commentary', text: 'Do not include' },
    { type: 'agentMessage', phase: 'final_answer', text: '结论' + n },
  ],
});
test('walk arbitrary page counts, keep first and last, dedupe overlapping turn IDs', () => {
  const p = historyPages(scrub);
  for (let i = 1; i <= 105; i++) {
    const next = i === 105 ? null : 'cursor ' + i;
    assert.equal(p.consume({ data: [...(i === 1 ? [] : [mk(i - 1)]), mk(i)], nextCursor: next }), next);
  }
  const r = p.result();
  assert.equal(r.count, 105);
  assert.equal(r.fetched, 105);
  assert.equal((r.text.match(/需求/g) || []).length, 105);
  assert(!r.text.includes('Do not include'));
  assert(r.text.startsWith('【第 1 轮】'));
  assert(r.text.endsWith('结论105'));
});
test('empty page with cursor keeps going, loop or malformed page cannot be treated as complete', () => {
  const p = historyPages(scrub);
  assert.equal(p.consume({ data: [], nextCursor: 'b' }), 'b');
  assert.throws(() => p.consume({ data: [mk(1)], nextCursor: 'b' }));
  assert.throws(() => p.consume({ status: 'error' }));
});
test('long user turns, generated file preamble, all final messages, no per-message trim', () => {
  const row = mk(2);
  const s = '甲'.repeat(15123) + '## My request: 保留中间证据' + '乙'.repeat(25212);
  row.items[0].content[0].text = s;
  row.items[2].text = '1'.repeat(24050) + '拒绝云同步' + '2'.repeat(15000);
  row.items.push({ type: 'agentMessage', text: '附加答复', phase: 'final_answer' });
  const r = projectMessages([row, mk(1)]);
  assert(r.text.includes(s));
  assert(r.text.includes(row.items[2].text));
  assert(r.text.includes('附加答复') && r.text.includes('需求1'));
  assert.equal(r.count, 2);
});
test('reference stays with its thread, separate materials and per-page edits reach the runner verbatim', async (t) => {
  const root = mkdtempSync(join(tmpdir(), 'aa-history-'));
  const before =
    '最初决定' + '甲'.repeat(10000) + '\n' + '中段选择' + '乙'.repeat(27053) + '\n已拒绝自动同步';
  let userRequest,
    history = before;
  const s = new Service({
    dataRoot: root,
    catalog: async () => [{ id: model, levels: [level] }],
    source: async (id) => ({ id, text: history, count: 111, title: '虚构记录', complete: true }),
    runner: async (x) => {
      userRequest = x;
      return runnerResult;
    },
  });
  t.after(() => {
    s.dispose();
    rmSync(root, { recursive: true, force: true });
  });
  const a = await s.handle(host, 'current', { limit: 3, id: second.threadId });
  assert.equal(a.id, host.threadId);
  assert(a.pages > 1);
  assert(!a.text);
  await assert.rejects(s.handle(second, 'preview', { snapshot: a.snapshot, index: 0 }));
  await assert.rejects(s.handle(second, 'start', { ...ask, snapshot: a.snapshot }));
  const parts = [];
  for (let i = 0; i < a.pages; i++)
    parts.push((await s.handle(host, 'preview', { snapshot: a.snapshot, index: i })).text);
  assert.equal(parts.join(''), before);
  const first = await s.handle(host, 'revise', {
    snapshot: a.snapshot,
    index: 0,
    text: '编辑过的第一页。',
  });
  await assert.rejects(s.handle(second, 'revise', { snapshot: first.snapshot, index: 0, text: '异常' }));
  await s.handle(host, 'preferences', {save:true});
  const j = await s.handle(host, 'start', { ...ask, snapshot: first.snapshot });
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(userRequest.supplement, supplement);
  assert.equal(userRequest.context, '编辑过的第一页。' + parts.slice(1).join(''));
  assert.equal((await s.handle(host, 'poll', { id: j.id })).status, 'done');
  const file = readFileSync(join(s.dir, readdirSync(s.dir)[0]), 'utf8');
  assert(!file.includes('已拒绝自动同步') && !file.includes('编辑过的第一页'));
  history += '新信息';
  const again = await s.handle(host, 'current');
  assert.notEqual(again.fingerprint, a.fingerprint);
});
test('direct pass includes full conversation and distinct supplementary field', async () => {
  const context = '初始方案' + '中'.repeat(60000) + '原方案已否决，新增要求';
  const sign = new AbortController();
  await analyzeAll(
    { goal, context, supplement },
    async (stage, data) => {
      assert.equal(stage, 'final');
      assert.deepEqual(data, { goal, context, supplement });
      return runnerResult;
    },
    sign.signal,
  );
});
test('oversize transcript including emoji, early/middle/latest evidence and a supplement, every character reviewed', async () => {
  const context = '约束A' + '汉字🫶🏽\n'.repeat(37777) + '排除B' + '𠮷x\n'.repeat(85000) + '完成C';
  const flags = ['约束A', '排除B', '完成C'];
  const seen = [],
    progress = [];
  for (const parts of [modelChunks(context), splitText(context)]) {
    assert.equal(parts.join(''), context);
    assert(parts.every((s) => s.isWellFormed()));
  }
  const r = await analyzeAll(
    { goal, context, supplement },
    async (stage, payload) => {
      if (stage === 'notes') {
        seen.push(payload.material);
        assert(Buffer.byteLength(JSON.stringify(payload.material)) <= 188000);
        return { notes: flags.filter((f) => payload.material.includes(f)).join('/') || '保持约束' };
      }
      assert(
        payload.context.includes(flags[0]) &&
          payload.context.includes(flags[1]) &&
          payload.context.includes(flags[2]),
      );
      assert.equal(payload.supplement, supplement);
      return runnerResult;
    },
    new AbortController().signal,
    (x) => progress.push(x),
  );
  assert(seen.length > 2);
  assert.equal(seen.join(''), context);
  assert.deepEqual(r, runnerResult);
  assert.equal(progress.at(-1).phase, 'final');
});
test('cancelled or failed segment never produces a partial result', async () => {
  const context = '甲'.repeat(130000);
  for (const failure of ['error', 'empty', 'abort']) {
    let final = 0,
      count = 0;
    const ac = new AbortController();
    await assert.rejects(
      analyzeAll(
        { goal, context, supplement },
        async (stage) => {
          if (stage === 'final') {
            final++;
            return runnerResult;
          }
          if (++count === 2) {
            if (failure === 'error') throw Error('failed part');
            if (failure === 'empty') return { notes: '' };
            ac.abort();
          }
          return { notes: 'ok' };
        },
        ac.signal,
      ),
    );
    assert.equal(final, 0);
    assert.equal(count, 2);
  }
});
