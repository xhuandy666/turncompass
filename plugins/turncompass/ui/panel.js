'use strict';
const $ = (id) => document.getElementById(id);
const paths = {
  plus: 'M12 5v14M5 12h14',
  star: 'm12 3 2.9 5.9 6.5.9-4.7 4.6 1.1 6.5-5.8-3.1-5.8 3.1 1.1-6.5-4.7-4.6 6.5-.9Z',
  search: 'M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 0 1 15 0ZM16 16l5 5',
  sliders:
    'M4 6h8m4 0h4M4 12h3m4 0h9M4 18h10m4 0h2M16 6a2 2 0 1 1-4 0 2 2 0 0 1 4 0ZM11 12a2 2 0 1 1-4 0 2 2 0 0 1 4 0ZM18 18a2 2 0 1 1-4 0 2 2 0 0 1 4 0Z',
  help: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM9 9a3 3 0 1 1 4 3c-1 .4-1 1.3-1 2m0 3h.01',
  wand: 'm3 18 12-12 3 3-12 12zM12 9l3 3M6 2v5M3.5 4.5h5m10 10v5M16 17h5M20 2v3m-1.5-1.5h3',
  rewind: 'M3 11a9 9 0 1 1 2 7M3 5v6h6m3-4v5l3 2',
  reset: 'M3 10a9 9 0 1 1 1 7M3 4v6h6',
  expand: 'M4 9V4h5M15 4h5v5M4 15v5h5m6 0h5v-5',
  folder: 'M3 6a2 2 0 0 1 2-2h5l2 3h7a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM3 10h18',
  chat: 'M21 11a9 9 0 0 1-12 8.6l-6 1.7 1.8-5.5A9 9 0 1 1 21 11ZM8 11h.01M12 11h.01M16 11h.01',
  file: 'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Zm0 0v6h6M8 12h8m-8 4h6',
  bolt: 'M14 2 4 14h7l-1 8 10-13h-7Z',
  spark: 'M10 3Q9 11 2 12q7 1 8 9 1-8 8-9-7-1-8-9ZM19 2v6m-3-3h6M19 16v5m-2.5-2.5h5',
  compass: 'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0ZM16 8l-3 6-5 2 2-5z',
  arrow: 'M4 12h16m-6-6 6 6-6 6',
  copy: 'M11 8h8q2 0 2 2v9q0 2-2 2h-9q-2 0-2-2v-9q0-2 3-2ZM5 16q-2 0-2-2V5q0-2 2-2h9q2 0 2 2',
  download: 'M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4',
  close: 'M6 6l12 12M6 18 18 6',
  trash: 'M3 6h18M6 6l1 15h10l1-15M10 10v7m4-7v7M9 6V3h6v3',
};
Object.assign(paths, {
  left: 'M20 12H4m6-6-6 6 6 6',
  down: 'm6 9 6 6 6-6',
  compass: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM16 8l-2.7 5.3-5.3 2.7 2.7-5.3z',
  list: 'M8 6h12M8 12h12M8 18h12M4 6h.1M4 12h.1M4 18h.1',
  history: paths.rewind,
  settings: paths.sliders,
  insert: 'M4 5h9M4 10h6M4 15h4m11-7v7H11l4-4m0 8-4-4',
  refresh: 'M4 10a8 8 0 0 1 14-4l2 3m0-5v5h-5m5 5a8 8 0 0 1-14 4l-2-3m0 5v-5h5',
  lock: 'M7 10V7a5 5 0 0 1 10 0v3M6 10h12a1 1 0 0 1 1 1v9H5v-9a1 1 0 0 1 1-1M12 14v2',
});

Object.assign(paths, {
  info: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM12 11v6M12 7.3v.4',
  new: 'M12 5H6a3 3 0 0 0-3 3v10a3 3 0 0 0 3 3h10a3 3 0 0 0 3-3v-6M10 14l.5-3L19 2.5a1.8 1.8 0 0 1 2.5 2.6L13 13.5Z',
  attach: 'M15 7 7 15a2.5 2.5 0 0 0 3.5 3.5L20 9A4.4 4.4 0 0 0 14 2.7L4 12.6a6.1 6.1 0 0 0 8.7 8.5l8-8',
  chats:
    'M20.5 11c0 4.1-4 7.6-8.7 7.6a13 13 0 0 1-2.9-.34L4 20l1.3-4C3.8 14.7 3 13 3 11c0-4.3 3.9-7.7 8.8-7.7s8.7 3.4 8.7 7.7Z M7.9 11H8m3.8 0h.1m3.8 0h.1',
  right: 'm9 5 7 7-7 7',
});
function icon(k) {
  return (
    '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linejoin="round" stroke-linecap="round"><path d="' +
    paths[k] +
    '"/></svg>'
  );
}
document.querySelectorAll('[data-i]').forEach((e) => (e.outerHTML = icon(e.dataset.i)));
// Keep the compass markings static, animate the needle independently.
for (let n = 0; n < 60; n++) {
  const mark = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  mark.setAttribute('transform', 'rotate(' + 6 * n + ' 100 100)');
  mark.setAttribute('d', 'M100 18v' + (n % 5 === 0 ? 9 : 4));
  if (n % 5 === 0) mark.classList.add('major');
  $('dialMarks').append(mark);
}
const { desktop, native, call } = TurnCompassBridge;
const narrow = window.matchMedia('(max-width:819px)');
const el = (parent, tag, text = '', cls = '') => {
  const e = document.createElement(tag);
  e.textContent = text;
  if (cls) e.className = cls;
  parent.append(e);
  return e;
};
const question = $('dialog');
let prefs = {},
  levels = {},
  models = [],
  tid = '',
  source = null,
  record = null,
  pilotUI = null,
  job = null;
let loadingContext = false,
  modified = false,
  goalTouched = false,
  view = 'input',
  timer,
  toastTime,
  saveTimer,
  request = 0,
  lastSent = '',
  filledWithTab = false,
  skipTab = false,
  lastInput = '',
  storing = false,
  alreadyInit = false,
  freshForm = true,
  refreshTimer;
const fmt = (t) =>
  new Date(t).toLocaleString('zh-CN', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
function button(parent, text, run, cls = 'secondary') {
  const b = el(parent, 'button', text, cls);
  b.onclick = run;
  return b;
}
function tiny(parent, i, label, run) {
  const b = button(parent, '', run, 'square');
  b.title = label;
  b.setAttribute('aria-label', label);
  b.innerHTML = icon(i);
  return b;
}
function toast(msg) {
  clearTimeout(toastTime);
  $('toast').textContent = msg?.message || String(msg);
  $('toast').hidden = false;
  toastTime = setTimeout(() => ($('toast').hidden = true), 4600);
}
function warn(text = '') {
  $('contextWarning').textContent = text;
  $('contextWarning').hidden = !text;
}
const closeDialog = () => question.close();
$('dismiss').onclick = closeDialog;
function modal(title, wide = false) {
  hideHelp();
  $('dlgTitle').textContent = title;
  question.classList.toggle('wide', wide);
  $('content').replaceChildren();
  $('actions').replaceChildren();
  if (!question.open) question.showModal();
  $('content').scrollTop = 0;
  return $('content');
}
function ok(title, cb, cls = 'primary') {
  return button(
    $('actions'),
    title,
    async () => {
      closeDialog();
      await cb();
    },
    cls,
  );
}
function dismiss(s = '取消') {
  return button($('actions'), s, closeDialog);
}
function confirmBox(title, text, label, cb, danger = false) {
  el(modal(title), 'p', text);
  dismiss();
  ok(label, cb, danger ? 'primary danger' : 'primary');
}
function noJob() {
  if (job || storing) {
    toast('分析仍在运行，请等待或先停止。');
    return false;
  }
  return true;
}
// These are explanations only. Model and task choices are always the user's.
let activeHelp = null,
  opening,
  closing,
  pinned = false,
  lastClosed = -Infinity,
  pointerStart = false;
function hideHelp() {
  clearTimeout(opening);
  clearTimeout(closing);
  pinned = false;
  if (!activeHelp) return;
  activeHelp.tip.hidden = true;
  activeHelp.tip.classList.remove('show', 'instant');
  activeHelp.trigger.setAttribute('aria-expanded', 'false');
  activeHelp = null;
  lastClosed = performance.now();
}
function placeHelp() {
  if (!activeHelp) return;
  const { trigger, tip } = activeHelp;
  const box = trigger.getBoundingClientRect(),
    w = tip.offsetWidth,
    h = tip.offsetHeight;
  const center = box.left + box.width / 2;
  const left = Math.max(10, Math.min(innerWidth - w - 10, center - 42));
  const above = box.top > h + 12 || box.top > innerHeight - box.bottom;
  const y = above ? box.top - h - 5 : box.bottom + 5;
  tip.style.left = left + 'px';
  tip.style.top = Math.max(8, Math.min(innerHeight - h - 8, y)) + 'px';
  tip.style.setProperty('--origin', center - left + 'px ' + (above ? 'bottom' : 'top'));
}
function displayHelp(entry, instant = false) {
  clearTimeout(opening);
  clearTimeout(closing);
  if (activeHelp === entry) return;
  hideHelp();
  activeHelp = entry;
  const { key, tip, trigger } = entry;
  trigger.setAttribute('aria-expanded', 'true');
  tip
    .querySelectorAll('dt')
    .forEach((dt) => dt.classList.toggle('picked', dt.textContent === $(key).value));
  tip.classList.toggle('instant', instant);
  tip.hidden = false;
  placeHelp();
  tip.classList.add('show');
}
function deferHide() {
  clearTimeout(opening);
  clearTimeout(closing);
  if (!pinned) closing = setTimeout(hideHelp, 125);
}
for (const key of ['scope', 'pref']) {
  const trigger = $(key + 'Help'),
    tip = $(key + 'Tip'),
    entry = { key, tip, trigger };
  trigger.addEventListener('pointerenter', (e) => {
    if (e.pointerType === 'touch' || !window.matchMedia('(hover:hover) and (pointer:fine)').matches)
      return;
    clearTimeout(closing);
    clearTimeout(opening);
    if (activeHelp || performance.now() - lastClosed < 550) displayHelp(entry, true);
    else opening = setTimeout(() => displayHelp(entry), 340);
  });
  trigger.addEventListener('pointerleave', deferHide);
  trigger.addEventListener('focus', () => {
    if (!pointerStart) displayHelp(entry, true);
  });
  trigger.addEventListener('blur', () => {
    if (activeHelp === entry) hideHelp();
  });
  trigger.addEventListener('click', () => {
    if (pinned && activeHelp === entry) {
      hideHelp();
      return;
    }
    displayHelp(entry, true);
    pinned = true;
  });
  tip.addEventListener('pointerenter', () => clearTimeout(closing));
  tip.addEventListener('pointerleave', deferHide);
}
document.addEventListener(
  'pointerdown',
  (e) => {
    document.documentElement.classList.remove('keys');
    pointerStart = true;
    if (activeHelp && !activeHelp.trigger.contains(e.target) && !activeHelp.tip.contains(e.target))
      hideHelp();
  },
  true,
);
for (const type of ['pointerup', 'pointercancel'])
  document.addEventListener(type, () => (pointerStart = false), true);
document.addEventListener(
  'keydown',
  (e) => {
    pointerStart = false;
    document.documentElement.classList.add('keys');
    if (e.key === 'Escape' && activeHelp) {
      e.preventDefault();
      hideHelp();
    }
  },
  true,
);
window.addEventListener('resize', placeHelp);
window.addEventListener(
  'scroll',
  (e) => {
    if (activeHelp && !activeHelp.tip.contains(e.target instanceof Node ? e.target : null)) hideHelp();
  },
  true,
);
window.addEventListener('blur', hideHelp);
function scope() {
  const snapshot = $('include').checked && source?.chars ? source.snapshot : '';
  const supplement = $('supplement').value.trim();
  return {
    goal: $('goal').value.trim(),
    scope: $('scope').value,
    preference: $('pref').value,
    snapshot,
    supplement,
    model: $('model').value,
    level: $('level').value,
  };
}
function activeContext() {
  const isMain = tid && tid === source?.id;
  const title = source?.title || (tid ? '获取本会话' : '选择会话');
  $('ctxTitle').textContent = loadingContext ? '正在读取全部问答…' : title;
  $('ctxTitle').title = title;
  const detail = source?.chars
    ? [
        isMain ? '本会话' : '所选会话',
        source.edited ? '已编辑' : '全部 ' + source.count + ' 轮',
        !$('include').checked ? '已停用' : source.awaitingAnswer ? '末轮待回复' : '点开预览',
      ].join(' · ')
    : source
      ? source.edited
        ? '本次副本已清空'
        : '暂无已保存的问答，点此重新获取'
      : tid
        ? '载入后可留空，直接生成下一步'
        : '使用 Codex 中的完整问答';
  $('ctxInfo').textContent = loadingContext ? '保留早期决定和最新进展' : detail;
  $('contextHead').disabled = loadingContext;
  $('otherThread').hidden = !tid || !!source?.chars;
  $('otherThread').disabled = loadingContext;
  if (!tid || source?.chars) $('contextHead').setAttribute('aria-haspopup', 'dialog');
  else $('contextHead').removeAttribute('aria-haspopup');
  $('include').disabled = loadingContext || !source?.chars;
  $('include').parentElement.hidden = !source?.chars;
}
function loadConversation(meta, include = true) {
  source = meta;
  $('include').checked = !!meta?.chars && include;
  render();
}
// Auto-load is a preference for opening a panel, not a freshness setting.
// Explicitly loaded current threads stay live too. Edited copies, other
// threads and opted-out snapshots are deliberately pinned.
function followsCurrent() {
  return (
    !!tid &&
    !desktop &&
    (source
      ? source.id === tid && !source.edited && (!source.chars || $('include').checked)
      : freshForm && !!prefs.auto)
  );
}
// A new composer can acquire its first thread id after the sidebar opens.
// Resolve only a missing binding. Never jump from a known id to another chat.
let pendingBinding = null;
async function recoverBinding() {
  if (desktop || tid) return tid;
  pendingBinding ??= call('init')
    .then((v) => {
      if (!tid && v.threadId) {
        tid = v.threadId;
        render();
      }
      return tid;
    })
    .catch(() => '')
    .finally(() => {
      pendingBinding = null;
    });
  return pendingBinding;
}
function refreshOnReturn() {
  clearTimeout(refreshTimer);
  refreshTimer = setTimeout(async () => {
    if (
      document.hidden ||
      pilotUI?.mode() === 'auto' ||
      $('main').hidden ||
      question.open ||
      job ||
      storing ||
      loadingContext ||
      $('form').hidden ||
      !$('pilot').hidden
    )
      return;
    if (!tid) await recoverBinding();
    if (
      document.hidden ||
      question.open ||
      job ||
      storing ||
      loadingContext ||
      $('form').hidden ||
      !$('pilot').hidden ||
      !followsCurrent()
    )
      return;
    readCurrent(tid, true, true);
  }, 100);
}
window.addEventListener('focus', refreshOnReturn);
document.addEventListener('visibilitychange', refreshOnReturn);
async function readCurrent(id = '', keep = false, quiet = false) {
  clearTimeout(refreshTimer);
  const ticket = ++request;
  if (!quiet) {
    loadingContext = true;
    warn();
    render();
  }
  const chosen = id || tid;
  const previous = source;
  const prevOn = !source?.chars || $('include').checked;
  try {
    if (!chosen) throw Error('没有绑定本会话。请手动选择。');
    const data = await call(chosen === tid ? 'current' : 'select', { id: chosen });
    if (ticket !== request) return false;
    if (
      quiet &&
      (previous !== source ||
        !followsCurrent() ||
        question.open ||
        job ||
        storing ||
        $('form').hidden ||
        !$('pilot').hidden)
    )
      return false;
    if (chosen === tid && data.id === tid && (data.waiting || (data.complete && !data.chars))) {
      if (previous?.chars && previous.id === tid)
        throw Error('当前问答暂时不可用，未使用旧记录生成。请稍后重试。');
      if (previous?.chars) throw Error('当前会话暂时没有可读取的消息。');
      loadConversation({ id: tid, waiting: true, chars: 0 });
      return true;
    }
    if (data.id !== chosen || !data.complete || !data.snapshot) throw Error('未能确认完整会话，请刷新。');
    loadConversation(data, keep ? prevOn : true);
    return true;
  } catch (e) {
    if (ticket !== request || quiet) return false;
    warn(
      (e.message || '未能载入会话。') +
        (source?.chars ? ' 已保留先前载入的会话。' : ' 可手动选择或仅输入任务。'),
    );
    return false;
  } finally {
    if (!quiet && ticket === request) {
      loadingContext = false;
      render();
    }
  }
}
function replaceCtx(fn) {
  if (source?.edited)
    confirmBox(
      '更新会话记录？',
      '将重新读取所选会话，替换你编辑过的会话文本。补充材料会保留。',
      '重新读取',
      fn,
    );
  else return fn();
}
function choice(parent, title, hint, i, cb) {
  const buttonEl = button(parent, '', cb, 'option');
  const sym = el(buttonEl, 'span');
  sym.innerHTML = icon(i);
  const names = el(buttonEl, 'span', '', 'pick');
  el(names, 'b', title);
  el(names, 'span', hint);
  buttonEl.title = hint;
  return buttonEl;
}
$('otherThread').onclick = () => replaceCtx(pickThread);
$('contextHead').onclick = async () => {
  if (!tid && !desktop) await recoverBinding();
  if (!source?.chars) return replaceCtx(() => (tid ? readCurrent() : pickThread()));
  if (followsCurrent() && !(await readCurrent(tid, true))) return;
  if (source?.chars && !question.open) return preview();
};
$('include').onchange = () => {
  render();
  refreshOnReturn();
};
async function preview() {
  const b = modal('会话记录', true);
  el(b, 'p', source.title || '所选会话');
  const summary = el(b, 'p', '', 'hint');
  const nav = el(b, 'div', '', 'pageNav row');
  const prev = button(nav, '上一页', () => page(current - 1), 'link');
  const select = el(nav, 'select');
  select.setAttribute('aria-label', '预览页码');
  const next = button(nav, '下一页', () => page(current + 1), 'link');
  const box = el(b, 'textarea', '', 'large');
  box.setAttribute('aria-label', '查看或编辑会话文本');
  box.spellcheck = false;
  box.placeholder = '正在读取…';
  const foot = el(b, 'p', '', 'hint');
  const inline = el(b, 'div', '', 'row pageNav');
  const refresh = button(
    inline,
    '刷新',
    () => {
      closeDialog();
      replaceCtx(() => readCurrent(source.id, true));
    },
    'link',
  );
  const other = button(inline, '换一条会话', pickThread, 'link');
  const primary = button(
    inline,
    '获取本会话',
    () => {
      closeDialog();
      replaceCtx(() => readCurrent());
    },
    'link',
  );
  let current = 0,
    original = '',
    busy = false;
  function buttons() {
    const changed = box.value !== original;
    prev.disabled = current === 0 || busy || changed;
    next.disabled = current >= source.pages - 1 || busy || changed;
    select.disabled = busy || changed;
    refresh.disabled = other.disabled = primary.disabled = busy || changed;
    primary.hidden = !tid || source.id === tid;
    done.disabled = busy;
    done.textContent = changed ? '保存修改' : '完成';
    reset.hidden = !changed;
    foot.textContent = changed
      ? '仅修改本次分析使用的副本。保存后可继续翻页。'
      : '可删改本页中的敏感内容，不会修改原对话。';
  }
  async function page(i) {
    if (busy || i < 0 || i >= source.pages) return;
    const local = source;
    busy = true;
    box.disabled = true;
    summary.textContent =
      (local.edited ? '已编辑 · ' : '') +
      local.count +
      ' 轮 · ' +
      local.chars.toLocaleString('zh-CN') +
      ' 字 · 只含提问和最终答复' +
      (local.awaitingAnswer ? ' · 末轮还没有最终回复' : '') +
      (local.attachments ? '，附件原件需另行提供' : '');
    nav.hidden = local.pages < 2;
    select.replaceChildren();
    for (let k = 0; k < local.pages; k++)
      select.add(new Option('第 ' + (k + 1) + ' / ' + local.pages + ' 页', k));
    current = i;
    select.value = String(i);
    buttons();
    try {
      const result = await call('preview', { snapshot: local.snapshot, index: i });
      if (!question.open || !box.isConnected || source !== local) return;
      box.value = original = result.text;
      box.scrollTop = 0;
      box.disabled = false;
    } catch (e) {
      box.value = original = '';
      box.placeholder = e.message;
    } finally {
      busy = false;
      buttons();
    }
  }
  const reset = button(
    $('actions'),
    '还原本页',
    () => {
      box.value = original;
      buttons();
    },
    'secondary',
  );
  const done = button(
    $('actions'),
    '完成',
    async () => {
      if (box.value === original) {
        closeDialog();
        return;
      }
      busy = true;
      buttons();
      box.disabled = true;
      try {
        const edited = await call('revise', {
          snapshot: source.snapshot,
          index: current,
          text: box.value,
        });
        loadConversation(edited, $('include').checked);
        busy = false;
        modified = true;
        if (!edited.chars) {
          closeDialog();
          return;
        }
        await page(Math.min(current, edited.pages - 1));
      } catch (e) {
        busy = false;
        buttons();
        box.disabled = false;
        foot.textContent = e.message;
      }
    },
    'primary',
  );
  select.onchange = () => page(Number(select.value));
  box.oninput = buttons;
  await page(0);
}
function show(name, scroll = true) {
  view = name;
  const compact = narrow.matches;
  $('form').hidden = compact && name !== 'input';
  $('out').hidden = compact && name === 'input';
  $('empty').hidden = !!record || !!job;
  $('running').hidden = !job;
  $('answer').hidden = !record || !!job;
  $('backInput').hidden = !compact || name !== 'output' || !!job;
  $('backResult').hidden = !compact || name !== 'input' || !record;
  $('history').disabled = $('settings').disabled = $('new').disabled = !!job;
  $('form').inert = !!job;
  if (scroll) {
    window.scrollTo(0, 0);
    $('form').scrollTop = $('out').scrollTop = 0;
  }
  render();
}
narrow.addEventListener('change', () => show(view, false));
function render() {
  activeContext();
  const x = scope(),
    n = $('goal').value.length;
  $('nGoal').hidden = n < 4500;
  $('nGoal').textContent = n + ' / 5000';
  $('generate').disabled =
    !!job || loadingContext || !x.model || !x.level || storing || x.supplement.length > 100000;
  $('editExtra').hidden = !$('supplement').value;
  $('privacyText').textContent = followsCurrent()
    ? '生成前同步本会话全部问答，使用你的 Codex 额度'
    : x.snapshot
      ? '所选问答将交给模型，使用你的 Codex 额度'
      : '仅分析本次输入，使用你的 Codex 额度';
  const materials = !!(x.snapshot || x.supplement);
  $('goalLabel').textContent = materials ? '接下来想做什么？' : '想让 Codex 做什么？';
  $('goal').placeholder = x.snapshot
    ? '写下目标或卡点。留空时会复盘对话，找出遗漏和下一步。'
    : x.supplement
      ? '描述目标，或留空让模型根据材料建议下一步。'
      : '例如「给笔记加一个离线搜索功能，先出方案。」';
  $('generateText').textContent = !x.goal && materials ? '生成下一步' : '生成提示词';
  $('materialCount').textContent = x.supplement
    ? x.supplement.length.toLocaleString('zh-CN') + ' 字'
    : '可选';
  const label = models.find((m) => m.id === x.model)?.label || x.model;
  const custom = [x.scope !== '按需判断' && x.scope, x.preference !== '平衡' && x.preference].filter(
    Boolean,
  );
  $('optionsSummary').textContent = [
    [label, levels[x.level]].filter(Boolean).join(' · '),
    custom.join(' · '),
  ]
    .filter(Boolean)
    .join('\n');
  const multi =
    (x.snapshot ? source.bytes : 2) + new TextEncoder().encode(JSON.stringify(x.supplement)).length >
    360000;
  const cost = multi
    ? '材料较长，将分段研读全部内容后汇总，需要多次模型调用。'
    : ['ultra', 'persistent', 'max'].includes(x.level)
      ? levels[x.level] + ' 可能消耗较多时间和额度。'
      : '';
  $('costHint').textContent = cost;
  $('costHint').hidden = !cost;
  pilotUI?.sync();
  $('history').disabled = $('new').disabled = !!job || !!pilotUI?.current();
  if (!record) return;
  const txt = $('prompt').value;
  $('pilotFromPlan').hidden = desktop || !tid || !txt.trim();
  $('pilotFromPlan').disabled = storing || !!job;
  $('stale').hidden = lastInput === JSON.stringify(x);
  $('apply').disabled = !txt.trim() || storing || (!desktop && !TurnCompassBridge.supportsDraft());
  $('apply').title = $('apply').disabled
    ? '当前客户端不支持安全预填，请复制。'
    : '填入草稿，保留原有内容，不自动发送';
  $('freshDraft').hidden = desktop || !!pilotUI?.current() || !TurnCompassBridge.supportsDraft();
  $('copy').disabled = $('export').disabled = !txt.trim();
  $('reset').hidden = txt === record.result.prompt;
  $('star').setAttribute('aria-pressed', String(!!record.favorite));
  const filled = !!txt && lastSent === txt;
  $('apply').dataset.filled = String(filled);
  if (filled) $('apply').title = '已填入。再次追加前会先确认。';
  $('draftName').textContent = desktop ? '带到 Codex 新草稿' : filled ? '已填入当前草稿' : '填入当前草稿';
  updateShortcut();
}
// A plain Tab can accept the focused suggestion once. No host-level key listener.
function canAccept() {
  return (
    !desktop &&
    record &&
    !job &&
    !storing &&
    !question.open &&
    document.activeElement === $('prompt') &&
    !$('answer').hidden &&
    !$('apply').disabled &&
    $('stale').hidden &&
    !skipTab &&
    $('prompt').value !== lastSent &&
    TurnCompassBridge.supportsDraft()
  );
}
function updateShortcut() {
  const ready = canAccept();
  $('tabKey').hidden = !ready;
  if (ready) $('apply').setAttribute('aria-keyshortcuts', 'Tab');
  else $('apply').removeAttribute('aria-keyshortcuts');
  $('sendHint').textContent = desktop
    ? '新建会话，不自动发送'
    : !TurnCompassBridge.supportsDraft()
      ? '请手动复制后粘贴'
      : filledWithTab && lastSent && lastSent === $('prompt').value
        ? '已按 Tab 填入，未发送'
        : ready
          ? 'Tab 填入 · Esc 跳过'
          : '追加到草稿，不自动发送';
}
$('backInput').onclick = () => {
  show('input');
  refreshOnReturn();
};
$('backResult').onclick = () => show('output');
function compose() {
  pilotUI?.leave();

  render();
}

$('analysisOptions').ontoggle = hideHelp;
$('goal').oninput = () => {
  goalTouched = true;
  render();
};
$('supplement').oninput = () => {
  modified = true;
  if ($('supplement').value.length > 100000)
    warn('补充材料超过 100,000 字，请先精简。会话历史不占用这部分空间。');
  else if ($('contextWarning').textContent.startsWith('补充材料超过')) warn();
  render();
};
async function pickThread() {
  const b = modal('选择 Codex 会话'),
    q = el(b, 'input', '', 'search');
  q.placeholder = '搜索标题或项目名';
  q.type = 'search';
  q.autocomplete = 'off';
  const hint = el(b, 'p', '正在读取最近的会话标题…', 'hint'),
    out = el(b, 'div', '', 'list');
  const rows = [];
  let cursor = '';
  dismiss();
  q.focus();
  function draw() {
    out.replaceChildren();
    const term = q.value.trim().toLowerCase();
    rows
      .filter((s) => (s.title + ' ' + s.project).toLowerCase().includes(term))
      .forEach((s) => {
        const row = button(
          out,
          '',
          () => {
            closeDialog();
            replaceCtx(() => readCurrent(s.id));
          },
          'pick',
        );
        el(row, 'b', s.title);
        el(
          row,
          'span',
          [s.id === tid ? '当前会话' : '', s.project, fmt(s.time * 1000)].filter(Boolean).join(' · '),
        );
        row.title = s.title;
      });
    if (!out.children.length) el(out, 'p', '暂无匹配。');
    if (cursor) button(out, '加载更多', fetchNext, 'link');
  }
  async function fetchNext() {
    out.inert = true;
    try {
      const r = await call('list', { cursor });
      cursor = r.cursor;
      rows.push(...r.items);
      hint.textContent = '已载入 ' + rows.length + ' 条标题。选中后读取全部问答。';
      draw();
    } catch (e) {
      hint.textContent = e.message;
    } finally {
      out.inert = false;
    }
  }
  q.oninput = draw;
  await fetchNext();
}
async function appendMaterial(text) {
  if (!text) return;
  const prev = $('supplement').value;
  const t = [prev.trim(), text].filter(Boolean).join('\n\n');
  if (t.length > 100000) {
    toast('补充材料最多 100,000 字，本次没有追加。');
    return;
  }
  const r = await call('clean', { goal: '', supplement: t });
  if ($('supplement').value !== prev) {
    toast('输入已变化，请重新添加文档。');
    return;
  }
  $('materials').open = true;
  $('supplement').value = r.supplement;
  $('supplement').scrollTop = $('supplement').scrollHeight;
  $('supplement').dispatchEvent(new Event('input'));
  toast('已加入补充材料，会话内容保持不变。');
}
async function folder() {
  if (desktop) return appendMaterial(await native('folder'));
  const b = modal('项目摘要', true);
  el(b, 'p', '来自面板所在会话的项目，包含根目录说明节选、Git 分支和最近提交。');
  if (source?.id && source.id !== tid) el(b, 'p', '所选会话与当前面板不同，请核对项目。', 'warn');
  const box = el(b, 'textarea', '', 'large');
  box.readOnly = true;
  box.placeholder = '正在读取…';
  dismiss();
  try {
    const { text } = await call('project');
    if (!question.open || !box.isConnected) return;
    box.readOnly = false;
    box.value = text;
    ok('加入补充材料', () => appendMaterial(box.value.trim()));
  } catch (e) {
    box.remove();
    el(b, 'p', e.message, 'warn');
  }
}
$('attach').onclick = () => {
  const b = modal('添加补充材料');
  choice(b, '添加文档', '导入 TXT、Markdown、JSON 等文本文件。', 'file', async () => {
    closeDialog();
    if (desktop) await appendMaterial(await native('file'));
    else $('upload').click();
  });
  if (tid || desktop)
    choice(
      b,
      '添加项目摘要',
      desktop ? '选择项目目录，导入说明与 Git 摘要。' : '预览本会话的项目说明和 Git 摘要。',
      'folder',
      () => {
        closeDialog();
        folder();
      },
    );
  dismiss();
};
$('upload').onchange = async (e) => {
  const f = e.target.files[0];
  e.target.value = '';
  if (!f) return;
  if (!/\.(md|txt|csv|json|log|rst|ya?ml)$/i.test(f.name) || f.size > 400000) {
    toast('请使用 100,000 字以内的 UTF-8 文本文件。');
    return;
  }
  let s;
  try {
    s = new TextDecoder('utf-8', { fatal: true }).decode(await f.arrayBuffer());
  } catch {
    toast('请先转换为 UTF-8 文本。');
    return;
  }
  if (s.includes('\0') || !s.trim()) {
    toast('仅支持非空文本。');
    return;
  }
  await appendMaterial('文档 · ' + f.name + '\n' + s);
};
function populateLevels(desired = '') {
  const model = models.find((x) => x.id === $('model').value);
  $('level').replaceChildren();
  if (!model) return;
  for (const e of model.levels) $('level').add(new Option(levels[e], e));
  $('level').value = model.levels.includes(desired)
    ? desired
    : model.levels.includes(model.defaultLevel)
      ? model.defaultLevel
      : model.levels[0];
}
function useModel(id, effort) {
  $('model').value = models.find((x) => x.id === id)?.id || models[0]?.id || '';
  populateLevels(effort);
}
$('model').onchange = () => {
  populateLevels($('level').value);
  render();
};
for (const k of ['level', 'scope', 'pref']) $(k).onchange = render;
function selectDefaults() {
  useModel(prefs.model, prefs.level);
  $('scope').value = '按需判断';
  $('pref').value = prefs.preference;
}
async function clearForm() {
  ++request;
  freshForm = true;
  loadingContext = false;
  warn();
  record = null;
  lastInput = '';
  lastSent = '';
  goalTouched = false;
  modified = false;
  $('goal').value = $('prompt').value = $('supplement').value = '';
  selectDefaults();
  loadConversation(null);
  $('materials').open = $('analysisOptions').open = false;
  compose();
  show('input');
  if (desktop) {
    await native('resetWorkspace');
    $('goal').focus();
  }
  if (tid && prefs.auto) await readCurrent();
}
$('new').onclick = () => {
  if (!noJob()) return;
  if (modified || goalTouched || (record && !record.saved))
    confirmBox('新建分析？', '未保存的目标、补充材料和编辑将被替换。', '新建', clearForm);
  else clearForm();
};
function describe(r) {
  const o = r.result;
  $('recommended').textContent = o.model;
  $('effort').textContent = o.effort;
  $('reason').textContent = o.reason;
  $('analysisLabel').textContent = r.legacy
    ? '历史记录'
    : '分析用 ' +
      (models.find((m) => m.id === r.model)?.label || r.model) +
      ' · ' +
      (levels[r.level] || r.level);
  $('prompt').value = r.edited ?? o.prompt;
  $('prompt').scrollTop = 0;
  lastSent = '';
  filledWithTab = false;
  skipTab = false;
  lastInput = JSON.stringify(scope());
  goalTouched = false;
  modified = false;
  show('output');
}
function fillInput(r) {
  const x = r.input;
  // Reopening a saved result must not silently substitute the current
  // conversation for an expired preview or an intentionally blank input.
  freshForm = false;
  warn();
  $('goal').value = x.goal || '';
  $('supplement').value = x.supplement ?? x.context ?? '';
  $('scope').value = x.scope === '自动判断' ? '按需判断' : x.scope;
  $('pref').value = x.preference || '平衡';
  useModel(r.model || prefs.model, r.level || prefs.level);
  loadConversation(r.expired ? null : x.conversation || null);
  if (r.expired) warn('已恢复指令和补充材料。原会话文本未长期保存，重新分析前请再次获取会话。');
  if (desktop) native('resetWorkspace').catch(() => {});
  $('materials').open = !!$('supplement').value;
  compose();
}
function resumeRecord(r) {
  if (!noJob()) return;
  ++request;
  loadingContext = false;
  record = { ...r, saved: true };
  fillInput(record);
  describe(record);
}
async function refreshJob() {
  if (!job || job.preparing) return;
  const id = job.id;
  try {
    const s = await call('poll', { id });
    if (s.id !== job?.id) return;
    if (s.status === 'running') {
      job.retries = 0;
      progress(s.progress);
      setTimeout(refreshJob, 1250);
      return;
    }
    finishJob(s);
  } catch (e) {
    if (id !== job?.id) return;
    if (++job.retries <= 3) {
      $('waitHint').textContent = '连接中断，正在重试…';
      setTimeout(refreshJob, 2000);
      return;
    }
    finishJob({ status: 'failed', message: e.message + ' 已保留输入。' });
  }
}
function progress(p = {}) {
  $('stage').textContent =
    p.phase === 'read'
      ? '正在研读第 ' + p.step + ' / ' + p.total + ' 段'
      : p.phase === 'merge'
        ? '正在合并第 ' + p.step + ' / ' + p.total + ' 组笔记'
        : p.phase === 'final'
          ? '正在综合所有分段'
          : '正在分析任务';
}
async function finishJob(status) {
  if (status.status === 'done' && status.record && pilotUI?.mode() === 'suggest') {
    $('stage').textContent = '正在准备后续建议';
    $('stop').disabled = true;
    if (!(await pilotUI.armForDraft())) toast('提示词已生成，半自动跟进未开启。请返回检查。');
  }
  job = null;
  clearInterval(timer);
  $('stop').disabled = false;
  if (status.status !== 'done' || !status.record) {
    show('input');
    warn(status.message || '分析已停止。');
    return;
  }
  record = { ...status.record, saved: prefs.save && !status.warning };
  describe(record);
  // Never steal focus from someone who went back to the chat while waiting.
  if (!desktop && document.hasFocus() && !question.open && TurnCompassBridge.supportsDraft()) {
    $('prompt').focus({ preventScroll: true });
    $('prompt').setSelectionRange(0, 0);
  }
  if (status.warning) toast(status.warning);
}
function track(j) {
  job = { ...j, retries: 0 };
  const label = (models.find((x) => x.id === j.model)?.label || j.model) + ' · ' + levels[j.level];
  function tick() {
    const seconds = Math.max(0, Math.floor((Date.now() - j.started) / 1000));
    const elapsed = [Math.floor(seconds / 60), seconds % 60]
      .map((n) => String(n).padStart(2, '0'))
      .join(':');
    $('timer').textContent = label + ' · ' + elapsed;
  }
  tick();
  clearInterval(timer);
  timer = setInterval(tick, 1000);
  progress(j.progress);
  $('waitHint').textContent =
    j.input?.conversation?.large || (scope().snapshot && source.large)
      ? '逐段检查历史决定、限制和已排除的方案。'
      : '';
  show('running');
  if (!j.preparing) setTimeout(refreshJob, 550);
}
async function start(acceptedPartial = '') {
  if (!noJob() || storing || loadingContext) return;
  if (pilotUI?.mode() === 'auto' || !$('pilot').hidden || $('generate').hidden || $('generate').disabled)
    return;
  const { model, level } = scope();
  const started = Date.now();
  track({ model, level, started, preparing: true });
  const pending = job;
  warn();
  try {
    $('stage').textContent = '正在准备材料';
    if (!tid && !desktop && prefs.auto) {
      await recoverBinding();
      if (job !== pending) return;
    }
    if (followsCurrent()) {
      $('stage').textContent = '正在同步本会话';
      if (!(await readCurrent(tid, true)) || job !== pending) return;
      if (source?.awaitingAnswer && source.snapshot !== acceptedPartial) {
        const snapshot = source.snapshot;
        confirmBox(
          '末轮还没有最终回复',
          '可以等回复完成后再生成，或仅分析目前已保存的问答。',
          '使用已有问答',
          () => start(snapshot),
        );
        return;
      }
    }
    const x = scope();
    if (!x.goal && !x.snapshot && !x.supplement) {
      warn('请描述目标、获取会话或添加补充材料。');
      return;
    }
    if (!x.model || !x.level) return;
    $('stage').textContent = '正在核对输入';
    const safe = await call('clean', { goal: x.goal, supplement: x.supplement });
    if (job !== pending) return;
    if (safe.goal !== x.goal || safe.supplement !== x.supplement) {
      $('goal').value = safe.goal;
      if (safe.supplement !== x.supplement) $('materials').open = true;
      $('supplement').value = safe.supplement;
      warn('已隐藏疑似敏感信息，请检查后再次点击分析。');
      return;
    }
    if (prefs.model !== x.model || prefs.level !== x.level || prefs.preference !== x.preference) {
      const saved = await call('preferences', {
        model: x.model,
        level: x.level,
        preference: x.preference,
      });
      if (job !== pending) return;
      prefs = saved;
    }
    $('stage').textContent = '正在分析任务';
    const next = await call('start', x);
    if (job !== pending) {
      await call('cancel', { id: next.id }).catch(() => {});
      return;
    }
    track({ ...next, started });
  } catch (e) {
    if (job === pending) warn(e.message || '无法开始分析。');
  } finally {
    if (job === pending) {
      job = null;
      clearInterval(timer);
      show('input', false);
    }
  }
}
$('generate').onclick = () => start();
$('stop').onclick = async () => {
  if (!job) return;
  if (job.preparing) {
    ++request;
    loadingContext = false;
    job = null;
    clearInterval(timer);
    show('input');
    return;
  }
  $('stop').disabled = true;
  try {
    const r = await call('cancel', { id: job.id });
    if (job?.id === r.id) finishJob(r);
  } catch (e) {
    toast(e);
    $('stop').disabled = false;
  }
};
function edit(id) {
  const field = $(id),
    b = modal(id === 'prompt' ? '编辑执行 Prompt' : '编辑补充材料', true);
  const box = el(b, 'textarea', '', 'large');
  box.value = field.value;
  if (field.maxLength > 0) box.maxLength = field.maxLength;
  box.spellcheck = false;
  dismiss();
  ok('应用', () => {
    if (field.value === box.value) return;
    field.value = box.value;
    field.dispatchEvent(new Event('input'));
  });
  box.focus();
}
$('editExtra').onclick = () => edit('supplement');
$('expand').onclick = () => edit('prompt');
function saveEdit() {
  if (!record) return;
  record.edited = $('prompt').value;
  render();
  clearTimeout(saveTimer);
  const ptr = record;
  if (ptr.saved)
    saveTimer = setTimeout(() => call('edit', { id: ptr.id, edited: ptr.edited }).catch(toast), 275);
}
$('prompt').oninput = saveEdit;
$('reset').onclick = () =>
  confirmBox('还原生成的指令？', '手工修改会被原始生成内容替换。', '还原', () => {
    $('prompt').value = record.result.prompt;
    saveEdit();
  });
$('star').onclick = async () => {
  const r = record;
  if (!r) return;
  const a = await call('edit', { id: r.id, favorite: !r.favorite, edited: $('prompt').value });
  r.saved = true;
  r.favorite = a.favorite;
  render();
  toast(a.favorite ? '已收藏到本机' : '已取消收藏');
};
function executeWithChecks(action, repeat = false) {
  if (!record || !noJob() || !$('prompt').value.trim()) return;
  if (!$('stale').hidden)
    confirmBox(
      '使用上一版 Prompt？',
      '输入或分析配置已更改。重新生成才会反映这些更改。',
      '仍使用上一版',
      action,
    );
  else if (repeat && lastSent === $('prompt').value)
    confirmBox('再次追加？', '同一条指令已填入过，重复追加会保留两份内容。', '再次追加', action);
  else action();
}
async function draft(target, fromTab = false) {
  const text = $('prompt').value;
  if (storing) return;
  storing = true;
  render();
  $('freshDraft').disabled = true;
  try {
    await TurnCompassBridge.draft(text, target);
    if (target === 'active') {
      lastSent = text;
      filledWithTab = fromTab;
    }
    toast(target === 'active' ? '已填入当前草稿，未发送。' : '已请求打开新草稿，未发送。');
  } catch (e) {
    toast(e);
  } finally {
    storing = false;
    $('freshDraft').disabled = false;
    render();
  }
}
$('apply').onclick = () => executeWithChecks(() => draft(desktop ? 'new' : 'active'), true);
$('prompt').addEventListener('focus', () => {
  skipTab = false;
  updateShortcut();
});
$('prompt').addEventListener('blur', updateShortcut);
$('prompt').addEventListener('keydown', (e) => {
  if (
    e.defaultPrevented ||
    e.isComposing ||
    e.keyCode === 229 ||
    e.shiftKey ||
    e.ctrlKey ||
    e.altKey ||
    e.metaKey ||
    e.repeat ||
    !canAccept()
  )
    return;
  if (e.key === 'Escape') {
    skipTab = true;
    updateShortcut();
    return;
  }
  if (e.key !== 'Tab') return;
  e.preventDefault();
  e.stopPropagation();
  skipTab = true;
  executeWithChecks(() => draft('active', true), true);
});
$('freshDraft').onclick = () => executeWithChecks(() => draft('new'));
$('copy').onclick = () =>
  executeWithChecks(async () => {
    if (await TurnCompassBridge.copy($('prompt').value)) toast('已复制 Prompt。');
    else {
      $('prompt').focus();
      $('prompt').select();
      toast('已选中正文，按 ⌘C 复制。');
    }
  });
$('export').hidden = !desktop;
$('export').onclick = () =>
  executeWithChecks(async () => {
    if (desktop && (await native('export', { text: $('prompt').value }))) toast('已导出。');
  });
$('details').onclick = () => {
  const b = modal('执行建议'),
    o = record.result;
  el(b, 'h3', o.model + ' · ' + o.effort);
  el(b, 'p', o.reason);
  el(b, 'h3', '当前判断');
  el(b, 'p', o.diagnosis);
  for (const [name, lines] of [
    ['建议顺序', o.steps],
    ['验收要点', o.checks],
  ]) {
    el(b, 'h3', name);
    const a = el(b, 'ol');
    for (const line of lines) el(a, 'li', line);
  }
  el(b, 'h3', '应用建议');
  el(
    b,
    'p',
    o.effort === 'Persistent'
      ? '在模型选择器中选 GPT-6.3 Astra 并打开 ∞。这不会改变本次分析所用的档位。'
      : '填入草稿后，在目标会话选择推荐的模型和档位。工具不会修改你的会话配置。',
  );
  dismiss('知道了');
};
async function historyList() {
  if (!noJob()) return;
  const b = modal(desktop ? '桌面分析记录' : '本会话的分析记录');
  const q = el(b, 'input', '', 'search');
  q.type = 'search';
  q.placeholder = '搜索标题或档位';
  const filter = el(b, 'label', '', 'checkline'),
    star = el(filter, 'input');
  star.type = 'checkbox';
  el(filter, 'span', '仅看收藏');
  const wrap = el(b, 'div', '', 'list');
  el(wrap, 'p', '正在读取…');
  dismiss('关闭');
  const { items } = await call('history');
  function draw() {
    wrap.replaceChildren();
    for (const r of items.filter(
      (r) =>
        (!star.checked || r.favorite) &&
        [r.title, r.model, r.effort].join(' ').toLowerCase().includes(q.value.toLowerCase()),
    )) {
      const row = el(wrap, 'div', '', 'item');
      const open = button(
        row,
        '',
        async () => {
          const data = await call('restore', { id: r.id });
          closeDialog();
          if (goalTouched || modified)
            confirmBox('查看这条记录？', '将替换当前编辑区，请先保留仍需使用的输入。', '继续', () =>
              resumeRecord(data),
            );
          else resumeRecord(data);
        },
        'pick',
      );
      el(open, 'b', (r.favorite ? '★  ' : '') + r.title);
      el(open, 'span', fmt(r.time) + ' · ' + r.effort + (r.legacy ? ' · V2' : ''));
      tiny(row, 'trash', '删除', () =>
        confirmBox(
          '删除所选记录？',
          '只删除本机保存的这条建议。',
          '删除',
          async () => {
            await call('edit', { id: r.id, remove: true });
            if (record?.id === r.id) {
              record = null;
              show('input');
            }
            await historyList();
          },
          true,
        ),
      );
    }
    if (!wrap.children.length)
      el(wrap, 'p', prefs.save ? '还没有匹配的记录。' : '自动保存已关闭。点击星标可单独收藏。');
  }
  q.oninput = star.onchange = draw;
  draw();
  q.focus();
}
$('history').onclick = historyList;
$('settings').onclick = () => {
  if (!noJob()) return;
  const b = modal('设置');
  const interval = el(b, 'div', '', 'budgetSettings');
  interval.hidden = desktop;
  el(interval, 'h3', '自动跟进');
  function option(key, label, value, unit, max) {
    const line = el(interval, 'label', '', 'budgetRow');
    el(line, 'span', label, 'grow');
    const input = el(line, 'input');
    input.type = 'number';
    input.id = key;
    input.min = '0';
    input.max = String(max);
    input.step = '1';
    input.value = value || '';
    input.inputMode = 'numeric';
    input.placeholder = key === 'followMinutes' ? '常驻' : '不限';
    el(line, 'span', unit, 'dim');
    return input;
  }
  const minutes = option('followMinutes', '跟进时长', prefs.followMinutes, '分钟', 5256000);
  const limit = option('followLimit', '自动接续上限', prefs.followLimit, '次', 100000);
  el(
    interval,
    'p',
    '留空或填 0 表示不限。默认跟进到任务完成或你主动结束。调整后立即应用于本次跟进，从保存时重新计时。',
    'hint',
  );
  el(b, 'h3', '会话与记录');
  function check(label, v) {
    const line = el(b, 'label', '', 'checkline'),
      box = el(line, 'input');
    box.type = 'checkbox';
    box.checked = v;
    el(line, 'span', label);
    return box;
  }
  const auto = desktop ? null : check('打开面板时获取本会话的全部问答', prefs.auto);
  const save = check('在本机保存分析记录', prefs.save);
  el(
    b,
    'p',
    '手动收藏或开启保存后，目标、补充材料、会话标识与结果会以明文保存在本机，最多 80 条。选择会话时不会另存全文。',
    'hint',
  );
  el(b, 'h3', '协作方式');
  el(
    b,
    'p',
    '手动只生成本次提示词。半自动持续起草下一句，由你发送。全自动在本任务内接续，遇到需要决定的事项会暂停。',
  );
  el(b, 'h3', '模型会读到什么');
  el(
    b,
    'p',
    '生成提示词时使用所选问答与材料。跟进时还会使用本轮目标、可见回复、后续决定和工具摘要。未结束的跟进保存在本机，关闭侧栏仍有效。调用使用 Codex 额度。',
  );
  el(b, 'h3', '分析与执行');
  el(b, 'p', '模型和推理档位只用于本次分析。结果中的推荐配置留给下一步执行，由你手动切换。');
  if (desktop) el(b, 'p', '⌘N 新建，⌘O 项目，⌘L 会话，⌘↵ 分析，⌘S 导出。', 'hint');
  const clear = button(
    b,
    desktop ? '清除桌面版记录' : '清除本会话记录',
    () =>
      confirmBox(
        '清除历史和收藏？',
        '不会修改原始会话。',
        '清除',
        async () => {
          clearTimeout(saveTimer);
          await call('clear');
          record = null;
          show('input');
          toast('已清除。');
        },
        true,
      ),
    'link',
  );
  clear.style.marginTop = '12px';
  dismiss();
  button(
    $('actions'),
    '保存',
    async () => {
      if (!minutes.reportValidity() || !limit.reportValidity()) return;
      const changed =
        +minutes.value !== (prefs.followMinutes || 0) || +limit.value !== (prefs.followLimit || 0);
      prefs = await call('preferences', {
        followMinutes: +minutes.value,
        followLimit: +limit.value,
        ...(changed && pilotUI?.current() ? { taskId: pilotUI.current() } : {}),
        auto: auto?.checked ?? prefs.auto,
        save: save.checked,
        model: $('model').value,
        level: $('level').value,
        preference: $('pref').value,
      });
      closeDialog();
      pilotUI?.changed();
      toast('设置已保存。');
      refreshOnReturn();
    },
    'primary',
  );
};
$('retry').onclick = () => location.reload();
window.addEventListener('unhandledrejection', (e) => toast(e.reason || '操作未完成。'));
document.addEventListener('keydown', (e) => {
  if (question.open || job || !e.metaKey || e.isComposing || !$('pilot').hidden) return;
  if (e.key === 'Enter') {
    e.preventDefault();
    ($('generate').hidden ? $('pilotArm') : $('generate')).click();
  }
  if (desktop && ['o', 'l'].includes(e.key.toLowerCase())) {
    e.preventDefault();
    if (e.key.toLowerCase() === 'o') folder();
    else pickThread();
  }
});
async function init() {
  if (alreadyInit) return;
  alreadyInit = true;
  if (desktop) document.body.classList.add('mac');
  try {
    await TurnCompassBridge.initialize();
    const [v, cat] = await Promise.all([call('init'), call('models')]);
    prefs = v.settings;
    tid = v.threadId;
    levels = v.levels;
    models = cat.models;
    if (!models.length) throw Error('未发现可用模型。');
    for (const m of models) $('model').add(new Option(m.label, m.id));
    if (desktop) $('mode').hidden = true;
    else
      pilotUI = createPilotUI({
        $,
        call,
        models,
        levels,
        getTid: () => tid,
        recoverBinding,
        toast,
        button,
        el,
        confirmBox,
        initial: v.pilot,
        open: () => {
          show('input');
          refreshOnReturn();
        },
        executeWithChecks,
        render,
        preferences: () => prefs,
        fromPlan: () =>
          record && {
            task: $('prompt').value.trim(),
            criteria: record.result.checks?.join('\n') || '',
            filled: lastSent === $('prompt').value,
          },
      });
    $('loading').hidden = true;
    $('main').hidden = false;
    if (desktop)
      for (const [k, key] of [
        ['选择项目', '⌘ O'],
        ['选择会话', '⌘ L'],
        ['开始分析', '⌘ ↵'],
      ]) {
        const row = el($('keys'), 'div', '', 'shortcut');
        el(row, 'span', k);
        el(row, 'kbd', key);
      }
    if (v.job) {
      fillInput(v.job);
      track(v.job);
    } else {
      await clearForm();
      if (v.pilot && (v.pilot.open || v.pilot.active || Date.now() - v.pilot.finishedAt < 900000))
        pilotUI?.open();
    }
    window.turncompassReady = true;
  } catch (e) {
    $('loading').hidden = $('main').hidden = true;
    $('bootError').hidden = false;
    $('bootReason').textContent = e.message || String(e);
  }
}
init();
