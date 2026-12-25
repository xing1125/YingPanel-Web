<!--
  星图页 —— 荧后台顶层「星图」页签（2026-11-07 从「记忆 → 体检」独立出来）

  注意：星图 ≠ 驾驶舱。驾驶舱是「概览」页签的实时运营数据面板（LiveTab），
  星图是她的记忆宇宙（本组件）。两者是两个页面，互不包含。

  与「记忆 → 体检」职责分离：
    · 星图页 = 纯星图（本组件）：全屏星空、搜索、遗忘推演、编辑事实；
    · 体检页 = 数据与管理（总览 / 实时流 / 生长 / 花费 / 日记 / 情报），不再嵌大地图。

  自拉取 GET /api/admin/lumi/memory，10s 轮询；active=false（页签不可见）时
  不拉首屏、不进轮询，避免与体检页的 LiveFeed 双份轮询同一接口。
  深色星空底刻意不跟随面板主题：看星图就是看夜空。
-->
<template>
  <section class="sc">
    <div v-if="err" class="sc-tip is-bad">{{ err }}</div>
    <div v-else-if="!bootedOnce" class="sc-tip">星图引擎点火中…</div>

    <div class="sc-stage" :class="{ 'is-full': mapFull }">
      <!-- 控制条：悬浮在星空上 -->
      <header class="sc-hd">
        <div class="sc-title">
          <b><i class="mt-no">STAR</i>记忆星图 · 她的大脑</b>
          <span class="sc-badge" title="节点 · 连线 · 话题边">{{ graph.nodes.length }}·{{ graph.links.length }}·{{ topicCount }}</span>
          <span
            v-if="graph.coverage"
            class="sc-badge is-cov"
            title="记忆覆盖率 = 有事实的人 / 见过的人。这个数比图好看重要：掉下去说明她变钝，涨上去说明她真的在记人。"
          >覆盖 {{ graph.coverage.ratio }}%<i class="sc-dotsep" />{{ graph.coverage.withFacts }}/{{ graph.coverage.seen }} 人</span>
          <span v-if="fresh" class="sc-live">刚同步</span>
        </div>
        <div class="sc-ctl">
          <span class="sc-searchbox">
            <input v-model="searchKw" class="sc-search" placeholder="搜索她的记忆…" />
            <span v-if="searchKw" class="sc-search__meta" :class="{ 'is-none': searchHits === 0 }">{{
              searchHits === 0 ? '没有匹配' : `${searchHits} 条`
            }}</span>
            <button v-if="searchKw" type="button" class="sc-search__clear" title="清空搜索" @click="searchKw = ''">×</button>
            <span v-if="searchDrops.length" class="sc-search-drop">
              <button v-for="d in searchDrops" :key="d.id" type="button" @click="goHit(d)">
                <i :style="{ background: COLOR[graph.categories[d.cat]] || '#8fa3bf' }" />
                <b>{{ d.name }}</b>
                <em>{{ d.raw?.v ? d.raw.v.slice(0, 24) : d.kind === 'entity' ? '实体' : '人物' }}</em>
              </button>
            </span>
          </span>
          <span class="sc-sim" title="遗忘推演：把时间往后拨，看哪些记忆会淡出（只影响显示，不改数据）">
            <button type="button" :class="{ on: simDays === 0 }" @click="simDays = 0">现在</button>
            <button type="button" :class="{ on: simDays === 30 }" @click="simDays = 30">+30天</button>
            <button type="button" :class="{ on: simDays === 90 }" @click="simDays = 90">+90天</button>
          </span>
          <button
            v-if="mode !== 'v3'"
            type="button"
            :class="{ on: spin }"
            :title="spin ? '停止自转' : '开始自转'"
            @click="toggleSpin"
          >{{ spin ? '⏸' : '▶' }}</button>
          <button type="button" title="返回全景" @click="starRef?.resetView()">⌾</button>
          <button type="button" :title="mapFull ? '退出全屏' : '全屏'" @click="mapFull = !mapFull">{{ mapFull ? '⤥' : '⤡' }}</button>
        </div>
      </header>

      <!-- 画布：只有这一个视图（星球），不再做多视图切换 -->
      <StarMap
        ref="starRef"
        :graph="graph"
        :search-kw="searchKw"
        mode="orbit"
        :mood="Number(graph.mood?.valence ?? 0)"
        :avatar="avatarUrl"
        :sim-days="simDays"
        :spin="spin"
        @hits="searchHits = $event"
        @edit="openEditor"
        @pick="picked = $event"
        @update:spin="spin = $event"
      />

      <!-- 左侧信息屏：点谁看谁 -->
      <Transition name="sc-info">
        <aside v-if="picked" class="sc-info">
          <header class="sc-info__hd">
            <span class="sc-info__dot" :style="{ background: COLOR[graph.categories[picked.category ?? 0]] || '#8fa3bf' }" />
            <b>{{ picked.name }}</b>
            <button type="button" title="关闭" @click="picked = null">×</button>
          </header>
          <p class="sc-info__kind">{{ infoKind }}</p>
          <dl class="sc-info__dl">
            <template v-for="row in infoRows" :key="row.k">
              <dt>{{ row.k }}</dt>
              <dd>{{ row.v }}</dd>
            </template>
          </dl>
        </aside>
      </Transition>

      <!-- 时间轴：最近 16 周的记忆生长。球上的色温是隐式的，这里给一条明确的 -->
      <div class="sc-time" :title="`最近 16 周新增/改动的记忆：每根柱子 = 一周，共 ${timeline.total} 条`">
        <span class="sc-time__lab">记忆生长</span>
        <span class="sc-time__bars">
          <i
            v-for="(w, i) in timeline.weeks"
            :key="i"
            :class="{ 'is-now': i >= timeline.weeks.length - 2 }"
            :style="{ height: Math.max(2, w.h) + 'px' }"
            :title="`${w.label} · ${w.n} 条`"
          />
        </span>
        <span class="sc-time__now">今天</span>
      </div>

      <!-- 图例：浮在星空底部 -->
      <footer class="sc-legend">
        <span v-for="c in graph.categories" :key="c">
          <i :style="{ background: COLOR[c] || '#8fa3bf' }" />{{ c }}
        </span>
        <span class="sc-legend__sep" />
        <span title="实体节点：四芒星闪光"><i class="sc-lg-ent" />实体</span>
        <span title="拖拽固定过的节点：金色轨道环绕"><i class="sc-lg-pin" />钉住</span>
        <span title="7 天内新增/改动：呼吸脉动"><i class="sc-lg-fresh" />新近</span>
        <span class="sc-legend__sep" />
        <span title="话题边：人 ↔ 实体"><i class="sc-lg-line is-topic" />话题</span>
        <span title="提及边：人 ↔ 事实"><i class="sc-lg-line is-mention" />提及</span>
        <span title="星座：同一个人身上跨类型的事，按时间连成故事线（他在写代码 → 答应给我看 → 我说过不掺和）"><i class="sc-lg-line is-chain" />星座</span>
        <span title="球上节点的大小 = 这个人名下的事实条数；亮度 = 带情绪标注的比例">大小 = 事实数<i class="sc-dotsep" />亮度 = 情绪<i class="sc-dotsep" />暖=新 · 冷=旧</span>
        <span class="sc-legend__sep" />
        <span class="sc-legend__stat" :title="`节点大小=重要度，亮度=要点留存（按记忆类型半衰衰减）：清晰 ≥50% / 淡化 12–50% / 沉睡 <12%`">
          清晰 {{ retentionStats.clear }}<i class="sc-dotsep" />淡化 {{ retentionStats.fading }}<i class="sc-dotsep" />沉睡 {{ retentionStats.dormant }}
        </span>
      </footer>
    </div>

    <!-- 编辑一条记忆（居中弹窗，项目规范里抽屉是禁用的） -->
    <div v-if="editing" class="sc-mask" @click.self="closeEditor">
      <div class="sc-dialog" role="dialog" aria-modal="true">
        <header class="sc-dialog__hd">
          <b>编辑这条记忆</b>
          <span>{{ editing.k }} · {{ editing.name }}</span>
        </header>

        <label class="sc-field">
          <span>内容</span>
          <textarea v-model="form.v" rows="3" maxlength="200" placeholder="她记住的这句话" />
          <em>{{ form.v.length }} / 200</em>
        </label>

        <!-- 出处：这条是从哪句话学的、有没有对上原话（memory-brain 的披露边界） -->
        <div v-if="editing.src || editing.say !== 'normal'" class="sc-src">
          <div class="sc-src__hd">
            <b>出处</b>
            <span v-if="editing.say === 'never'" class="sc-src__tag is-off">🔇 别说</span>
            <span v-else-if="editing.say === 'ask'" class="sc-src__tag is-ask">🤫 问起才说</span>
            <span v-if="editing.srcOk === true" class="sc-src__tag is-ok">✓ 原话已对上</span>
            <span v-else-if="editing.srcOk === false" class="sc-src__tag is-bad">✗ 原话对不上</span>
            <span v-else class="sc-src__tag">没留引用</span>
          </div>
          <blockquote v-if="editing.src" class="sc-src__q">「{{ editing.src }}」</blockquote>
          <div v-if="editing.srcAt || editing.scopes?.length" class="sc-src__meta">
            <span v-if="editing.srcAt">{{ fmtAt(editing.srcAt) }}</span>
            <span v-if="editing.scopes?.length">来自 {{ scopeText(editing.scopes) }}</span>
          </div>
        </div>

        <label class="sc-field">
          <span>重要度 <b>{{ form.importance.toFixed(2) }}</b></span>
          <input v-model.number="form.importance" type="range" min="0" max="1" step="0.05" />
          <em>决定她多久之后还会想起这件事</em>
        </label>

        <label class="sc-check">
          <input v-model="form.markValence" type="checkbox" />
          <span>标注情绪色彩（她说这话时的心情，-1 厌恶 ~ 1 喜好）</span>
        </label>
        <label v-if="form.markValence" class="sc-field">
          <span>情绪 <b>{{ form.valence > 0.15 ? '😊' : form.valence < -0.15 ? '😟' : '😐' }} {{ form.valence.toFixed(2) }}</b></span>
          <input v-model.number="form.valence" type="range" min="-1" max="1" step="0.05" :disabled="!form.markValence" />
          <em>抽取时也会自动打分；这里手动修正</em>
        </label>

        <label class="sc-check">
          <input v-model="form.pinned" type="checkbox" />
          <span>钉住（她自己删不掉，抽取时也不会被顶掉）</span>
        </label>

        <p v-if="editErr" class="sc-edit-err">{{ editErr }}</p>

        <footer class="sc-dialog__ft">
          <button type="button" class="sc-btn is-danger" :class="{ armed: confirmDel }" @click="onDelete">
            {{ confirmDel ? '确认删除' : '删除' }}
          </button>
          <span class="sc-sp" />
          <button type="button" class="sc-btn" @click="closeEditor">取消</button>
          <button type="button" class="sc-btn is-primary" :disabled="saving" @click="onSave">
            {{ saving ? '保存中…' : '保存' }}
          </button>
        </footer>
      </div>
    </div>
  </section>
</template>

<script setup lang="ts">
  import './tokens.css';
  import StarMap from './StarMap.vue';
  import VizCanvas from '/@/components/VizCanvas/index.vue';
  import '/@/design/viz/modules/memoryUniverse';
  import { COLOR } from './memoryGraphGeom';
  import { HALF_LIFE } from './starRender';
  import { lumiApi, memoryMediaUrl } from './api';
  import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';

  /** active：本页签当前是否可见。不可见不拉数据不自转（index.vue 用 tab === 'star' 喂进来） */
  const props = withDefaults(defineProps<{ active?: boolean }>(), { active: true });

  const graph = ref<any>({ nodes: [], links: [], categories: [] });
  const err = ref('');
  const starRef = ref<any>(null);
  /** 首屏是否已点火：没拉到数据前给个「点火中」提示，拉到后 stage 就位 */
  const bootedOnce = ref(false);
  /** 球心头像：她自己的立绘裁切图（portrait/center.png），走已有的媒体接口 */
  const avatarUrl = computed(() => memoryMediaUrl('portrait', 'center.png'));
  const picked = ref<any>(null);
  const searchKw = ref('');
  const simDays = ref(0); // 遗忘推演天数：0=现在，只改显示不改数据
  const searchHits = ref(-1);
  // 搜索必须即时生效：StarMap 自己 watch searchKw 触发重绘；
  // 打字时图在转会晃眼，先停住（draw 由 StarMap 自己 watch searchKw 触发）。
  watch(searchKw, () => {
    spin.value = false;
  });
  /** 搜索下拉：命中的条目列表，点一下直达（事实开编辑器，人/实体聚焦） */
  const searchDrops = computed(() => {
    const kw = searchKw.value.trim().toLowerCase();
    if (!kw) return [];
    return (graph.value.nodes ?? [])
      .filter((n: any) => `${n.name} ${n.raw?.v ?? ''}`.toLowerCase().includes(kw))
      // 服务端原始字段叫 category，界面层统一叫 cat——不归一的话 goHit 判不出人/实体
      .map((n: any) => ({ ...n, cat: n.category ?? 0 }))
      .sort((a: any, b: any) => (b.raw ? 1 : 0) - (a.raw ? 1 : 0) || (b.v ?? 0) - (a.value ?? 0))
      .slice(0, 8);
  });
  function goHit(n: any) {
    if (n.cat === 0 || n.kind === 'entity') {
      // 人/实体：清掉搜索词再聚焦——搜索压暗和聚焦压暗互斥，不清的话聚焦看不见
      searchKw.value = '';
      starRef.value?.setFocus(n.id);
    } else if (n.raw) {
      openEditor(n);
    }
  }
  const mode = ref<'orbit' | 'v3'>('orbit');
  const spin = ref(false); // 初始不转：等 boot 按 reduce 偏好决定
  const mapFull = ref(false);
  function toggleSpin() {
    spin.value = !spin.value;
  }
  function switchMode() {
    mode.value = mode.value === 'v3' ? 'orbit' : 'v3';
    // 从自动旋转模式切走时停住，避免两套渲染同时转
    spin.value = false;
  }

  /* ---------- 编辑事实 ---------- */
  const editing = ref<any>(null);
  const form = ref({ v: '', importance: 0.5, pinned: false });
  const saving = ref(false);
  const confirmDel = ref(false);
  const editErr = ref('');
  /** 轮询到变化时闪一下，让人知道它是活的 */
  const fresh = ref(false);

  const topicCount = computed(() => graph.value.links.filter((l: any) => l.kind === 'topic').length);

  /** 左侧信息屏：选中节点后展示什么 */
  const infoKind = computed(() => {
    const n = picked.value;
    if (!n) return '';
    if (n.cat === 0) return n.raw?.isGroup ? '群 · 关系节点' : '人 · 关系节点';
    if (n.kind === 'entity') return '实体 · 话题锚点';
    return '记忆 · ' + (graph.value.categories?.[n.category ?? 0] ?? '');
  });
  const infoRows = computed<Array<{ k: string; v: string }>>(() => {
    const n = picked.value;
    if (!n) return [];
    const raw = n.raw ?? {};
    const rows: Array<{ k: string; v: string }> = [];
    if (n.cat === 0) {
      const fc = Number(raw.factCount);
      const er = Number(raw.emoRatio);
      rows.push({ k: '事实', v: Number.isFinite(fc) ? `${fc} 条` : '—' });
      rows.push({ k: '好感', v: Number(raw.affinity ?? 0).toFixed(1) });
      if (Number.isFinite(er)) rows.push({ k: '带情绪', v: `${Math.round(er * 100)}%` });
      rows.push({ k: '最近', v: raw.at ? new Date(raw.at).toLocaleDateString('zh-CN') : '—' });
    } else if (n.kind === 'entity') {
      const cnt = (graph.value.links ?? []).filter((l: any) => l.source === n.id || l.target === n.id).length;
      rows.push({ k: '关联', v: `${cnt} 条记忆` });
    } else {
      rows.push({ k: '内容', v: String(raw.v ?? '').slice(0, 60) || '—' });
      rows.push({ k: '重要度', v: `${Math.round(Number(raw.importance ?? 0.5) * 100)}%` });
      if (raw.valence != null) rows.push({ k: '情绪', v: Number(raw.valence).toFixed(2) });
      rows.push({ k: '记录于', v: raw.at ? new Date(raw.at).toLocaleDateString('zh-CN') : '—' });
    }
    return rows;
  });

  /** 最近 16 周的记忆生长：只统计有 at 的事实，按周分桶 */
  const timeline = computed(() => {
    const WEEKS = 16;
    const now = Date.now();
    const start = now - WEEKS * 7 * 86400000;
    const buckets = new Array(WEEKS).fill(0);
    let total = 0;
    for (const n of graph.value.nodes ?? []) {
      const at = n?.raw?.at;
      if (!at || at < start) continue;
      const idx = Math.min(WEEKS - 1, Math.floor((at - start) / (7 * 86400000)));
      buckets[idx] += 1;
      total += 1;
    }
    const max = Math.max(1, ...buckets);
    const weeks = buckets.map((n, i) => {
      const d = new Date(start + (i + 1) * 7 * 86400000);
      return {
        n,
        // 用平方根压一下：某周爆量（比如 46 条）时，其它周不会被压成一条线
        h: Math.round(Math.sqrt(n / max) * 22) + (n ? 2 : 0),
        label: `${d.getMonth() + 1}/${d.getDate()}`,
      };
    });
    return { weeks, total };
  });

  /** 留存三档（清晰/淡化/沉睡，按记忆类型半衰衰减） */
  const retentionStats = computed(() => {
    const cats = graph.value.categories ?? [];
    let clear = 0;
    let fading = 0;
    let dormant = 0;
    for (const n of graph.value.nodes ?? []) {
      const at = n?.raw?.at;
      if (!at) continue; // 人/实体不参与遗忘
      const hl = HALF_LIFE[n.raw.k ?? cats[n.category] ?? ''] ?? 60;
      const age = Math.max(0, (Date.now() + simDays.value * 86400000 - at) / 86400000);
      const gist = Math.pow(2, -age / (hl * 3));
      if (gist >= 0.5) clear++;
      else if (gist >= 0.15) fading++;
      else dormant++;
    }
    return { clear, fading, dormant };
  });

  function fmtAt(t: number) {
    if (!t) return '';
    try {
      return new Date(t).toLocaleString('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
    } catch { return ''; }
  }
  function scopeText(scopes: any) {
    const arr = Array.isArray(scopes) ? scopes : [];
    return [...new Set(arr.map((s: string) => (s === 'private' ? '私聊' : '群聊')))].join('/');
  }

  function openEditor(n: any) {
    if (!n?.raw) return;
    editing.value = { ...n.raw, name: n.name };
    // 情绪：旧数据没标（null）时给「未标注」态，勾上才开始标，不硬造
    const rawValence = n.raw.valence;
    form.value = {
      v: n.raw.v,
      importance: n.raw.importance ?? 0.5,
      pinned: !!n.raw.pinned,
      markValence: typeof rawValence === 'number',
      valence: typeof rawValence === 'number' ? rawValence : 0,
    };
    confirmDel.value = false;
    editErr.value = false;
    spin.value = false;
  }

  function closeEditor() {
    editing.value = null;
    confirmDel.value = false;
    editErr.value = false;
  }

  /**
   * 拉一次数据并合并进来。
   * 关键：节点集合没变时就不重新布局——只把新值贴到原位置上（StarMap.applyData），
   * 否则每 10 秒力导向重跑一遍，图会一直跳。
   */
  async function pull() {
    const res: any = await lumiApi.memory();
    const nextGraph = res?.graph ?? { nodes: [], links: [], categories: [] };
    graph.value = nextGraph;
    const changed = starRef.value?.applyData(nextGraph) ?? false;
    if (changed) {
      fresh.value = true;
      setTimeout(() => (fresh.value = false), 2200);
    }
  }

  /** 保存 / 删除后立刻重拉，并保证图跟着变 */
  async function reload() {
    await pull();
  }

  /* 轮询：只在页面可见、且没在编辑时拉 */
  let pollTimer: any = 0;
  async function tick() {
    try {
      if (props.active && document.visibilityState === 'visible' && !editing.value && !saving.value) await pull();
    } catch {
      /* 轮询失败不打扰人，下一轮再来 */
    }
    pollTimer = setTimeout(tick, 10000);
  }

  async function submit(body: any) {
    saving.value = true;
    editErr.value = false;
    try {
      const r: any = await lumiApi.saveFact(body);
      if (r && r.ok === false) {
        editErr.value = r.message || '保存失败';
        return;
      }
      await reload();
      closeEditor();
    } catch (e: any) {
      editErr.value = `保存失败：${e?.message || e}`;
    } finally {
      saving.value = false;
    }
  }

  function onSave() {
    const cur = editing.value;
    if (!cur) return;
    if (!form.value.v.trim()) {
      editErr.value = '内容不能为空';
      return;
    }
    submit({
      peer: cur.peer,
      k: cur.k,
      oldV: cur.v,
      v: form.value.v.trim(),
      importance: form.value.importance,
      pinned: form.value.pinned,
      // 勾了才传；不传后端就不动原值（旧数据可以一直保持未标注）
      ...(form.value.markValence ? { valence: form.value.valence } : {}),
      action: 'update',
    });
  }

  function onDelete() {
    const cur = editing.value;
    if (!cur) return;
    if (!confirmDel.value) {
      confirmDel.value = true;
      return;
    }
    submit({ peer: cur.peer, k: cur.k, oldV: cur.v, action: 'delete' });
  }

  function onKey(e: KeyboardEvent) {
    if (e.key !== 'Escape') return;
    if (editing.value) { closeEditor(); return; }
    // 没在编辑时 Esc 依次退出：搜索 → 聚焦（聚焦在 StarMap 内部）
    if (searchKw.value) { searchKw.value = ''; return; }
    starRef.value?.clearFocus();
  }

  /* 首次拉数：挂载时不一定可见（页签 v-show），active 变 true 才 boot。
     booted 防重复（active 反复切换只拉一次首屏）；bootedOnce 控制占位提示。 */
  let booted = false;
  async function boot() {
    if (booted) return;
    booted = true;
    try {
      const res: any = await lumiApi.memory();
      graph.value = res?.graph ?? { nodes: [], links: [], categories: [] };

      const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      spin.value = !reduce;

      // 星图的监听/循环/绘制都在组件内部；这里只喂首屏数据
      await nextTick();
      starRef.value?.applyData(graph.value);
      bootedOnce.value = true;
    } catch (e: any) {
      err.value = `读取记忆数据失败：${e?.message || e}`;
      bootedOnce.value = true;
    }
  }

  onMounted(async () => {
    window.addEventListener('keydown', onKey);
    pollTimer = setTimeout(tick, 10000);
    if (props.active) await boot();
  });

  watch(
    () => props.active,
    (v) => {
      if (v) boot();
    },
  );

  onBeforeUnmount(() => {
    clearTimeout(pollTimer);
    window.removeEventListener('keydown', onKey);
  });
</script>

<style scoped>
  .sc {
    width: 100%;
  }
  .sc-tip {
    padding: 40px 0;
    text-align: center;
    font-size: var(--ui-fs-2);
    color: var(--ui-dim-2);
  }
  .sc-tip.is-bad {
    color: #d9534f;
  }

  /* ---------- 驾驶舱舞台：深色星空底吃满视口剩余高度 ---------- */
  .sc-stage {
    position: relative;
    display: flex;
    flex-direction: column;
    height: calc(100vh - 168px); /* 页头只剩页签条 + 刷新，约 168px */
    min-height: 560px;
    overflow: hidden;
    border-radius: var(--ui-r-m);
    background: radial-gradient(120% 100% at 50% 8%, #18223a 0%, #101a2e 52%, #0a1020 100%);
    box-shadow: 0 8px 22px rgb(12 30 48 / 22%);
  }
  /* 全屏：整舱 fixed 铺满，盖住页签条 */
  .sc-stage.is-full {
    position: fixed;
    inset: 0;
    z-index: 1200;
    height: 100vh;
    min-height: 0;
    border-radius: 0;
  }

  /* ---------- 控制条 ---------- */
  .sc-hd {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 13px 16px 10px;
    flex: none;
  }
  .sc-title {
    display: flex;
    align-items: center;
    gap: 10px;
    min-width: 0;
  }
  .sc-title b {
    font-size: var(--ui-fs-3);
    font-weight: 600;
    color: #dbeaf7;
    white-space: nowrap;
  }
  .sc-badge {
    flex: none;
    padding: 2px 9px;
    font-size: var(--ui-fs-1);
    font-family: Consolas, monospace;
    color: #6f9ab8;
    background: rgb(94 231 224 / 6%);
    border: 1px solid rgb(94 231 224 / 18%);
    border-radius: var(--ui-r-pill);
    letter-spacing: 0.5px;
  }
  .sc-badge.is-cov {
    color: #5ee7e0;
    background: rgb(94 231 224 / 10%);
    border-color: rgb(94 231 224 / 34%);
  }
  .sc-live {
    flex: none;
    font-size: var(--ui-fs-1);
    color: #5ee7e0;
    animation: sc-fade 2.2s ease;
  }
  @keyframes sc-fade {
    0% { opacity: 0; }
    12% { opacity: 1; }
    100% { opacity: 0.25; }
  }
  .sc-ctl {
    display: flex;
    gap: 4px;
    align-items: center;
    flex-wrap: wrap;
  }
  .sc-sim {
    display: inline-flex;
    gap: 2px;
    padding: 2px;
    border-radius: var(--ui-r-s);
    background: #0d1a26;
    border: 1px solid #1c2f3f;
  }
  .sc-sim button {
    border: 0;
    background: transparent;
    color: #8fa8bd;
    font-size: var(--ui-fs-1);
    padding: 2px 5px;
    border-radius: var(--ui-r-s);
    cursor: pointer;
  }
  .sc-sim button.on {
    background: #1b3f4d;
    color: #cfe4f5;
  }
  .sc-ctl button {
    min-width: 30px;
    padding: 3px 8px;
    font-size: var(--ui-fs-1);
    line-height: 1.5;
    color: #6f90aa;
    background: rgb(255 255 255 / 5%);
    border: 1px solid rgb(255 255 255 / 10%);
    border-radius: var(--ui-r-s);
    cursor: pointer;
    transition: all 0.15s;
  }
  .sc-ctl button:hover {
    color: #a8c8df;
    border-color: rgb(255 255 255 / 20%);
  }
  .sc-ctl button.on {
    color: #cbe6fa;
    background: rgb(94 231 224 / 14%);
    border-color: rgb(94 231 224 / 40%);
  }

  /* ---------- 搜索 ---------- */
  .sc-searchbox {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    margin-right: 6px;
    position: relative;
  }
  .sc-search {
    padding: 4px 10px;
    font-size: var(--ui-fs-2);
    border-radius: var(--ui-r-pill);
    border: 1px solid #2a3d52;
    background: rgb(255 255 255 / 4%);
    color: #cfe0ee;
    outline: none;
    width: 150px;
    transition: width 0.2s ease, border-color 0.15s;
  }
  .sc-search::placeholder {
    color: #5d7890;
  }
  .sc-search:focus {
    border-color: rgb(94 231 224 / 55%);
    width: 250px;
  }
  .sc-search__meta {
    font-size: var(--ui-fs-1);
    color: #5ee7e0;
    white-space: nowrap;
  }
  .sc-search__meta.is-none {
    color: #d98c8c;
  }
  .sc-search__clear {
    border: none;
    background: transparent;
    color: #8fa8bd;
    cursor: pointer;
    font-size: var(--ui-fs-3);
    line-height: 1;
    padding: 2px 6px;
    border-radius: var(--ui-r-pill);
    opacity: 0.75;
  }
  .sc-search__clear:hover {
    opacity: 1;
  }
  .sc-search-drop {
    position: absolute;
    top: calc(100% + 8px);
    right: 0;
    z-index: 30;
    display: flex;
    flex-direction: column;
    min-width: 250px;
    max-width: 320px;
    background: #101c2c;
    border: 1px solid #2a3d52;
    border-radius: var(--ui-r-s);
    padding: 5px;
    gap: 2px;
    box-shadow: 0 10px 28px rgb(0 0 0 / 40%);
  }
  .sc-search-drop button {
    display: flex;
    align-items: center;
    gap: 7px;
    width: 100%;
    border: none;
    background: transparent;
    color: #d5e4f0;
    text-align: left;
    font-size: var(--ui-fs-2);
    padding: 6px 8px;
    border-radius: var(--ui-r-s);
    cursor: pointer;
  }
  .sc-search-drop button:hover {
    background: rgb(94 231 224 / 10%);
  }
  .sc-search-drop i {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    flex: none;
  }
  .sc-search-drop b {
    font-weight: 500;
    flex: none;
  }
  .sc-search-drop em {
    font-style: normal;
    color: #7d95ab;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  /* ---------- 左侧信息屏 ---------- */
  .sc-info {
    position: absolute;
    left: 14px;
    top: 62px;
    width: 258px;
    padding: 12px 14px 14px;
    border-radius: 12px;
    background: rgb(8 16 28 / 82%);
    border: 1px solid rgb(206 232 247 / 16%);
    box-shadow: 0 12px 32px rgb(0 0 0 / 35%);
    backdrop-filter: blur(6px);
    z-index: 12;
  }
  .sc-info__hd {
    display: flex;
    align-items: center;
    gap: 7px;
    margin-bottom: 4px;
  }
  .sc-info__dot {
    width: 7px;
    height: 7px;
    border-radius: 50%;
    flex: none;
  }
  .sc-info__hd b {
    flex: 1 1 auto;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-size: 13.5px;
    color: #eaf4fb;
  }
  .sc-info__hd button {
    flex: none;
    width: 20px;
    height: 20px;
    border: 0;
    border-radius: 6px;
    background: transparent;
    color: #7d95ab;
    cursor: pointer;
    font-size: 15px;
    line-height: 1;
  }
  .sc-info__hd button:hover {
    background: rgb(255 255 255 / 8%);
    color: #cfe4f5;
  }
  .sc-info__kind {
    margin: 0 0 9px;
    font-size: 10.5px;
    color: #6f8fa8;
    letter-spacing: 0.3px;
  }
  .sc-info__dl {
    display: grid;
    grid-template-columns: 48px 1fr;
    gap: 5px 8px;
    margin: 0;
    font-size: 11.5px;
  }
  .sc-info__dl dt {
    color: #6f8fa8;
  }
  .sc-info__dl dd {
    margin: 0;
    color: #d5e4f0;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .sc-info-enter-active,
  .sc-info-leave-active {
    transition: opacity 0.18s ease, transform 0.18s ease;
  }
  .sc-info-enter-from,
  .sc-info-leave-to {
    opacity: 0;
    transform: translateX(-8px);
  }

  /* ---------- 时间轴 ---------- */
  .sc-time {
    display: flex;
    align-items: flex-end;
    gap: 10px;
    padding: 0 16px 4px;
    flex: none;
  }
  .sc-time__lab {
    flex: none;
    font-size: var(--ui-fs-1);
    color: #6f8fa8;
    padding-bottom: 2px;
  }
  .sc-time__bars {
    flex: 1 1 auto;
    display: flex;
    align-items: flex-end;
    gap: 3px;
    height: 24px;
    min-width: 0;
  }
  .sc-time__bars i {
    flex: 1 1 0;
    min-height: 2px;
    border-radius: 2px 2px 0 0;
    background: linear-gradient(180deg, rgb(206 232 247 / 70%), rgb(206 232 247 / 18%));
    opacity: 0.75;
    transition: opacity 0.15s;
  }
  .sc-time__bars i:hover {
    opacity: 1;
  }
  .sc-time__bars i.is-now {
    background: linear-gradient(180deg, #ffe0b8, rgb(255 224 184 / 25%));
  }
  .sc-time__now {
    flex: none;
    font-size: var(--ui-fs-1);
    color: #c9a077;
    padding-bottom: 2px;
  }

  /* ---------- 图例 ---------- */
  .sc-legend {
    display: flex;
    align-items: center;
    gap: 14px;
    padding: 0 16px 12px;
    font-size: var(--ui-fs-1);
    color: #7d95ab;
    flex: none;
    flex-wrap: wrap;
  }
  .sc-legend i {
    display: inline-block;
    width: 7px;
    height: 7px;
    margin-right: 5px;
    border-radius: 50%;
    vertical-align: middle;
  }
  .sc-legend__sep {
    width: 1px;
    height: 9px;
    background: #24384a;
  }
  .sc-legend i.sc-lg-ent {
    border-radius: 1px;
    background: #ffd166;
    transform: rotate(45deg) scale(0.9);
  }
  .sc-legend i.sc-lg-pin {
    background: transparent;
    border: 1px solid #ffd166;
    width: 6px;
    height: 6px;
  }
  .sc-legend i.sc-lg-fresh {
    background: rgba(143, 208, 255, 0.45);
    box-shadow: 0 0 0 1px rgba(143, 208, 255, 0.55);
  }
  .sc-legend i.sc-lg-line {
    width: 13px;
    height: 2px;
    border-radius: 1px;
    background: #5ee7e0;
    margin-bottom: 2px;
  }
  .sc-legend i.sc-lg-line.is-mention {
    background: #a9c6a0;
  }
  .sc-legend i.sc-lg-line.is-chain {
    background: #ffce8f;
  }
  .sc-legend__stat {
    margin-left: auto;
    color: #7fa3c2;
    font-variant-numeric: tabular-nums;
  }
  .sc-dotsep {
    display: inline-block;
    width: 3px;
    height: 3px;
    margin: 0 5px 2px;
    border-radius: 50%;
    background: #33506a;
  }

  /* ---------- 宇宙视图 ---------- */
  .sc-universe {
    position: relative;
    flex: 1 1 auto;
    min-height: 0;
  }

  /* ---------- 编辑弹窗（与面板弹窗同构，配色随面板主题） ---------- */
  .sc-mask {
    position: fixed;
    inset: 0;
    z-index: 1300;
    display: flex;
    align-items: center;
    justify-content: center;
    background: rgb(9 20 32 / 45%);
  }
  .sc-dialog {
    width: 440px;
    max-width: calc(100vw - 40px);
    max-height: min(84vh, 680px);
    overflow: auto;
    padding: 18px 20px 16px;
    border-radius: var(--ui-r-m);
    background: var(--g-card-bg, #fff);
    box-shadow: 0 24px 60px rgb(8 24 40 / 28%);
  }
  .sc-dialog__hd {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 10px;
    margin-bottom: 14px;
  }
  .sc-dialog__hd b {
    font-size: 14px;
    color: var(--ui-text);
  }
  .sc-dialog__hd span {
    font-size: var(--ui-fs-1);
    color: var(--g-text-mute, var(--ui-dim-2));
    font-family: Consolas, monospace;
  }
  .sc-src {
    margin: 10px 0 14px;
    padding: 10px 12px;
    border: 1px solid var(--ui-line-soft);
    border-radius: var(--ui-radius-s);
    background: var(--ui-faint);
  }
  .sc-src__hd {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 8px;
    color: var(--ui-dim);
    font-size: var(--ui-fs-xs);
  }
  .sc-src__hd b {
    margin-right: 2px;
    color: var(--ui-text);
    font-weight: 600;
  }
  .sc-src__tag {
    padding: 1px 7px;
    border: 1px solid var(--ui-chip-line);
    border-radius: var(--ui-radius-pill);
    background: var(--ui-chip-bg);
    color: var(--ui-dim);
    font-size: 11px;
  }
  .sc-src__tag.is-ok { color: var(--ui-ok); }
  .sc-src__tag.is-bad { color: var(--ui-err); }
  .sc-src__tag.is-off { color: var(--ui-warn); }
  .sc-src__tag.is-ask { color: var(--ui-accent); }
  .sc-src__q {
    margin: 8px 0 0;
    padding-left: 10px;
    border-left: 2px solid var(--ui-line);
    color: var(--ui-text);
    font-size: 12px;
    line-height: 1.6;
  }
  .sc-src__meta {
    display: flex;
    gap: 12px;
    margin-top: 6px;
    color: var(--ui-dim);
    font-size: 11px;
  }
  .sc-field {
    display: block;
    margin-bottom: 14px;
  }
  .sc-field > span {
    display: block;
    margin-bottom: 6px;
    font-size: 11.5px;
    color: var(--g-text-sub, #4b5563);
  }
  .sc-field > span b {
    margin-left: 6px;
    font-family: Consolas, monospace;
    color: var(--ui-accent);
  }
  .sc-field textarea {
    width: 100%;
    padding: 8px 10px;
    font-size: 12.5px;
    line-height: 1.6;
    font-family: inherit;
    color: var(--ui-text);
    background: transparent;
    border: 1px solid rgb(0 0 0 / 12%);
    border-radius: var(--ui-r-s);
    resize: vertical;
  }
  .sc-field textarea:focus {
    outline: none;
    border-color: var(--ui-accent);
    box-shadow: 0 0 0 3px rgb(47 134 196 / 12%);
  }
  .sc-field input[type='range'] {
    width: 100%;
    accent-color: var(--ui-accent);
  }
  .sc-field em {
    display: block;
    margin-top: 4px;
    font-style: normal;
    font-size: var(--ui-fs-1);
    text-align: right;
    color: var(--g-text-mute, var(--ui-dim-2));
  }
  .sc-check {
    display: flex;
    align-items: center;
    gap: 8px;
    font-size: var(--ui-fs-2);
    color: var(--g-text-sub, #4b5563);
    margin-bottom: 12px;
  }
  .sc-edit-err {
    margin: 10px 0 0;
    font-size: 11.5px;
    color: #d9534f;
  }
  .sc-dialog__ft {
    display: flex;
    align-items: center;
    gap: 8px;
    margin-top: 16px;
  }
  .sc-sp {
    flex: 1;
  }
  .sc-btn {
    padding: 6px 14px;
    font-size: var(--ui-fs-2);
    border-radius: var(--ui-r-s);
    border: 1px solid rgb(0 0 0 / 10%);
    background: transparent;
    color: var(--g-text-sub, #4b5563);
    cursor: pointer;
    transition: all 0.15s;
  }
  .sc-btn:hover {
    border-color: rgb(0 0 0 / 22%);
  }
  .sc-btn.is-primary {
    color: #fff;
    background: var(--ui-accent);
    border-color: var(--ui-accent);
  }
  .sc-btn.is-primary:hover {
    background: #18506f;
  }
  .sc-btn.is-primary:disabled {
    opacity: 0.6;
    cursor: not-allowed;
  }
  .sc-btn.is-danger {
    color: #d9534f;
    border-color: rgb(217 83 79 / 35%);
  }
  .sc-btn.is-danger.armed {
    color: #fff;
    background: #d9534f;
    border-color: #d9534f;
  }

  @media (max-width: 1100px) {
    .sc-stage {
      height: calc(100vh - 220px);
    }
    .sc-hd {
      flex-direction: column;
      align-items: flex-start;
    }
  }
</style>
