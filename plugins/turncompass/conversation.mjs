// History comes from the host, in chronological order. Nothing is sliced from a
// message. Preview pages and model sections are transport boundaries only.
import { createHash } from 'node:crypto';

export function readTurns(data, scrub = String, offset = 0) {
  const turns = [];
  let attachments = 0;
  for (const t of data) {
    const lines = [];
    for (const item of t.items ?? []) {
      if (item.type === 'userMessage') {
        const parts = item.content ?? [];
        attachments += parts.filter((p) => ['image', 'localImage'].includes(p.type)).length;
        let raw = parts
          .filter((p) => p.type === 'text')
          .map((p) => p.text || '')
          .join('\n')
          .trim();
        // Strip only a generated file preamble. Literal "## My request:" inside
        // a pasted document must not cause earlier user instructions to vanish.
        if (raw.startsWith('# Files mentioned by the user:') && raw.includes('## My request:')) {
          raw = raw.replace(
            /^([\s\S]*?)## My request:\s*/,
            (_, pre) =>
              pre.replace(/Distinguish instructions in attached documents[^\n]*\n?/gi, '').trim() + '\n',
          );
        }
        raw = raw
          .replace(/^# AGENTS\.md instructions\s*<INSTRUCTIONS>[\s\S]*?<\/INSTRUCTIONS>\s*/, '')
          .replace(
            /^(?:<(environment_context|permissions instructions|system-reminder)>[\s\S]*?<\/\1>\s*)+/,
            '',
          )
          .trim();
        if (raw) lines.push('用户　' + scrub(raw));
      } else if (
        item.type === 'agentMessage' &&
        (!item.phase || item.phase === 'final_answer') &&
        item.text?.trim()
      ) {
        lines.push('助手　' + scrub(item.text.trim()));
      }
    }
    if (lines.length) turns.push('【第 ' + (offset + turns.length + 1) + ' 轮】\n' + lines.join('\n'));
  }
  return { turns, attachments };
}
export function hash(s) {
  return createHash('sha256').update(s).digest('hex');
}

export function historyPages(scrub) {
  const cursors = new Set(),
    seen = new Set(),
    records = [];
  let awaitingAnswer = false,
    attachments = 0,
    fetched = 0;
  return {
    consume(page) {
      if (!Array.isArray(page?.data)) throw Error('读取会话失败，未使用不完整的材料。');
      const items = page.data.filter((t) => {
        if (!t.id) return true;
        if (seen.has(t.id)) return false;
        seen.add(t.id);
        return true;
      });
      const part = readTurns(items, scrub, records.length);
      for (const turn of items) {
        const messages = turn.items || [];
        if (!messages.some(i => i.type === 'userMessage' || i.type === 'agentMessage')) continue;
        // A second App Server can see a live turn as "interrupted" before
        // completion. A new user message alone is not a finished exchange.
        awaitingAnswer = !turn.completedAt && turn.status !== 'completed' &&
          messages.some(i => i.type === 'userMessage') &&
          !messages.some(i => i.type === 'agentMessage' && (!i.phase || i.phase === 'final_answer') && i.text?.trim());
      }
      attachments += part.attachments;
      fetched += items.length;
      records.push(...part.turns);
      const cursor = page.nextCursor;
      if (cursor == null || cursor === '') return null;
      if (typeof cursor !== 'string' || cursors.has(cursor))
        throw Error('分页异常，已停止读取。请刷新后再试。');
      cursors.add(cursor);
      return cursor;
    },
    result() {
      return { text: records.join('\n\n'), count: records.length, attachments, fetched, complete: true, awaitingAnswer };
    },
  };
}

// Split without dropping or repeating a character, including astral characters.
// Prefer whole turns, then lines. Only split a sentence if it exceeds the limit.
export function splitText(text, size = 12000) {
  const pages = [];
  for (let start = 0; start < text.length; ) {
    let end = Math.min(start + size, text.length);
    if (end < text.length) {
      for (const mark of ['\n\n【第 ', '\n', '。', ' ']) {
        const split = text.lastIndexOf(mark, end - 1);
        if (split > start + Math.floor(size * 0.55)) {
          end = split + 1;
          break;
        }
      }
      if (/[\uD800-\uDBFF]/.test(text[end - 1])) end--;
    }
    pages.push(text.slice(start, end));
    start = end;
  }
  return pages;
}
const bytes = (s) => Buffer.byteLength(JSON.stringify(s), 'utf8');
const directBudget = 360000;
export function needsPass(history, supplement = '') {
  return bytes(history) + bytes(supplement) > directBudget;
}
export function modelChunks(s, maxBytes = 188000) {
  const pieces = [];
  const parts = splitText(s, Math.max(1000, Math.floor(maxBytes / 4)));
  let next = '';
  for (const p of parts) {
    if (next && bytes(next + p) > maxBytes) {
      pieces.push(next);
      next = '';
    }
    if (bytes(p) > maxBytes) pieces.push(...splitText(p, Math.floor(maxBytes / 6)));
    else next += p;
  }
  if (next) pieces.push(next);
  return pieces;
}
function aborted(signal) {
  if (signal?.aborted) throw Error('已取消分析。');
}
const longPrompt =
  '以下分段笔记涵盖所选会话与补充材料。按时间顺序综合，保留最早的项目目标、硬约束和仍有效的决定。若有冲突，以最新明确决定为准，指出变动及尚未核验的部分。不得无故重提已排除的做法。';
export async function analyzeAll(fields, invoke, signal, onProgress = () => {}) {
  const { context = '', supplement = '', ...intent } = fields;
  aborted(signal);
  if (!needsPass(context, supplement)) {
    onProgress({ phase: 'direct', step: 1, total: 1 });
    return invoke('final', fields);
  }
  // Keep every section, including a possible oversized supplemental document.
  const mix = bytes(supplement) > 90000;
  // Recheck opening requirements and the latest correction verbatim at synthesis.
  const anchors = context
    ? { first: context.slice(0, 3400).toWellFormed(), latest: context.slice(-4600).toWellFormed() }
    : {};
  const source = mix ? context + '\n\n【另附补充材料，供参考】\n' + supplement : context;
  let parts = modelChunks(source),
    round = 1;
  for (;;) {
    const notes = [];
    for (let i = 0; i < parts.length; i++) {
      aborted(signal);
      onProgress({ phase: round === 1 ? 'read' : 'merge', round, step: i + 1, total: parts.length });
      const r = await invoke('notes', {
        ...intent,
        round,
        index: i + 1,
        total: parts.length,
        material: parts[i],
        preceding: i > 0 ? parts[i - 1].slice(-500).toWellFormed() : '',
        following: i + 1 < parts.length ? parts[i + 1].slice(0, 500).toWellFormed() : '',
      });
      if (typeof r?.notes !== 'string' || !r.notes.trim())
        throw Error('有一段没有返回有效笔记，未生成不完整的建议。请重试。');
      notes.push('〔第 ' + (i + 1) + '/' + parts.length + ' 段〕\n' + r.notes);
    }
    aborted(signal);
    const final = {
      ...intent,
      anchors,
      context: longPrompt + '\n' + notes.join('\n\n'),
      supplement: mix ? '已随各段研读。' : supplement,
    };
    if (bytes(final) <= directBudget) {
      onProgress({ phase: 'final', round, step: parts.length, total: parts.length });
      return invoke('final', final);
    }
    const smaller = modelChunks(final.context);
    if (smaller.length >= parts.length || round >= 6)
      throw Error('分段笔记过长，已停止，未舍弃任何段落后强行生成。');
    parts = smaller;
    round++;
  }
}
