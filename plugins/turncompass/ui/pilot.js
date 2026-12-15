'use strict';
// This panel can arm a single host-bound task. It never sends chat messages.
function createPilotUI({ $, call, models, levels, getTid, recoverBinding, toast, button, el, confirmBox,
  initial, open, fromPlan, executeWithChecks, filled }) {
  const names = {
    waiting: '等待你发送任务', running: '正在执行', reviewing: '正在复核',
    continuing: '已接续', complete: '复核通过', attention: '等你决定',
    stopped: '监督已停止', paused: '监督已暂停', suggested: '建议已就绪',
  };
  const decisions = { continue: '继续', redirect: '换方案', ask: '需要确认', complete: '完成' };
  const example = {
    task: '给离线笔记应用起一个两字中文名。最终需要名字和不超过 12 字的理由。分两步交付，第一版只输出两个字，不加标点。收到复核意见后，第二版保留原名，另起一行补上理由，即为完成。只写文案，不用工具。',
    criteria: '最终给出两字中文名与一行 12 字以内的理由。若首稿只有名字，请要求补上一行理由并保留原名。',
  };
  let task = initial || null, setup = !task, ready = false, busy = false, draft = '', pending = '';
  let polling, pollId = 0, healthId = 0, lastRounds = '', dirty = false;
  const bridge = TurnCompassBridge;
  const supervisorModels = models.filter(m => m.levels.some(level => level !== 'persistent'));
  const title = id => models.find(m => m.id === id)?.label || id || '本会话';
  const time = at => new Date(at).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' });
  for (const m of supervisorModels) $('pilotModel').add(new Option(m.label, m.id));
  if (supervisorModels.some(m => m.id === 'gpt-6.3-astra')) $('pilotModel').value = 'gpt-6.3-astra';
  function setLevels() {
    const preferred = $('pilotLevel').value || 'medium';
    const m = models.find(m => m.id === $('pilotModel').value);
    $('pilotLevel').replaceChildren();
    const allowed = m?.levels.filter(l => l !== 'persistent') || [];
    for (const l of allowed) $('pilotLevel').add(new Option(levels[l], l));
    if (allowed.includes(preferred)) $('pilotLevel').value = preferred;
    else if (allowed.includes(m?.defaultLevel)) $('pilotLevel').value = m.defaultLevel;
  }
  setLevels();
  function error(e) {
    $('pilotError').textContent = e?.message || e || '';
    $('pilotError').hidden = !e;
    if (e) toast(e);
  }
  function update() {
    const auto = $('pilotMode').value === 'auto';
    $('pilotScopeRow').hidden = $('pilotLimitRow').hidden = !auto;
    $('pilotArm').disabled = !ready || busy || !$('pilotLevel').value;
    $('pilotStop').disabled = $('pilotClear').disabled = $('pilotNew').disabled = busy;
    $('pilotExample').disabled = busy;
    $('pilotArmText').textContent = busy ? '正在处理…' : draft && bridge.supportsDraft()
      ? '开启并填入草稿' : auto ? '开启自动监督' : '开启复核建议';
    $('pilotNote').textContent = !auto ? '只复核一次，下一步由你确认后发送。' :
      ($('pilotScope').value === 'read'
        ? '自动接续仅限补充文本和只读核对。'
        : '仅跟进你在原任务中已授权的本地修改。') + '执行模型和权限沿用左侧设置。';
    if (['max', 'ultra', 'xhigh'].includes($('pilotLevel').value))
      $('pilotNote').textContent += ' 深度复核可能耗时较长，单次超时后将暂停。';
    $('pilotTab').dataset.live = String(!!task?.active);
    $('pilotSetup').hidden = !setup;
    $('pilotLive').hidden = setup;
    $('pilotDraft').hidden = !draft;
    $('pilotDraftText').textContent = draft;
    if (setup || !task) return;
    $('pilotLive').dataset.status = task.status;
    $('pilotState').textContent = names[task.status] || '请刷新';
    $('pilotMessage').textContent = task.message;
    $('pilotCount').textContent = task.mode === 'suggest' ? '只给建议' :
      '接续 ' + task.count + ' / ' + task.limit;
    $('pilotConfig').textContent = '复核用 ' + title(task.model) + ' · ' + levels[task.level] +
      (task.worker ? '　执行用 ' + title(task.worker) : '') +
      (task.active ? '　' + time(task.deadline) + ' 前有效' : '');
    $('pilotTaskLabel').hidden = !task.title;
    $('pilotTaskLabel').textContent = task.title || '';
    $('pilotPendingDraft').hidden = !pending || task.status !== 'waiting';
    $('pilotPendingText').textContent = pending;
    $('pilotStop').hidden = $('pilotStopHint').hidden = !task.active;
    $('pilotStop').textContent = task.status === 'waiting' ? '取消本次监督' : '停止监督并接管';
    $('pilotStopHint').textContent = task.status === 'waiting' ?
      '仅本会话生效，关闭侧栏不会取消。' : '如需中断正在执行的工作，请同时在左侧按停止。';
    $('pilotTerminal').hidden = task.active;
    const key = task.id + '/' + task.rounds.length + '/' + task.status;
    if (key !== lastRounds) { drawRounds(); lastRounds = key; }
  }
  function drawRounds() {
    const list = $('pilotRounds');
    list.replaceChildren();
    task.rounds.slice().reverse().forEach((r, i) => {
      const item = el(list, 'article', '', 'pilotRound');
      const bar = el(item, 'div', '', 'row');
      el(bar, 'strong', '第 ' + (task.rounds.length - i) + ' 次复核', 'grow');
      const badge = r.sent ? (r.decision === 'redirect' ? '已换方案' : '已接续') :
        i === 0 && task.status === 'attention' ? '需确认' : decisions[r.decision];
      el(bar, 'span', badge, 'pilotBadge');
      el(item, 'p', r.reason);
      if (r.next) {
        const note = el(item, 'div', '', 'pilotNext');
        el(note, 'strong', r.sent ? '已交给执行模型' : r.decision === 'ask' ? '需要你决定' : '建议下一步');
        el(note, 'p', r.next);
        if (i === 0 && !r.sent && task.status === 'suggested') {
          const row = el(note, 'div', '', 'row');
          if (bridge.supportsDraft()) button(row, '填入草稿', async e => {
            const b = e.currentTarget;
            b.disabled = true;
            try {
              await bridge.draft(r.next);
              b.textContent = '已填入，未发送';
            } catch (e) { b.disabled = false; toast(e); }
          }, 'link');
          button(row, '复制', async () => {
            toast(await bridge.copy(r.next) ? '已复制。' : '请选中文字复制。');
          }, 'link');
        }
      }
      const details = el(item, 'details', '', 'pilotProof');
      el(details, 'summary', '查看执行回复与记录');
      el(details, 'p', r.excerpt + (r.excerpt.length >= 400 ? '…' : ''));
      if (r.observations?.length) {
        const rows = el(details, 'ul');
        for (const s of r.observations) el(rows, 'li', s);
      } else el(details, 'p', '没有取得本轮命令或文件变更记录。');
    });
  }
  async function checkHealth() {
    const token = ++healthId;
    ready = false;
    $('pilotHealth').hidden = false;
    $('pilotHealthTitle').textContent = '正在检查 Codex 钩子…';
    $('pilotHealthText').textContent = '';
    $('pilotRetry').hidden = true;
    update();
    let label, text;
    try {
      if (!getTid() && !(await recoverBinding())) throw Error('请先在左侧发送一条消息，然后重新检查。');
      const health = await call('pilotReady');
      if (token !== healthId) return;
      ready = health.ready === true;
      if (health.duplicate?.length) {
        label = '检测到重复钩子';
        text = '请在 Codex 设置中检查 TurnCompass 是否安装了多份。';
      } else if (health.missing?.length) {
        label = '部分钩子未启用';
        text = '请在设置 → Hooks 中检查 TurnCompass 的 ' + health.missing.join('、') + '。必要时新开本地会话。';
      } else {
        label = '首次使用，请审核钩子';
        text = '打开 Codex 设置 → Hooks，只审核并信任 TurnCompass 的 ' +
          (health.pending || []).join('、') + '。完成后回到这里检查。';
      }
    } catch (e) {
      label = '无法检查监督状态';
      text = e.message;
    }
    if (token !== healthId) return;
    $('pilotHealthTitle').textContent = label;
    $('pilotHealthText').textContent = text;
    $('pilotHealth').hidden = ready;
    $('pilotRetry').hidden = ready;
    update();
  }
  function schedule() {
    clearTimeout(polling);
    if (task?.active) polling = setTimeout(refresh, document.hidden ? 4500 : 1400);
  }
  async function refresh() {
    if (busy || !getTid()) return;
    const id = ++pollId;
    try {
      const { task: next } = await call('pilotStatus');
      if (id !== pollId) return;
      if (!next || next.id !== task?.id) setup = !next;
      task = next;
      if (task?.active) setup = false;
      if (task?.status !== 'waiting') pending = '';
      if (!setup) error('');
      update();
    } catch (e) {
      if (id === pollId) {
        $('pilotError').hidden = false;
        $('pilotError').textContent = '状态同步失败，将重试。' + e.message;
      }
    } finally {
      if (id === pollId) schedule();
    }
  }
  function enter() {
    open();
    $('main').classList.add('pilotOpen');
    $('pilot').hidden = false;
    for (const k of ['compose', 'pilotTab']) $(k).setAttribute('aria-pressed', String(k === 'pilotTab'));
    update();
    if (setup) checkHealth();
    refresh();
  }
  function leave() {
    $('pilot').hidden = true;
    $('pilotTab').setAttribute('aria-pressed', 'false');
    $('main').classList.remove('pilotOpen');
  }
  function prepare(plan, kind) {
    if (task?.active) { enter(); toast('正在监督本次任务，请先停止。'); return; }
    setup = true;
    $('pilotCriteria').value = (plan?.criteria || '').slice(0, 2000);
    draft = plan?.filled ? '' : (plan?.task || '');
    $('pilotDraftName').textContent = kind;
    $('pilotDraft').open = !!draft;
    $('pilotMode').value = 'auto';
    $('pilotScope').value = 'read';
    dirty = !!draft || !!plan?.criteria;
    error('');
    enter();
  }
  async function act(op, data) {
    if (busy) return;
    busy = true;
    ++pollId;
    clearTimeout(polling);
    error('');
    update();
    const original = draft;
    try {
      const response = await call(op, data);
      task = response.task;
      setup = !task;
      pending = '';
      if (op === 'pilotArm') {
        dirty = false;
        $('pilotCriteria').value = '';
        draft = '';
        update();
        if (original) {
          pending = original;
          if (bridge.supportsDraft()) {
            try {
              await bridge.draft(original);
              filled(original);
              pending = '';
              toast('已填入左侧草稿，请确认后发送。');
            } catch (e) { toast(e); }
          }
        }
      }
      if (setup) checkHealth();
    } catch (e) {
      error(e);
      if (op === 'pilotArm') checkHealth();
    } finally {
      busy = false;
      update();
      schedule();
      if (op !== 'pilotArm' || !task?.active) refresh();
    }
  }
  $('pilotArm').onclick = () => act('pilotArm', {
    previous: task?.id, model: $('pilotModel').value, level: $('pilotLevel').value,
    criteria: $('pilotCriteria').value.trim(), mode: $('pilotMode').value,
    scope: $('pilotScope').value, limit: Number($('pilotLimit').value),
  });
  $('pilotStop').onclick = () => act('pilotStop', { id: task.id });
  $('pilotClear').onclick = () => {
    const id = task.id;
    confirmBox('清除监督记录？', '只清除本机这条监督记录。Codex 中的原始会话会保留。',
      '清除', () => act('pilotClear', { id }), true);
  };
  $('pilotNew').onclick = () => prepare(null, '');
  $('pilotTab').onclick = enter;
  $('pilotModel').onchange = () => { setLevels(); update(); };
  $('pilotMode').onchange = $('pilotLevel').onchange = $('pilotScope').onchange = update;
  $('pilotRetry').onclick = checkHealth;
  $('pilotCriteria').oninput = () => { dirty = true; };
  $('pilotExample').onclick = () => {
    const use = () => prepare(example, '示例任务 · 只写两行文案');
    if (dirty) confirmBox('使用示例？', '替换当前的验收要求和待填草稿。', '使用示例', use);
    else use();
  };
  $('pilotDropDraft').onclick = () => { draft = ''; update(); };
  $('pilotCopyTask').onclick = async () => toast(await bridge.copy(pending) ? '已复制。' : '请选中文字复制。');
  $('pilotFromPlan').onclick = () => executeWithChecks(() => {
    const use = () => prepare(fromPlan(), '待执行的 Prompt');
    if (dirty) confirmBox('使用这条 Prompt？', '将替换监督页尚未使用的草稿和验收要求。', '继续', use);
    else use();
  });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && (task?.active || !$('pilot').hidden)) refresh();
  });
  return { open: enter, leave };
}
