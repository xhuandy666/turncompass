import { randomUUID } from 'node:crypto';
import { scrub } from './codex.mjs';
import { active, ongoing, digest, pause } from './pilot-store.mjs';

export const minute = 60_000;
export function budget(minutes = 0, limit = 0) {
  if (
    !Number.isSafeInteger(minutes) ||
    minutes < 0 ||
    minutes > 5256000 ||
    !Number.isSafeInteger(limit) ||
    limit < 0 ||
    limit > 100000
  )
    throw Error('请设置有效的整数分钟数和接续次数，0 表示不设上限。');
  return { minutes, limit };
}
export function setBudget(s, options, now) {
  const { minutes, limit } = budget(options.minutes, options.limit);
  s.minutes = minutes;
  s.limit = limit;
  s.deadline = minutes ? now + minutes * minute : null;
  s.limitStart = s.count;
  return s;
}

export function view(s) {
  if (!s) return null;
  const {
    id,
    status,
    mode,
    scope,
    model,
    level,
    worker,
    title,
    criteria,
    count,
    limit,
    minutes,
    createdAt,
    deadline,
    finishedAt,
    message,
    rounds,
    objective,
    provisional,
    delivery,
    reviewCount,
    limitStart,
    epoch,
    pausedAt,
  } = s;
  return {
    id,
    status,
    mode,
    scope,
    model,
    level,
    worker,
    title,
    criteria,
    count,
    limit,
    minutes,
    createdAt,
    deadline,
    finishedAt,
    message,
    rounds,
    objective,
    provisional,
    delivery,
    reviewCount,
    limitStart,
    epoch,
    pausedAt,
    active: active(s),
    open: ongoing(s),
  };
}

export function checkedText(value, max = 2000) {
  if (typeof value !== 'string' || value.length > max) throw Error('输入过长，或格式不正确。');
  if (scrub(value).trim() !== value.trim()) throw Error('请先移除输入中疑似敏感的信息。');
  return value.trim();
}

export function bind(s, turn, prompt, model, now) {
  const goal = scrub(prompt).trim();
  if (!goal || goal.length > 32000)
    return pause(s, 'attention', '无法取得完整的文字任务。请在这里补充目标。', now);
  if (s.expected && digest(goal) !== s.expected)
    return pause(s, 'attention', '收到的消息与待发送内容不一致，未自动跟进。请核对。', now);
  if (s.deliveryRound && s.rounds.at(-1)?.at === s.deliveryRound) {
    s.rounds.at(-1).sent = true;
    s.count++;
  } else if (s.goal) {
    // A real user reply starts a new decision interval without erasing the goal.
    s.instructions = [...(s.instructions || []), goal].slice(-8);
    s.epoch = (s.epoch || 0) + 1;
    s.limitStart = s.count;
  } else {
    s.goal = goal;
    s.title = goal.replace(/\s+/g, ' ').slice(0, 140);
  }
  for (const key of [
    'deliveryRound',
    'expected',
    'delivery',
    'pausedAt',
    'finishedAt',
    'lastAnswer',
    'provisional',
    'liveId',
    'liveAttempted',
    'lastCheck',
    'reviewUntil',
    'reviewId',
    'pendingSince',
  ])
    delete s[key];
  s.worker = scrub(model || s.worker).slice(0, 80);
  s.turn = turn;
  s.turnSent = 0;
  s.status = 'running';
  s.message =
    s.mode === 'suggest' ? '正在听取本轮回复，建议只会显示在右侧。' : '执行中，回复结束时将独立复核。';
  return s;
}

export function newTask(options, now) {
  const { model, level, mode, scope, criteria, objective } = options;
  return setBudget(
    {
      format: 2,
      id: randomUUID(),
      status: 'waiting',
      createdAt: now,
      model,
      level,
      mode,
      scope,
      criteria,
      objective,
      rounds: [],
      count: 0,
      reviewCount: 0,
      epoch: 0,
      turnSent: 0,
      message: '请在左侧发送第一条任务。',
    },
    options,
    now,
  );
}
export function reviewInput(s, answer, observations, partial = false) {
  return {
    mode: s.mode,
    partial,
    goal: s.goal,
    objective: s.objective || '',
    criteria: s.criteria || '',
    instructions: s.instructions || [],
    scope: s.scope === 'local' ? '用户明确授权的本地工作' : '仅补充文本或只读核对',
    answer,
    observations,
    previous: s.rounds
      .slice(-6)
      .map(({ decision, reason, next, observations, sent }) => ({
        decision,
        reason,
        next,
        sent,
        observations: observations?.slice(-5),
      })),
  };
}
