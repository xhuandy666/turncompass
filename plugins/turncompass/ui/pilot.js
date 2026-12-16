'use strict';
function createPilotUI({
  $,
  call,
  models,
  levels,
  getTid,
  recoverBinding,
  toast,
  el,
  confirmBox,
  initial,
  open,
  fromPlan,
  executeWithChecks,
  preferences,
  render,
}) {
  const bridge = TurnCompassBridge;
  const states = {
    waiting: '等待左侧消息',
    running: '正在跟进',
    reviewing: '正在复核',
    continuing: '已自动接续',
    ready: '准备接续',
    suggested: '下一句已备好',
    attention: '需要你的决定',
    complete: '复核通过',
    paused: '已暂停',
    stopped: '已结束',
  };
  const example = {
    goal: '给离线笔记应用起一个两字中文名。第一版只输出名字。收到复核意见后，保留原名并另起一行补充取名理由。只写文案，不用工具。',
    criteria: '最终要有名字和不超过 12 字的理由。若首稿只有名字，请它保留原名并补上理由。',
  };
  let mode = 'manual',
    task = initial || null,
    current = null,
    ready = false,
    busy = false;
  let live = false,
    draftStage = false,
    pending = '',
    timer,
    ticket = 0,
    probe = 0;
  let lastRounds = '',
    lastAdvice = '',
    lastDecision = '',
    pulseAt = 0,
    sending = false;
  const textByMode = { manual: '', suggest: '', auto: '' };
  let activeIntent = '',
    fixedTarget = false;
  const title = (id) => models.find((m) => m.id === id)?.label || id;
  const duration = (n) => (n ? n + ' 分钟' : '常驻');
  const time = (ms) => new Date(ms).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' });
  const watching = () => !!(task?.open ?? task?.active);
  const needDecision = () => ['attention', 'paused'].includes(task?.status);
  const settings = () => ({
    minutes: preferences().followMinutes || 0,
    limit: preferences().followLimit || 0,
  });
  const useCurrent = () => current && $('pilotTarget').value === 'current';
  const selected = () => mode !== 'manual' && !live;
  for (const m of models.filter((m) => m.levels.some((l) => l !== 'persistent')))
    $('pilotModel').add(new Option(m.label, m.id));
  if (models.some((m) => m.id === 'gpt-6.3-astra')) $('pilotModel').value = 'gpt-6.3-astra';
  function setLevels() {
    const m = models.find((m) => m.id === $('pilotModel').value);
    const allowed = (m?.levels || []).filter((l) => l !== 'persistent');
    const prev = $('pilotLevel').value || 'medium';
    $('pilotLevel').replaceChildren();
    for (const l of allowed) $('pilotLevel').add(new Option(levels[l], l));
    if (allowed.includes(prev)) $('pilotLevel').value = prev;
    else if (allowed.includes(m?.defaultLevel)) $('pilotLevel').value = m.defaultLevel;
  }
  setLevels();
  function error(e) {
    $('pilotError').textContent = e?.message || e || '';
    $('pilotError').hidden = !e;
    if (e) toast(e);
  }
  function sync() {
    const auto = mode === 'auto',
      semi = mode === 'suggest',
      enabled = selected();
    const typed = $('goal').value.trim();
    const target = useCurrent();
    const follow = settings();
    $('main').dataset.drive = mode;
    $('main').classList.toggle('pilotOpen', live);
    $('pilot').hidden = !live;
    for (const b of $('mode').querySelectorAll('button')) {
      b.setAttribute('aria-pressed', String(b.dataset.mode === mode));
      b.disabled = busy;
    }
    $('modeHint').hidden = $('followOptions').hidden = !enabled;
    $('criteriaRow').hidden = $('pilotExample').hidden = !auto || live;
    $('pilotScopeRow').hidden = !auto;
    $('pilotArm').hidden = !enabled;
    $('generate').hidden = auto || live || (semi && !!target);
    $('followSummary').textContent = title($('pilotModel').value) + ' · ' + levels[$('pilotLevel').value];
    $('followDuration').textContent =
      duration(follow.minutes) + (auto && follow.limit ? ' · ' + follow.limit + ' 次' : '') + ' ›';
    $('pilotNote').textContent = auto
      ? '自动接续只在本任务内生效，沿用左侧权限。遇到需要你决定的步骤会暂停。'
      : '只读取本轮可见进展和回复。每轮最多预拟一次，回复结束后再核对，绝不自动发送。';
    $('modeCopy').textContent = auto
      ? '左侧执行，右侧核对结果。发现遗漏时自动接着做。'
      : '首轮由你发送。之后根据左侧回复起草下一句，发不发由你决定。';
    if (auto || (semi && target)) {
      $('goalLabel').textContent = auto ? '目标（可选）' : '希望重点关注什么？（可选）';
      $('goal').placeholder = target
        ? '留空沿用左侧任务，或补充需要关注的目标。'
        : '填写目标后可直接发到左侧。留空则跟进你接下来发送的任务。';
    }
    $('main').classList.toggle('followingCurrent', !!(enabled && target));
    $('main').classList.toggle('followOnly', !!(enabled && (auto || target)));
    const taskName = target ? (current.status === 'running' ? '跟进当前任务' : '复核上一轮') : '';
    $('pilotArmText').textContent = busy
      ? '正在准备…'
      : target
        ? auto && current.status === 'completed'
          ? '复核并自动跟进'
          : taskName
        : auto && typed
          ? bridge.supportsDraft()
            ? '发送并开始跟进'
            : '开启并准备首条消息'
          : semi
            ? '直接跟进左侧下一条'
            : '跟进左侧下一条';
    $('pilotArm').classList.toggle('primary', auto || !!target);
    $('pilotArm').classList.toggle('secondary', semi && !target);
    $('pilotArm').disabled = !ready || busy || !$('pilotLevel').value;
    $('pilotTarget').disabled = $('pilotScan').disabled = $('pilotExample').disabled = busy;
    if (semi) {
      $('generateText').textContent = '生成首轮提示词';
      if (!ready || busy) $('generate').disabled = true;
    }
    if (enabled) {
      $('privacyText').textContent =
        (semi ? '只建议，不发送' : '会自动接续') +
        ' · ' +
        duration(follow.minutes) +
        ' · 使用 Codex 额度';
      if (auto || target) $('costHint').hidden = true;
    }
    $('followPlanLabel').textContent = draftStage ? '查看半自动跟进' : '转为全自动跟进';
    if (!live || !task) return;
    $('pilotLive').dataset.status = task.status;
    $('pilotState').textContent = states[task.status] || '检查跟进状态';
    $('pilotMessage').textContent = task.message;
    $('pilotCount').textContent = semi ? '只给建议' : '已接续 ' + task.count + ' 次';
    $('pilotMission').hidden = !task.title && !task.objective && !task.criteria;
    $('pilotTaskLabel').textContent = task.title || task.objective || '验收要求';
    $('pilotMissionText').textContent = [
      task.objective && '目标　' + task.objective,
      task.criteria && '验收　' + task.criteria,
      task.title,
    ]
      .filter(Boolean)
      .join('\n');
    $('pilotConfig').textContent = [
      title(task.model) + ' · ' + levels[task.level],
      task.deadline ? time(task.deadline) + ' 到期' : '常驻',
      task.limit && auto ? '每段最多 ' + task.limit + ' 次' : '',
    ]
      .filter(Boolean)
      .join('　');
    $('pilotPendingDraft').hidden = !pending || task.status !== 'waiting';
    $('pilotPendingText').textContent = pending;
    const paused = needDecision();
    $('pilotControls').hidden = $('pilotStopHint').hidden = !watching();
    $('pilotTerminal').hidden = watching();
    $('pilotPause').hidden = paused;
    $('pilotStop').textContent = task.status === 'waiting' ? '取消跟进' : '结束跟进';
    $('pilotStopHint').textContent = '结束跟进不会中断左侧已开始的工作。';
    $('pilotDecision').hidden = !paused;
    $('pilotLive')
      .querySelectorAll('button')
      .forEach((b) => {
        b.disabled = busy;
      });
    const latest = task.rounds.at(-1);
    if (semi && task.status === 'suggested' && !latest?.next) $('pilotState').textContent = '等待下一轮';
    const key = task.id + '/' + (task.reviewCount || task.rounds.length) + '/' + task.status;
    if (paused) {
      const checkpoint = key + '/' + task.pausedAt;
      if (checkpoint !== lastDecision) {
        lastDecision = checkpoint;
        $('decisionText').value = '';
        $('decisionQuestion').textContent =
          task.status === 'attention' && latest?.next
            ? latest.next
            : '补充新的要求，或在左侧添加文件和说明。';
      }
      $('pilotAnswer').textContent = semi ? '填入决定并等我发送' : '发送决定并继续';
      $('pilotAnswer').disabled = busy || !$('decisionText').value.trim();
      $('pilotRetryReview').hidden = !task.title;
      $('pilotReplyLeft').textContent = '去左侧补充';
    }
    const interim = semi && ['running', 'reviewing'].includes(task.status) && task.provisional;
    const advice = interim || (semi && task.status === 'suggested' && latest?.next);
    $('pilotAdvice').hidden = !advice;
    if (advice) {
      const k = task.id + '/' + task.reviewCount + '/' + (interim ? 'partial' : 'final');
      if (lastAdvice !== k) {
        const editing =
          !!lastAdvice && $('nextText').dataset.edited === 'true' && lastAdvice.endsWith('/partial');
        if (!editing) {
          $('nextText').value = advice;
          $('nextText').dataset.edited = 'false';
        }
        $('adviceLabel').textContent = interim
          ? '正在回复 · 预拟追问'
          : editing
            ? '你的修改已保留'
            : '建议追问';
        $('adviceHint').textContent = editing
          ? '最终建议可在下方复核记录中查看。'
          : '只填入左侧草稿，由你确认发送。';
        lastAdvice = k;
        $('pilotFill').dataset.filled = '';
      }
      $('pilotFill').disabled =
        busy || !bridge.supportsDraft() || !$('nextText').value.trim() || !!$('pilotFill').dataset.filled;
      $('pilotCopy').disabled = busy || !$('nextText').value.trim();
    } else if (task.status === 'running') lastAdvice = '';
    if (lastRounds !== key) {
      drawRounds();
      lastRounds = key;
    }
  }
  function drawRounds() {
    const list = $('pilotRounds');
    list.replaceChildren();
    for (const [i, r] of task.rounds.slice().reverse().entries()) {
      const item = el(list, 'details', '', 'pilotRound');
      const bar = el(item, 'summary', '', 'row');
      el(bar, 'strong', '第 ' + (r.number || task.rounds.length - i) + ' 次复核', 'grow');
      const label = r.sent
        ? r.decision === 'redirect'
          ? '已换方案'
          : '已接续'
        : r.decision === 'ask'
          ? '需确认'
          : r.decision === 'complete'
            ? '已核对'
            : '建议';
      el(bar, 'span', label, 'pilotBadge');
      bar.insertAdjacentHTML('beforeend', '<span aria-hidden="true">⌄</span>');
      item.open = i === 0 && task.mode === 'auto' && !needDecision();
      el(item, 'p', r.reason);
      if (r.next) {
        const note = el(item, 'div', '', 'pilotNext');
        el(note, 'strong', r.sent ? '已交给执行模型' : r.decision === 'ask' ? '需要确认' : '建议下一步');
        el(note, 'p', r.next);
      }
      const proof = el(item, 'details', '', 'pilotProof');
      el(proof, 'summary', '执行回复与记录');
      el(proof, 'p', r.excerpt + (r.excerpt.length >= 400 ? '…' : ''));
      if (r.observations?.length) {
        const rows = el(proof, 'ul');
        for (const line of r.observations) el(rows, 'li', line);
      } else el(proof, 'p', '本轮没有可用的工具摘要。');
    }
  }
  async function inspect(preferNew = false) {
    const stamp = ++probe;
    ready = false;
    current = null;
    $('pilotTargetBox').hidden = true;
    $('pilotHealth').hidden = true;
    render();
    try {
      if (!getTid() && !(await recoverBinding())) throw Error('请先在左侧发送一条消息，再重新检查。');
      const [health, context] = await Promise.all([
        call('pilotReady'),
        call('pilotContext').catch(() => null),
      ]);
      if (stamp !== probe) return;
      if (!health.ready) {
        const names = [...health.pending, ...health.missing, ...health.duplicate];
        throw Error('在 Codex 设置 → Hooks 核对 TurnCompass 的 ' + names.join('、') + ' 后重新检查。');
      }
      const c = context?.current;
      current = c && (c.status === 'running' || c.canReview) ? c : null;
      $('pilotTarget').options[0].disabled = !current;
      $('pilotTarget').options[0].textContent = c?.status === 'running' ? '跟进当前任务' : '复核上一轮';
      $('pilotTarget').value =
        current && !preferNew && (mode === 'auto' || c.status === 'running') ? 'current' : 'next';
      $('pilotTargetBox').hidden = false;
      $('pilotTargetHint').textContent =
        current?.title ||
        (context ? '可以先在左侧发任务，再点右侧刷新。' : '暂时无法读取本轮。可刷新或从下一条开始。');
      ready = true;
    } catch (e) {
      if (stamp !== probe) return;
      $('pilotHealthTitle').textContent = '暂时无法跟进';
      $('pilotHealthText').textContent = e.message;
      $('pilotHealth').hidden = false;
    } finally {
      if (stamp === probe) render();
    }
  }
  function schedule() {
    clearTimeout(timer);
    if (watching()) timer = setTimeout(refresh, document.hidden ? 5000 : 1250);
  }
  function display() {
    live = true;
    draftStage = false;
    open();
  }
  async function refresh() {
    if (!getTid() || busy) return;
    const id = ++ticket;
    try {
      const pulse =
        task?.active &&
        ['running', 'continuing', 'waiting'].includes(task.status) &&
        !document.hidden &&
        Date.now() - pulseAt > (task.mode === 'suggest' ? 3500 : 12000);
      if (pulse) pulseAt = Date.now();
      const res = await call(pulse ? 'pilotPulse' : 'pilotStatus', pulse ? { id: task.id } : {});
      if (id !== ticket) return;
      task = res.task;
      if (!task) {
        live = false;
        draftStage = false;
        render();
        return;
      }
      if (task.status !== 'waiting') pending = '';
      if (draftStage && task.status !== 'waiting') display();
      if (live) render();
      if (task.status === 'ready' && mode === 'auto' && task.id === activeIntent && !document.hidden)
        await act('pilotDispatch', { id: task.id, delivery: task.delivery });
      else if (task.status === 'ready' && task.id !== activeIntent && live) {
        $('pilotPause').textContent = '暂停并核对';
        $('pilotMessage').textContent = '此决定来自另一个面板。可在此暂停并重新核对。';
      }
    } catch (e) {
      if (id === ticket) {
        $('pilotError').hidden = false;
        $('pilotError').textContent = '正在重新同步。' + e.message;
      }
    } finally {
      if (id === ticket) schedule();
    }
  }

  async function act(op, data, stageDraft = false) {
    if (busy) return false;
    busy = true;
    ++ticket;
    clearTimeout(timer);
    error('');
    sync();
    try {
      const res = await call(op, data);
      task = res.task;
      pending = '';
      if (task) {
        activeIntent = task.id;
        draftStage = stageDraft && task.status === 'waiting';
        if (!draftStage) display();
        if (res.send) {
          if (mode !== 'auto') throw Error('非全自动模式不会直接发送。');
          pending = res.send;
          try {
            sending = true;
            await bridge.sendActive(res.send);
            pending = '';
          } catch (e) {
            toast(e);
          } finally {
            sending = false;
          }
        }
      } else {
        live = false;
        draftStage = false;
      }
      return true;
    } catch (e) {
      error(e);
      if (op === 'pilotArm') inspect();
      return false;
    } finally {
      busy = false;
      render();
      schedule();
      if (task?.status === 'ready' && op !== 'pilotDispatch') refresh();
    }
  }
  function arm(target, stageDraft = false) {
    if (target === 'current' && !current) return false;
    const objective = mode === 'auto' || target === 'current' ? $('goal').value.trim() : '';
    const criteria = mode === 'auto' ? $('pilotCriteria').value.trim() : '';
    return act(
      'pilotArm',
      {
        model: $('pilotModel').value,
        level: $('pilotLevel').value,
        mode,
        scope: mode === 'auto' ? $('pilotScope').value : 'read',
        ...settings(),
        objective,
        criteria,
        previous: task?.id,
        target,
        turnId: current?.id,
      },
      stageDraft,
    );
  }
  function change(next, preferNew = false) {
    textByMode[mode] = $('goal').value;
    $('goal').value = textByMode[next];
    fixedTarget = preferNew;
    mode = next;
    live = draftStage = false;
    ++probe;
    current = null;
    error('');
    open();
    if (selected()) inspect(preferNew);
  }
  function choose(next) {
    if (busy) return;
    if (next === mode && live) return;
    if (watching()) {
      if (next === mode) return display();
      confirmBox(
        '结束本次跟进并切换？',
        '已执行的工作不会撤销，左侧正在执行的任务仍会继续。',
        '结束并切换',
        async () => {
          if (await act('pilotStop', { id: task.id })) change(next);
        },
      );
    } else change(next);
  }
  for (const b of $('mode').querySelectorAll('button')) b.onclick = () => choose(b.dataset.mode);
  $('pilotTarget').onchange = () => {
    fixedTarget = true;
    render();
  };
  $('pilotScan').onclick = () => {
    fixedTarget = false;
    inspect();
  };
  $('pilotRetry').onclick = () => inspect();
  $('pilotModel').onchange = () => {
    setLevels();
    sync();
  };
  $('pilotLevel').onchange = sync;
  $('followDuration').onclick = () => $('settings').click();
  $('pilotArm').onclick = async () => {
    if (busy || !selected() || !ready) return;
    if (!fixedTarget && !current) {
      // The user may have pressed Send on the left while setup was open.
      const selectedMode = mode;
      $('pilotArm').disabled = true;
      try {
        const actual = (await call('pilotContext')).current;
        if (mode !== selectedMode || !selected() || busy || fixedTarget) return;
        if (actual?.status === 'running' || actual?.canReview) {
          current = actual;
          $('pilotTarget').options[0].disabled = false;
          $('pilotTarget').options[0].textContent =
            actual.status === 'running' ? '跟进当前任务' : '复核上一轮';
          $('pilotTarget').value = 'current';
          $('pilotTargetHint').textContent = actual.title;
          if (actual.canReview || $('goal').value.trim()) {
            render();
            toast('左侧任务已更新，请确认要跟进的轮次。');
            return;
          }
        }
      } catch {
        /* On unavailable history, keep explicit next-turn behavior. */
      }
    }
    await arm(useCurrent() ? 'current' : mode === 'auto' && $('goal').value.trim() ? 'start' : 'next');
  };
  $('pilotStop').onclick = () => act('pilotStop', { id: task.id });
  $('pilotPause').onclick = () => act('pilotPause', { id: task.id });
  $('pilotClear').onclick = () => {
    const id = task.id;
    confirmBox(
      '清除复核记录？',
      '只清除本机会话的跟进记录。',
      '清除',
      async () => {
        if (await act('pilotClear', { id })) change(mode, true);
      },
      true,
    );
  };
  $('pilotNew').onclick = () => {
    $('goal').value = $('pilotCriteria').value = '';
    change(mode, true);
  };
  $('pilotCopyTask').onclick = async () =>
    toast((await bridge.copy(pending)) ? '已复制，请核对左侧后自行发送。' : '请选中文字复制。');
  $('decisionText').oninput = sync;
  async function resume(text = '', retry = false) {
    const success = await act('pilotResume', {
      id: task.id,
      pausedAt: task.pausedAt,
      text: mode === 'auto' ? text : '',
      retry,
    });
    if (success && mode === 'suggest' && text) {
      if (bridge.supportsDraft()) await bridge.draft(text);
      else {
        pending = text;
        sync();
      }
    }
  }
  $('pilotAnswer').onclick = () => resume($('decisionText').value.trim());
  $('pilotReplyLeft').onclick = () => resume();
  $('pilotRetryReview').onclick = () => resume('', true);
  $('nextText').oninput = () => {
    $('nextText').dataset.edited = 'true';
    $('pilotFill').dataset.filled = '';
    sync();
  };
  $('pilotFill').onclick = async () => {
    const b = $('pilotFill');
    b.dataset.filled = 'yes';
    b.disabled = true;
    try {
      await bridge.draft($('nextText').value);
      $('adviceHint').textContent = '已填入，等你在左侧发送。';
    } catch (e) {
      b.dataset.filled = '';
      sync();
      toast(e);
    }
  };
  $('pilotCopy').onclick = async () =>
    toast((await bridge.copy($('nextText').value)) ? '已复制。' : '请选中文字复制。');
  $('pilotExample').onclick = () => {
    const use = () => {
      $('goal').value = example.goal;
      $('pilotCriteria').value = example.criteria;
      $('pilotTarget').value = 'next';
      fixedTarget = true;
      $('pilotScope').value = 'read';
      render();
    };
    if ($('goal').value || $('pilotCriteria').value)
      confirmBox('使用示例？', '替换全自动模式的目标和验收要求。', '使用示例', use);
    else use();
  };
  $('pilotFromPlan').onclick = () => {
    if (watching()) {
      display();
      return;
    }
    executeWithChecks(() => {
      const plan = fromPlan();
      textByMode.auto = plan.filled ? '' : plan.task;
      $('pilotCriteria').value = plan.criteria.slice(0, 2000);
      // Once a draft is filled, the user may already have sent it on the left.
      // Re-inspect the actual turn instead of silently waiting for a second one.
      change('auto', !plan.filled);
    });
  };
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && watching() && !sending) refresh();
  });
  return {
    sync,
    mode: () => mode,
    current: () => (watching() ? task.id : null),
    changed: () => {
      if (watching()) refresh();
      else render();
    },
    leave() {
      if (!watching()) {
        mode = 'manual';
        live = draftStage = false;
        textByMode.manual = textByMode.auto = textByMode.suggest = '';
      }
    },
    open() {
      if (task) {
        mode = task.mode;
        display();
        schedule();
      }
    },
    armForDraft: () => (mode === 'suggest' && !watching() ? arm('next', true) : true),
  };
}
