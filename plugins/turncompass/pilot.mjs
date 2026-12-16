import { randomUUID } from 'node:crypto';
import { models, reviewTask, scrub, uuid } from './codex.mjs';
import { PilotStore, active, ongoing, suspended, finish, pause, digest } from './pilot-store.mjs';
import { readiness, observe, latest } from './pilot-evidence.mjs';
import { continuation, fingerprint, route, validateReview, recoverEvidence } from './pilot-policy.mjs';
import { bind, checkedText, newTask, reviewInput, setBudget, view } from './pilot-state.mjs';

export { view };
export const pilotReads = ['pilotStatus', 'pilotReady', 'pilotContext'];
export const pilotWrites = [
  'pilotArm',
  'pilotStop',
  'pilotClear',
  'pilotResume',
  'pilotPulse',
  'pilotDispatch',
  'pilotPause',
];
const running = (s) => ['running', 'continuing'].includes(s?.status);
const stale = () => Error('任务状态已变化，请刷新面板。');
const summary = (turn) =>
  turn
    ? {
        id: turn.id,
        status: turn.status,
        title: turn.goal.slice(0, 90),
        canReview: !!turn.answer && turn.status === 'completed',
      }
    : null;

export class Pilot {
  constructor({
    root,
    catalog = models,
    reviewer = reviewTask,
    health = readiness,
    evidence = observe,
    recent = latest,
    now = Date.now,
    reviewMs = 150000,
  } = {}) {
    this.store = new PilotStore(root, now);
    Object.assign(this, { catalog, reviewer, health, evidence, recent, now, reviewMs });
  }

  async healthy() {
    if (!(await this.health()).ready) throw Error('请先在 Codex 设置中审核 TurnCompass 的三个钩子。');
  }
  async command(tid, op, data = {}) {
    if (!uuid(tid)) throw Error('请在本地 Codex 会话内打开监督。');
    if (op === 'pilotReady') return this.health();
    if (op === 'pilotContext') return { current: summary(await this.recent(tid)) };
    if (op === 'pilotStatus') return { task: view(this.store.read(tid)) };
    if (op === 'pilotArm') return this.arm(tid, data);
    if (op === 'pilotResume') return this.resume(tid, data);
    if (op === 'pilotDispatch') return this.dispatch(tid, data);
    if (op === 'pilotPulse') return this.pulse(tid, data);
    if (!['pilotStop', 'pilotPause', 'pilotClear'].includes(op)) throw Error('不支持的监督操作。');
    const task = await this.store.edit(tid, (s) => {
      if (!s || s.id !== data.id) throw stale();
      if (op === 'pilotClear') {
        if (active(s)) throw Error('请先停止监督。');
        return null;
      }
      if (op === 'pilotPause') {
        if (active(s)) return pause(s, 'paused', '跟进已暂停，可以补充要求后继续。', this.now());
      } else if (ongoing(s)) return finish(s, 'stopped', '已结束跟进。', this.now());
    });
    return { task: view(task) };
  }
  async configure(tid, id, options) {
    return this.store.edit(tid, (s) => {
      if (!s || s.id !== id || !ongoing(s)) throw stale();
      return setBudget(s, options, this.now());
    });
  }
  async arm(tid, data) {
    const { model, level, mode, scope, target = 'next' } = data;
    if (
      !['suggest', 'auto'].includes(mode) ||
      !['read', 'local'].includes(scope) ||
      !['next', 'current', 'start'].includes(target) ||
      (mode !== 'auto' && target === 'start')
    )
      throw Error('请检查跟进方式和执行范围。');
    const objective = checkedText(data.objective ?? '', 5000);
    const criteria = checkedText(data.criteria ?? '');
    const [, catalog] = await Promise.all([this.healthy(), this.catalog()]);
    if (level === 'persistent' || !catalog.some((m) => m.id === model && m.levels.includes(level)))
      throw Error('监督模型不支持此档位，请重新选择。');
    const current = target === 'current' ? await this.recent(tid) : null;
    if (
      target === 'current' &&
      (!current || current.id !== data.turnId || current.status === 'interrupted')
    )
      throw Error('当前轮已变化或中断。请刷新后重新选择。');
    if (current && !current.goal && !objective) throw Error('没有取得本轮原文，请在目标中补充本轮要求。');
    if (current?.status === 'completed' && !current.answer) throw Error('还没有可复核的最终答复。');
    if (target === 'start' && !objective) throw Error('请先填写目标，或选择跟进左侧任务。');
    const send =
      target === 'start'
        ? [objective, criteria && '验收要求：' + criteria].filter(Boolean).join('\n\n')
        : '';
    this.store.sweep();
    const task = await this.store.edit(
      tid,
      (old) => {
        if (active(old)) throw Error('本会话已在跟进中。');
        if (old && old.id !== data.previous) throw stale();
        const s = newTask({ ...data, criteria, objective }, this.now());
        if (send) {
          s.expected = digest(send);
          s.pendingSince = this.now();
          s.message = '等待左侧接收首条任务，请勿重复发送。';
        }
        if (current) {
          bind(s, current.id, current.goal || objective, '', this.now());
          s.attached = true;
        }
        return s;
      },
      true,
    );
    if (running(task) && current?.status === 'completed') await this.catchUp(tid, task, current);
    return { task: view(this.store.read(tid)), send };
  }
  async resume(tid, data) {
    const before = this.store.read(tid);
    if (before?.id !== data.id || !suspended(before) || before.pausedAt !== data.pausedAt) throw stale();
    const text = checkedText(data.text ?? '', 5000);
    await this.healthy();
    // Beta 1 discarded the goal on pause. Only recover it from the exact
    // original turn when the user explicitly resumes that older checkpoint.
    const old = !before.goal && before.turn ? await this.recent(tid) : null;
    const current = data.retry ? await this.recent(tid) : null;
    if (current && current.id !== before.turn) throw Error('左侧已换到新一轮，请用补充决定继续。');
    if (data.retry && !current) throw Error('暂时找不到原来的任务，请在左侧补充。');
    const task = await this.store.edit(tid, (s) => {
      if (s?.id !== before.id || !suspended(s) || s.pausedAt !== before.pausedAt) throw stale();
      if (old && old.id === s.turn && old.goal) s.goal = old.goal;
      if (!s.goal && s.turn && !text) throw Error('旧版没有保存完整目标，请补充任务说明。');
      if (s.mode === 'suggest' && text) throw Error('半自动模式请在左侧手动发送。');
      setBudget(s, s, this.now());
      s.status = 'waiting';
      s.message = '从断点继续。请在左侧发送你的补充。';
      for (const k of [
        'lastAnswer',
        'finishedAt',
        'pausedAt',
        'provisional',
        'expected',
        'deliveryRound',
      ])
        delete s[k];
      if (text) {
        s.expected = digest(text);
        s.pendingSince = this.now();
        s.message = '等待左侧接收决定，请勿重复发送。';
      }
      if (data.retry) {
        if (
          !['running', 'completed'].includes(current.status) ||
          (current.status === 'completed' && !current.answer)
        )
          throw Error('本轮没有可复核的回复。');
        s.status = 'running';
        s.message = '正在重新核对当前任务。';
        s.attached = true;
      }
      return s;
    });
    if (current?.status === 'completed') await this.catchUp(tid, task, current);
    return { task: view(this.store.read(tid)), send: text };
  }

  // A completed turn has no Stop callback left. Authorize one visible message
  // to the active chat, only from the same bound panel, only once per review.
  async dispatch(tid, data) {
    const current = await this.recent(tid);
    let send = '';
    const task = await this.store.edit(tid, (s) => {
      if (
        !s ||
        s.mode !== 'auto' ||
        s.status !== 'ready' ||
        s.id !== data.id ||
        !s.delivery ||
        s.delivery !== data.delivery
      )
        throw stale();
      if (
        current?.id !== s.turn ||
        current.status !== 'completed' ||
        fingerprint(current.answer) !== s.lastAnswer ||
        this.now() - s.pendingSince > 120000
      )
        return pause(s, 'paused', '原轮次已变化或发送等待过久，请确认后继续。', this.now());
      const r = s.rounds.at(-1);
      send = continuation({ ...s, count: s.count + 1 }, r);
      delete s.delivery;
      s.status = 'waiting';
      s.message = '接续已准备，等待左侧接收。';
      s.deliveryRound = r.at;
      s.expected = digest(send);
      s.pendingSince = this.now();
      return s;
    });
    return { task: view(task), send };
  }

  async event(e) {
    const tid = e?.session_id,
      turn = e?.turn_id;
    if (!uuid(tid) || !uuid(turn)) return {};
    const event = e.hook_event_name;
    if (!['UserPromptSubmit', 'Interrupt', 'Stop'].includes(event)) return {};
    const original = this.store.read(tid);
    if (!active(original)) return {};
    if (event === 'UserPromptSubmit') {
      await this.store.edit(tid, (s) => {
        if (!active(s) || s.id !== original.id) return;
        if (s.status === 'running' && s.attached && s.turn === turn && s.goal === scrub(e.prompt).trim())
          return;
        if (s.status !== 'waiting' && s.status !== 'suggested' && s.mode !== 'suggest')
          return finish(s, 'stopped', '你已接管本轮，自动跟进已结束。', this.now());
        return bind(s, turn, typeof e.prompt === 'string' ? e.prompt : '', e.model, this.now());
      });
      return {};
    }
    if (event === 'Interrupt') {
      await this.store.edit(tid, (s) => {
        if (active(s) && s.id === original.id && s.turn === turn)
          return finish(s, 'stopped', '任务已中断，监督同步停止。', this.now());
      });
      return {};
    }
    return this.onStop(tid, turn, e, original.id);
  }

  async catchUp(tid, task, latestTurn) {
    // Only replay a completed, matching, persisted reply. The hook and
    // catch-up paths share a claim so the same reply cannot be reviewed twice.
    if (latestTurn.id !== task.turn || latestTurn.status !== 'completed') return;
    await this.onStop(tid, task.turn, { last_assistant_message: latestTurn.answer }, task.id, true);
  }
  async pulse(tid, data) {
    const s = this.store.read(tid);
    if (!s || s.id !== data.id) throw stale();
    if (!running(s) && !(s.status === 'waiting' && s.expected)) return { task: view(s) };
    const current = await this.recent(tid, {
      progress: running(s) && s.mode === 'suggest' && !s.liveAttempted,
    });
    if (s.status === 'waiting') {
      if (
        current &&
        current.id !== s.turn &&
        current.goal &&
        digest(current.goal) === s.expected &&
        current.startedAt &&
        current.startedAt >= Math.floor(s.pendingSince / 1000)
      ) {
        await this.store.edit(tid, (v) => {
          if (v?.id === s.id && v.status === 'waiting' && v.expected === s.expected)
            return bind(v, current.id, current.goal, '', this.now());
        });
      } else if (this.now() - s.pendingSince > 45000) {
        await this.store.edit(tid, (v) => {
          if (v?.id === s.id && v.status === 'waiting' && v.expected === s.expected)
            return pause(v, 'paused', '未确认左侧收到消息。请先核对左侧，再选择是否继续。', this.now());
        });
      }
      return { task: view(this.store.read(tid)) };
    }
    if (!current || current.id !== s.turn) return { task: view(this.store.read(tid)) };
    if (
      s.status === 'continuing' &&
      current.status === 'completed' &&
      fingerprint(current.answer) === s.lastAnswer &&
      this.now() - s.rounds.at(-1).at > 20000
    ) {
      await this.store.edit(tid, (v) => {
        if (v?.id === s.id && v.status === 'continuing' && v.count === s.count)
          return pause(v, 'paused', '未确认左侧收到接续，已停止重发。请核对左侧后继续。', this.now());
      });
      return { task: view(this.store.read(tid)) };
    }
    if (current.status === 'completed' && current.answer) await this.catchUp(tid, s, current);
    else if (s.mode === 'suggest' && !s.liveAttempted && current.progress?.length >= 12)
      await this.preview(tid, s, current.progress);
    return { task: view(this.store.read(tid)) };
  }
  async preview(tid, task, progress) {
    const id = randomUUID();
    const owns = (s) => running(s) && s.id === task.id && s.turn === task.turn && s.liveId === id;
    const claimed = await this.store.edit(tid, (s) => {
      if (
        running(s) &&
        s.id === task.id &&
        s.turn === task.turn &&
        !s.liveAttempted &&
        s.mode === 'suggest'
      ) {
        s.liveAttempted = true;
        s.liveId = id;
        return s;
      }
    });
    if (!owns(claimed)) return;
    // At most one speculative call per turn, driven by visible commentary,
    // cancelled as soon as Stop starts the authoritative final review.
    const ctrl = new AbortController();
    const cancel = setInterval(() => {
      try {
        if (!owns(this.store.read(tid))) ctrl.abort();
      } catch {
        ctrl.abort();
      }
    }, 250);
    const timeout = setTimeout(() => ctrl.abort(), Math.min(this.reviewMs, 60000));
    Promise.resolve()
      .then(() =>
        this.reviewer(task.model, task.level, reviewInput(task, progress, [], true), ctrl.signal),
      )
      .then(validateReview)
      .then((r) =>
        this.store.edit(tid, (s) => {
          if (!owns(s) || ctrl.signal.aborted) return;
          if (r.next) s.provisional = r.next;
          delete s.liveId;
          return s;
        }),
      )
      .catch(() => {})
      .finally(() => {
        clearInterval(cancel);
        clearTimeout(timeout);
      });
  }

  async onStop(tid, turn, e, taskId, panel = false) {
    const id = randomUUID();
    const answer =
      typeof e.last_assistant_message === 'string' ? scrub(e.last_assistant_message).trim() : '';
    const task = await this.store.edit(tid, (s) => {
      if (!running(s) || s.id !== taskId || s.turn !== turn) return;
      if (!panel && !s.attached && e.stop_hook_active !== (s.turnSent ?? s.count) > 0)
        return pause(s, 'paused', '本轮接续状态有变化，请核对后继续。', this.now());
      if (!answer || answer.length > 64000)
        return pause(s, 'paused', '未取得完整的最终回复，请稍后重试复核。', this.now());
      if (s.lastAnswer === fingerprint(answer)) {
        if (panel) return;
        return pause(s, 'attention', '执行结果没有变化，请补充方向。', this.now());
      }
      s.lastAnswer = fingerprint(answer);
      s.reviewId = id;
      s.reviewUntil = Math.min(this.now() + this.reviewMs, s.deadline || Infinity);
      s.status = 'reviewing';
      s.message = s.mode === 'suggest' ? '正在根据最终回复起草下一句。' : '正在核对验收要求和执行结果。';
      delete s.liveId;
      delete s.attached;
      return s;
    });
    if (task?.reviewId !== id) return {};
    const review = this.runReview(tid, task, answer, panel);
    if (!panel) return review;
    // Panel calls have a short RPC deadline. Progress is read via pilotStatus.
    review.catch(() => {});
    return {};
  }
  async runReview(tid, task, answer, panel) {
    const current = (s) => s?.id === task.id && s.reviewId === task.reviewId && s.status === 'reviewing';
    const control = new AbortController();
    const check = () => {
      try {
        if (!current(this.store.read(tid))) control.abort();
      } catch {
        control.abort();
      }
    };
    const timer = setInterval(check, 250);
    const timeout = setTimeout(() => control.abort(), Math.max(0, task.reviewUntil - this.now()));
    let output = {};
    try {
      let observations = [];
      try {
        observations = await this.evidence(tid, task.turn, control.signal);
      } catch {}
      check();
      if (control.signal.aborted) return {};
      const input = reviewInput(task, answer, observations);
      const review = validateReview(await this.reviewer(task.model, task.level, input, control.signal));
      await this.store.edit(tid, (s) => {
        if (!current(s) || control.signal.aborted) return;
        const r = recoverEvidence(s, review, observations);
        const result = route(s, r, observations);
        const proceed = result.status === 'continuing';
        const sent = proceed && !panel;
        const at = this.now();
        s.reviewCount = (s.reviewCount ?? s.rounds.length) + 1;
        s.rounds.push({
          ...r,
          sent,
          observations,
          at,
          epoch: s.epoch,
          excerpt: answer.slice(0, 400),
          number: s.reviewCount,
        });
        if (s.rounds.length > 24) s.rounds.splice(0, s.rounds.length - 24);
        for (const k of ['reviewId', 'reviewUntil', 'provisional']) delete s[k];
        if (result.status === 'complete') return finish(s, 'complete', result.message, at);
        if (!proceed && result.status !== 'suggested') {
          output = { systemMessage: 'TurnCompass 已保留断点，请在侧栏补充决定。' };
          return pause(s, result.status, result.message, at);
        }
        s.status = result.status;
        s.message = result.message;
        if (sent) {
          s.count++;
          s.turnSent = (s.turnSent || 0) + 1;
          output = { decision: 'block', reason: continuation(s, r) };
        } else if (proceed) {
          s.status = 'ready';
          s.message = '复核已完成，正在准备下一轮。';
          s.pendingSince = at;
          s.delivery = randomUUID();
        }
        return s;
      });
      const saved = this.store.read(tid);
      if (saved?.id !== task.id || (output.decision && saved.status !== 'continuing')) return {};
      return output;
    } catch (error) {
      await this.store.edit(tid, (s) => {
        if (!current(s)) return;
        const why =
          /^(模型额度不足|请先登录|模型连接中断|CLI 或账号|监督模型返回的判断|该模型无法容纳)/.test(
            error?.message,
          )
            ? error.message
            : '复核未完成。可以从这里重试，也可以补充决定。';
        return pause(s, 'paused', why, this.now());
      });
      return {};
    } finally {
      clearTimeout(timeout);
      clearInterval(timer);
    }
  }
}
