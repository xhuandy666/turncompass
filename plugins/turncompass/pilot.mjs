import { randomUUID } from 'node:crypto';
import { models, reviewTask, scrub, uuid } from './codex.mjs';
import { PilotStore, active, finish } from './pilot-store.mjs';
import { readiness, observe } from './pilot-evidence.mjs';
import { continuation, fingerprint, route, validateReview } from './pilot-policy.mjs';

const minute = 60_000;
export const pilotReads = ['pilotStatus', 'pilotReady'];
export const pilotWrites = ['pilotArm', 'pilotStop', 'pilotClear'];

export function view(s) {
  if (!s) return null;
  const { id, status, mode, scope, model, level, worker, title, criteria, count, limit,
    createdAt, deadline, finishedAt, message, rounds } = s;
  return { id, status, mode, scope, model, level, worker, title, criteria, count, limit,
    createdAt, deadline, finishedAt, message, rounds, active: active(s) };
}

export class Pilot {
  constructor({
    root, catalog = models, reviewer = reviewTask, health = readiness,
    evidence = observe, now = Date.now, reviewMs = 150000,
  } = {}) {
    this.store = new PilotStore(root, now);
    Object.assign(this, { catalog, reviewer, health, evidence, now, reviewMs });
  }

  async command(tid, op, data = {}) {
    if (!uuid(tid)) throw Error('请在本地 Codex 会话内打开自动监督。');
    if (op === 'pilotReady') return this.health();
    if (op === 'pilotStatus') return { task: view(this.store.read(tid)) };
    if (op === 'pilotArm') {
      const { model, level, limit, mode, scope } = data;
      if (!['suggest', 'auto'].includes(mode) || !['read', 'local'].includes(scope) ||
          ![1, 2, 3].includes(limit) || typeof data.criteria !== 'string' ||
          data.criteria.length > 2000) throw Error('请检查监督模式、接续次数和验收要求。');
      const criteria = scrub(data.criteria).trim();
      if (criteria !== data.criteria.trim()) throw Error('验收要求含疑似敏感信息，请先移除。');
      const [health, catalog] = await Promise.all([this.health(), this.catalog()]);
      if (!health.ready) throw Error('请先在 Codex 设置中检查并信任 TurnCompass 的三个钩子。');
      if (level === 'persistent' || !catalog.some(m => m.id === model && m.levels.includes(level)))
        throw Error('监督模型不支持此档位，请重新选择。');
      this.store.sweep();
      const task = await this.store.edit(tid, old => {
        if (active(old)) throw Error('这个会话正在监督，请先停止。');
        if (old && old.id !== data.previous) throw Error('监督状态已更新，请刷新后再开启。');
        const createdAt = this.now();
        return {
          format: 1, id: randomUUID(), status: 'waiting', createdAt, deadline: createdAt + 10 * minute,
          model, level, limit, mode, scope, criteria, rounds: [], count: 0,
          message: '请在左侧发送下一条任务。仅跟进这一次，10 分钟内有效。',
        };
      }, true);
      return { task: view(task) };
    }
    if (!['pilotStop', 'pilotClear'].includes(op)) throw Error('不支持的监督操作。');
    return { task: view(await this.store.edit(tid, s => {
      if (!s || s.id !== data.id) throw Error('任务已更新，请刷新面板。');
      if (op === 'pilotClear') {
        if (active(s)) throw Error('请先停止监督。');
        return null;
      }
      if (active(s)) return finish(s, 'stopped', '你已接管，不会再自动接续。', this.now());
    })) };
  }

  async event(e) {
    const tid = e?.session_id, turn = e?.turn_id;
    if (!uuid(tid) || !uuid(turn)) return {};
    const event = e.hook_event_name;
    if (!['UserPromptSubmit', 'Interrupt', 'Stop'].includes(event)) return {};
    if (!active(this.store.read(tid))) return {};
    if (event === 'UserPromptSubmit') {
      await this.store.edit(tid, s => {
        if (!active(s)) return;
        if (s.status !== 'waiting')
          return finish(s, 'stopped', '你已发送新指令，上一任务的监督已结束。', this.now());
        const goal = typeof e.prompt === 'string' ? scrub(e.prompt).trim() : '';
        if (!goal || goal.length > 32000)
          return finish(s, 'attention', '任务为空或超过 32,000 字，已停止监督。', this.now());
        s.goal = goal;
        s.title = goal.replace(/\s+/g, ' ').slice(0, 140);
        s.worker = scrub(e.model).slice(0, 80);
        s.turn = turn;
        s.deadline = this.now() + 30 * minute;
        s.status = 'running';
        s.message = 'Codex 正在执行，结束时将自动复核。';
        return s;
      });
      return {};
    }
    if (event === 'Interrupt') {
      await this.store.edit(tid, s => {
        if (active(s) && s.turn === turn)
          return finish(s, 'stopped', '任务已中断，监督同步停止。', this.now());
      });
      return {};
    }
    return this.onStop(tid, turn, e);
  }

  async onStop(tid, turn, e) {
    const id = randomUUID();
    const answer = typeof e.last_assistant_message === 'string' ? scrub(e.last_assistant_message).trim() : '';
    const task = await this.store.edit(tid, s => {
      if (!active(s) || s.turn !== turn || s.status === 'reviewing') return;
      if (e.stop_hook_active !== (s.count > 0))
        return finish(s, 'paused', '接续状态与本次记录不一致，请手动确认。', this.now());
      if (!answer || answer.length > 64000)
        return finish(s, 'paused', '没有完整的本轮回复可供复核，请人工检查。', this.now());
      if (s.lastAnswer === fingerprint(answer))
        return finish(s, 'attention', '执行结果没有变化，已停止重复接续。', this.now());
      s.lastAnswer = fingerprint(answer);
      s.reviewId = id;
      s.reviewUntil = Math.min(this.now() + this.reviewMs, s.deadline);
      s.status = 'reviewing';
      s.message = '监督模型正在核对要求和执行结果。';
      return s;
    });
    if (task?.reviewId !== id) return {};
    const current = s => s?.id === task.id && s.reviewId === id && s.status === 'reviewing';
    const control = new AbortController();
    const check = () => {
      try { if (!current(this.store.read(tid))) control.abort(); } catch { control.abort(); }
    };
    const timer = setInterval(check, 250);
    const timeout = setTimeout(() => control.abort(), Math.max(0, task.reviewUntil - this.now()));
    let output = {};
    try {
      // Only safe summaries of this exact turn leave the process. If the
      // active turn has not been persisted, explicitly represent missing evidence.
      let observations = [];
      try { observations = await this.evidence(tid, turn, control.signal); } catch {}
      check();
      if (control.signal.aborted) return {};
      const input = {
        goal: task.goal, criteria: task.criteria,
        scope: task.scope === 'local' ? '用户明确授权的本地工作' : '仅补充文本或只读核对',
        answer, observations,
        previous: task.rounds.map(({ decision, reason, next }) => ({ decision, reason, next })),
      };
      const r = validateReview(await this.reviewer(task.model, task.level, input, control.signal));
      await this.store.edit(tid, s => {
        if (!current(s) || control.signal.aborted) return;
        const result = route(s, r, observations);
        const sent = result.status === 'continuing';
        s.rounds.push({ ...r, sent, observations, at: this.now(), excerpt: answer.slice(0, 400) });
        if (!sent) {
          if (result.status === 'attention')
            output = { systemMessage: 'TurnCompass 已暂停，请查看侧栏。' };
          return finish(s, result.status, result.message, this.now());
        }
        delete s.reviewId;
        delete s.reviewUntil;
        s.count += 1;
        s.status = result.status;
        s.message = result.message;
        output = { decision: 'block', reason: continuation(s, r) };
        return s;
      });
      // A stop or a replacement from another panel wins even if it raced the
      // last review. Do not output an instruction until the transition is saved.
      const saved = this.store.read(tid);
      if (saved?.id !== task.id || (output.decision && saved.status !== 'continuing')) return {};
      return output;
    } catch (error) {
      await this.store.edit(tid, s => {
        if (!current(s)) return;
        const why = /^(模型额度不足|请先登录|模型连接中断|CLI 或账号|监督模型返回的判断|该模型无法容纳)/.test(error?.message)
          ? error.message : '监督模型未能完成检查，已停止接续。';
        return finish(s, 'paused', why, this.now());
      });
      return {};
    } finally {
      clearTimeout(timeout);
      clearInterval(timer);
    }
  }
}
