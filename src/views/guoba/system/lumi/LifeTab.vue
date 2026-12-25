<!--
  「生活」

  主轴 = 一条 8px 的时间胶囊轴（06:00–24:00，1h = 26px，轴高 468px），
  文字在轴外独立一列，按密度分三级（L0 两行 / L1 一行 / L2 内联注释）。
  侧栏 = 顶部读数 chips + 8 张指标卡（心情 / 心事 / 在读 / 上课 / 世界 / 以前 / 话题 / 刷到，
  四行两列；外壳透明，卡片自己就是纸）。

  ⚠️ 死约束：26px/h × 18h = 468px = 52px(2h) × 9 档刻度。
     改 PXH 必须同时改 STEP 与 AXIS_H，否则刻度线与胶囊错位。

  透明度分档口诀（全文件唯一依据）：
    4% 只配 chip（chip 自带 18% 描边托底）；7% 配行底（无描边）；14% 起才配数据填充。
    禁止：border-left 色条 / 已过块满宽底 / 心情负值用 --ui-err / 数据轨用 4%~7%。

  时间基准统一 data.at：拉取成功时记 (at, 单调时钟)，之后每 60s 用
  「at + 已过时长」推进 now —— 不受浏览器改表影响，页面上「此刻」仍在走。
-->
<template>
  <section class="life" aria-label="生活">
    <header class="life__hd">
      <div class="life__id">
        <h2>生活</h2>
        <p class="life__date">
          {{ dayLabel }}
          <span v-if="data && isStale" class="life__stale">非今日数据 · 今天 {{ todayLabel }}</span>
        </p>
      </div>
      <button type="button" class="life__refresh" :aria-busy="loading" :disabled="loading" @click="load()">{{ loading ? '刷新中…' : '刷新' }}</button>
    </header>

    <!-- 失败保留旧数据，错误条挂顶部 -->
    <div v-if="err" class="life__err" role="alert">
      <span class="life__err-t">读取失败：{{ err }}</span>
      <button type="button" class="life__retry" @click="load()">重试</button>
    </div>

    <div v-if="showSkeleton" class="sk" aria-hidden="true">
      <div class="sk__b sk__b--axis"></div>
      <div class="sk__b"></div>
      <div class="sk__b"></div>
    </div>

    <div v-else-if="!data" class="life__nil">还没有读到她的日程。</div>

    <template v-else>
      <div class="life__body">
        <!-- ───────── 主轴 ───────── -->
        <div class="tl">
          <div class="tl__head">
            <span class="tl__hd-l">
              {{ axisWord }}
              <!-- 她自己排的 vs 程序抽的：没这一枚，界面上看不出这个区别 -->
              <i v-if="planSelf" class="tl__self" :title="planTip">她自己排的</i>
              <i v-else-if="planItems.length" class="tl__self is-auto" :title="planAutoTip">抽的</i>
            </span>
            <span class="tl__hd-r">
              <!-- 时间读数搬到这里：横线只留轴槽内 22px，不再横穿整行文字 -->
              <span v-if="nowTop !== null" class="tl__nowtag">现在 {{ hhmm(nowHour) }}</span>
              <span class="tl__legend" aria-hidden="true"> <i class="is-past"></i>已过 <i class="is-now"></i>此刻 <i class="is-future"></i>未到 </span>
            </span>
          </div>

          <p v-if="sleepLine" class="tl__sleep">{{ sleepLine }}</p>
          <p v-if="planModeLine" class="tl__mode">{{ planModeLine }}</p>

          <div v-if="!narrow">
            <div v-if="planItems.length" class="tl__scale">
              <div class="tl__track" :style="{ height: AXIS_H + 'px', '--step': STEP + 'px' }">
                <!-- 刻度尺：hard-stop repeating-linear-gradient 是唯一允许的"渐变" -->
                <div class="tl__rule" aria-hidden="true"></div>
                <!-- 轴中线：1px solid --ui-line，全程不断 -->
                <div class="tl__axis" aria-hidden="true"></div>

                <!-- 空档不标。真人日程表上"没安排"就是白的，不是一条写着
                     「空 2 时 3 分」的事件——那等于把休息当成异常报出来。
                     而且旧实现用「取最长的两处」这个魔数，于是 30 分钟的空不标、
                     2 小时的空标出来，视觉上忽有忽无，看着像渲染坏了。 -->

                <!-- 胶囊：≥23 分钟 -->
                <i v-for="c in tl.caps" :key="c.key" class="cap" :class="'is-' + c.phase" :style="{ top: c.top + 'px', height: c.height + 'px' }"></i>
                <!-- tick：<23 分钟，3×8，绝不省略 -->
                <i v-for="t in tl.ticks" :key="t.key" class="tick" :class="'is-' + t.phase" :style="{ top: t.top + 'px' }"></i>

                <!-- 文字列（轴外） -->
                <div v-for="r in tl.rows" :key="r.key" class="row" :class="['is-' + r.phase, 'lvl-' + r.level]" :style="{ top: r.center + 'px' }">
                  <div class="row__main">
                    <div class="row__lead">
                      <time class="row__t" :datetime="hhmm(r.from)">{{ hhmm(r.from) }}–{{ hhmm(r.to) }}</time>
                      <b class="row__what">{{ r.what }}</b>
                      <!-- 对账标记：这三枚是整套排班里唯一的反馈。
                           没有它们，计划永远只是"意图"——做了和没做长得一模一样。 -->
                      <i v-if="r.done === true" class="row__mark is-done" title="做到了">✓</i>
                      <i v-else-if="r.done === false" class="row__mark is-miss" title="没做成">✗</i>
                      <i v-else-if="r.done === 'skip'" class="row__mark is-skip" title="她自己说了不做">没做</i>
                      <!-- ? = 信号缺失，不是没做。跟 ✗ 分开，免得假失败喂给减负判定 -->
                      <i v-else-if="r.done === '?'" class="row__mark is-unknown" title="没有可靠数据，不算失败">?</i>
                      <span v-if="r.level === 'L1' && r.note" class="row__inline">· {{ r.note }}</span>
                      <i v-if="r.phase === 'now'" class="row__pill">进行中</i>
                      <!-- 可见文字「进行中」是 now 的唯一状态源；past/future 无可见状态词，继续靠 sr 补 -->
                      <span v-if="r.phase !== 'now'" class="sr">{{ phaseWord(r.phase) }}</span>
                    </div>
                    <div v-if="r.level === 'L0' && (r.note || r.phase === 'now')" class="row__sub">
                      <p class="row__note"
                        >{{ r.note }}<span v-if="r.stop" class="row__stop">　→ {{ r.stop }}</span></p
                      >
                      <span v-if="r.phase === 'now'" class="row__left">还剩 {{ leftWord(r.leftMin) }} 分</span>
                    </div>
                  </div>
                  <!-- L2：挂在本行正文下方 4px，不占行高 -->
                  <span v-for="(a, i) in r.annos" :key="i" class="anno">{{ a }}</span>
                </div>

                <!-- 此刻线：1px 蓝，只在轴槽内（12px → 34px），不越过文字列起点 36px -->
                <div v-if="nowTop !== null" class="nowline" :style="{ top: nowTop + 'px' }"></div>

                <p v-if="!planItems.length" class="tl__blank"> 今天还没排。她只要说一句话，计划就会生成（或早上 08:05 她自己排）。 </p>
              </div>
            </div>
            <div v-else class="tl__empty">{{ axisWord }}还没排。说一句话，或等 08:05 她自己排。</div>
          </div>

          <!-- 窄屏：3px 状态刻度 + 内联时间 -->
          <ol v-else class="cmp">
            <li v-for="e in tl.all" :key="e.key" class="cmp__row">
              <i class="cmp__band" :class="'is-' + e.phase" aria-hidden="true"></i>
              <time class="cmp__t" :datetime="hhmm(e.from)">{{ hhmm(e.from) }}–{{ hhmm(e.to) }}</time>
              <b class="cmp__what">{{ e.what }}</b>
              <span v-if="e.phase !== 'now'" class="sr">{{ phaseWord(e.phase) }}</span>
              <i v-else class="cmp__state">进行中</i>
            </li>
            <li v-if="!tl.all.length" class="cmp__nil">{{ axisWord }}还没排。</li>
          </ol>

          <p class="tl__foot"> 计划是意图，不是已经做完的事——没到点，她不会说「我看完了」。 </p>
        </div>

        <!-- ───────── 侧栏：顶部读数 + 7 张指标卡 ───────── -->
        <aside class="side" aria-label="她的状态">
          <p v-if="showIntro" class="side__intro">这些会随她的一天慢慢长出来——说句话、上节课，这一栏就会一点点亮。</p>

          <!-- 顶部读数：卡内同源数据的视觉冗余，故不进读屏树、不加 aria-live（60s 轮询会每分钟打断） -->
          <div v-if="worldSum || moodBase" class="side__chips" aria-hidden="true">
            <span v-if="worldSum" class="ui-chip"><i class="side__chip-dot is-ok"></i>世界接住 {{ worldReplied }}</span>
            <span v-if="worldSum" class="ui-chip"><i class="side__chip-dot"></i>没接 {{ worldNo }}</span>
            <span v-if="moodBase" class="ui-chip"><i class="side__chip-dot is-warm"></i>心情底子 {{ moodSign }}{{ moodAbs }}</span>
          </div>

          <div v-if="filledCount" class="side__cards">
            <!-- 1 心情底子 -->
            <section class="side__grp side__card">
              <h3 class="side__hd">心情底子</h3>
              <div class="mood__scale" aria-hidden="true">
                <i class="mood__zero"></i>
                <i class="mood__dot" :class="moodCls" :style="{ left: moodLeft }"></i>
              </div>
              <div v-if="moodBase" class="mood__foot">
                <p class="mood__num">
                  <em v-if="moodSign" class="mood__sign">{{ moodSign }}</em
                  >{{ moodAbs }}
                </p>
                <p class="mood__note">{{ moodBase.note || '没写原因' }}</p>
              </div>
              <p v-else class="side__gap">她今天还没表过态——先让一天过一会儿。</p>
            </section>

            <!-- 2 她的心事 -->
            <section class="side__grp side__card">
              <h3 class="side__hd">她的心事</h3>
              <ul v-if="wishRows.length" class="wish">
                <li v-for="(w, i) in wishRows" :key="w.id || i">
                  <p class="wish__v">{{ w.v }}</p>
                  <p v-if="w.why" class="wish__why">{{ w.why }}</p>
                </li>
              </ul>
              <p v-else class="side__gap">她还在等一件想弄明白的事。</p>
            </section>

            <!-- 3 在读：书名 / 进度 / 她自己写的那句话，都来自 reading.json 与 books/manifest.json -->
            <section class="side__grp side__card">
              <h3 class="side__hd">在读</h3>
              <template v-if="readingRow.title">
                <p class="bk__t">
                  《{{ readingRow.title }}》<span class="bk__a">{{ readingRow.author }}</span>
                </p>
                <div class="bk__bar" aria-hidden="true"><i :style="{ width: readingBarPct }"></i></div>
                <div class="bk__n">
                  <span>{{ readingK }}</span>
                  <b>{{ readingRow.pct }}%</b>
                </div>
                <template v-if="readingLine">
                  <p class="bk__line">「{{ readingLine.line }}」</p>
                  <p class="bk__when">{{ clockOf(readingLine.at) }} 写下 · 已读 {{ readingRow.chunks }} 段</p>
                </template>
                <p v-else class="side__gap">书翻开了，还没写下什么。</p>
                <!-- 她的作品：读书读出来的关系图，点亮几个就是读到几个 -->
                <a
                  v-if="atlasRow"
                  class="bk__work"
                  :href="atlasRow.url"
                  target="_blank"
                  rel="noopener"
                  :title="`《${atlasRow.book}》${atlasRow.nodes} 人 / ${atlasRow.edges} 条关系，她读到 ${atlasRow.pct}%`"
                >
                  她画的关系图《{{ atlasRow.book }}》· 点亮 {{ atlasRow.met }}/{{ atlasRow.nodes }} 人 ↗
                </a>
              </template>
              <p v-else class="side__gap">书架上 {{ readingRow.shelfCount || 0 }} 本，她还没翻开——{{ readingRow.shelfNames?.slice(0, 2).join('、') || '等一本书' }}。</p>
            </section>

            <!-- 4 上课学到 -->
            <section class="side__grp side__card">
              <h3 class="side__hd">上课学到</h3>
              <template v-if="studyAll.length">
                <!-- 今天那条：只靠 15px 字号 + 上下留白拉层级，不加任何左侧竖线 -->
                <figure v-if="studyToday" class="st st--today">
                  <span class="st__src"><i class="st__dot" :class="dotCls(studyToday.source)"></i>{{ srcWord(studyToday.source) }}</span>
                  <blockquote class="st__quote">{{ studyToday.learned }}</blockquote>
                </figure>

                <template v-if="studyRest.length">
                  <button type="button" class="st__fold" :aria-expanded="studyOpen" @click="studyOpen = !studyOpen">近 7 天 ({{ studyRest.length }})</button>
                  <ul v-show="studyOpen" class="st__list">
                    <li v-for="(d, i) in studyRest" :key="d.day || i" class="st">
                      <span class="st__src">
                        <i class="st__dot" :class="dotCls(d.source)"></i>{{ mmdd(d.day) }}<template v-if="d.source"> · {{ srcWord(d.source) }}</template>
                      </span>
                      <span class="st__v">{{ d.learned }}</span>
                    </li>
                  </ul>
                </template>
              </template>
              <p v-else class="side__gap">15:30 那节还没开始——或者你喊她「#荧 上课」。</p>
            </section>

            <!-- 4 世界怎么回的 -->
            <section class="side__grp side__card">
              <h3 class="side__hd">世界怎么回的</h3>
              <div class="w__bar" aria-hidden="true">
                <i class="w__ok" :style="{ width: worldOkPct }"></i>
                <i class="w__no"></i>
              </div>
              <div class="w__n">
                <span
                  >接住 <b>{{ worldReplied }}</b></span
                >
                <span
                  >没接 <b>{{ worldNo }}</b></span
                >
              </div>
              <ul v-if="worldRecent.length" class="w__recent">
                <li v-for="(r, i) in worldRecent" :key="r.at || i">
                  <span class="w__time">{{ stampOf(r.at) }}</span>
                  <p class="w__quote">「{{ r.mine }}」</p>
                </li>
              </ul>
              <p v-if="!worldRecent.length" class="side__gap">今天还没人跟她搭话呢。</p>
              <p v-else-if="!worldSum" class="w__old">今天还没有；上面是前几天的。</p>
            </section>

            <!-- 5 以前的你 -->
            <section class="side__grp side__card">
              <h3 class="side__hd">以前的你</h3>
              <template v-if="selfRow">
                <p v-if="selfRange" class="span__lb">{{ selfRange }}</p>
                <div class="span__line" aria-hidden="true">
                  <i class="span__dot"></i>
                  <i class="span__dot"></i>
                </div>
                <p class="self__line">{{ selfRow.line || '——' }}</p>
              </template>
              <p v-else class="side__gap">日记攒够 21 天、又隔开两周，这儿会长出一段「以前的你」。</p>
            </section>

            <!-- 6 兴趣：左边实刷（视频口径，占比合计 100%）、右边设定（配置里写的方向）。
                 两个口径必须并排——只放实刷会显得「她就这口味」，只放设定则是自欺。 -->
            <section class="side__grp side__card">
              <h3 class="side__hd">
                兴趣
                <span v-if="interestMeta" class="in__meta">{{ interestMeta }}</span>
              </h3>
              <div v-if="interestReal.length" class="in">
                <div class="in__col">
                  <p class="in__lb">实刷 · 近 {{ interestWindow }} 天</p>
                  <ul class="in__list">
                    <li v-for="t in interestReal" :key="t.topic">
                      <span class="in__k" :title="`${t.topic}　${t.share}%　±${t.pm} 个百分点　命中 ${t.n} 条`">{{ t.topic }}</span>
                      <span class="in__bar" aria-hidden="true"><i :style="{ width: t.pct }"></i></span>
                      <span class="in__v">{{ t.share }}%</span>
                    </li>
                  </ul>
                </div>
                <div v-if="interestSet.length" class="in__col">
                  <p class="in__lb">设定 · 配置里写的</p>
                  <ul class="in__list in__list--set">
                    <li v-for="s in interestSet" :key="s.name" :class="{ 'is-zero': !s.n }">
                      <span class="in__k" :title="s.n ? `${s.name}：${s.n} 条` : `${s.name}：一次都没刷到`">{{ s.name }}</span>
                      <span class="in__v">{{ s.n ? `${s.share}%` : '0' }}</span>
                    </li>
                  </ul>
                </div>
              </div>
              <p v-if="interestNever.length" class="in__foot">设定里 {{ interestNever.length }} 项一次没刷到：{{ interestNever.join('、') }}</p>
              <p v-if="interestLearned" class="in__foot">她学到的（你愿意接的话）：{{ interestLearned }}</p>
              <p v-if="!interestReal.length" class="side__gap">她还没刷够——这里会长出她真正在看什么。</p>
            </section>
          </div>
        </aside>
      </div>

      <!-- ───────── 今天刷到的：通栏，一条不省（侧栏放不下 10 条） ───────── -->
      <section v-if="watchRows.length" class="wband" aria-label="她最近刷到的">
        <div class="wband__hd">
          <h3 class="wband__t">她最近刷到的</h3>
          <span class="wband__n">{{ watchDayLabel }} · {{ watchRows.length }} 条{{ watchStatText }}</span>
          <button type="button" class="wband__more" @click="emit('goto-memory')">在记忆里看全部 ↗</button>
        </div>
        <ul class="wband__list">
          <li v-for="(w, i) in watchRows" :key="w.at || i" class="wcard">
            <p class="wcard__t" :title="w.title || w.v">{{ w.title || w.v }}</p>
            <p v-if="w.content" class="wcard__s">{{ w.content }}</p>
            <!-- 她为什么点进去：摄入时她自己写的，比摘要更能看出她是什么口味 -->
            <p v-if="w.why" class="wcard__why">{{ w.why }}</p>
            <div class="wcard__m">
              <span class="wcard__src">{{ watchSrc(w.source) }}</span>
              <span class="wcard__time">{{ clockOf(w.at) }}</span>
              <span v-if="w.used" class="wcard__used">提过</span>
              <a v-if="w.url" class="wcard__go" :href="w.url" target="_blank" rel="noopener">原片 ↗</a>
            </div>
          </li>
        </ul>
      </section>
    </template>
  </section>
</template>

<script setup lang="ts">
  import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
  import { lumiApi, type LumiLife } from './api';
  import { usePolling } from './usePolling';

  const props = defineProps<{ active?: boolean }>();
  const emit = defineEmits<{ (e: 'goto-memory'): void }>();

  /* ── 轴常量：32px/h × 18h = 576px；刻度 64px(2h) × 9 档 = 576px（三者同生共死） ── */
  const H0 = 6;
  const H1 = 24;
  const PXH = 32;
  const AXIS_H = PXH * (H1 - H0); // 576
  const STEP = PXH * 2; // 64
  const MIN_CAP = 10; // 胶囊最短
  const TICK_MIN = 23; // 短于此降为 3×8 tick
  const GAP_L0 = 40; // 相邻两行「中心距」≥ 40px 才各占一行
  const GAP_L1 = 26; // ≥ 26px 压成一行；再近就降成上一行的注释

  type Phase = 'past' | 'now' | 'future';
  type Level = 'L0' | 'L1' | 'L2';

  interface EvRow {
    key: string;
    from: number;
    to: number;
    what: string;
    note: string;
    /** 对账：true 做了 / false 没做 / 'skip' 自己说了不做 / null 还没到点 */
    done: true | false | 'skip' | '?' | null;
    /** 退出条件：做到哪儿就停 */
    stop: string;
    phase: Phase;
    kind: 'cap' | 'tick';
    top: number;
    height: number;
    center: number;
    level: Level;
    leftMin: number;
    annos: string[];
  }

  const data = ref<LumiLife | null>(null);
  const loading = ref(false);
  const firstDone = ref(false);
  const err = ref('');
  const studyOpen = ref(false);

  const anchor = ref({ at: Date.now(), mono: Date.now() });
  const nowMs = ref(Date.now());

  const narrow = ref(false);
  let mq: MediaQueryList | null = null;
  let clockTimer: number | undefined;

  function onMq(e: MediaQueryListEvent) {
    narrow.value = e.matches;
  }

  /* ── 时间工具 ── */
  function hourOfDay(ms: number): number {
    const d = new Date(ms);
    return d.getHours() + d.getMinutes() / 60;
  }

  function dayStrOf(ms: number): string {
    const d = new Date(ms);
    return `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
  }

  function hmOf(h: number): string {
    const total = Math.round((Number(h) || 0) * 60);
    return `${String(Math.floor(total / 60) % 24).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
  }

  const hhmm = hmOf;

  function clockOf(ms: number): string {
    const d = new Date(Number(ms) || 0);
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  }

  /**
   * 回音时间：跨天必须带日期。
   * 以前只显示 HH:MM，昨天那几句挂在今天这张卡里，底下又跟一句
   * 「今天还没人跟她搭话呢」——看着就像系统把内心独白混进了聊天记录。
   */
  function stampOf(ms: number): string {
    const d = new Date(Number(ms) || 0);
    const p = (n: number) => String(n).padStart(2, '0');
    const hm = `${p(d.getHours())}:${p(d.getMinutes())}`;
    const day = `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}`;
    return day === String(data.value?.day || '') ? hm : `${p(d.getMonth() + 1)}-${p(d.getDate())} ${hm}`;
  }

  function clamp(v: number, lo: number, hi: number): number {
    return Math.min(hi, Math.max(lo, v));
  }

  function fmtDay(d?: string): string {
    const s = String(d || '');
    const m = /^(\d{4})(\d{2})(\d{2})$/.exec(s);
    if (m) return `${m[1]} 年 ${Number(m[2])} 月 ${Number(m[3])} 日`;
    return s || '今天';
  }

  function mmdd(s?: string): string {
    const t = String(s || '');
    const m = /^(\d{4})(\d{2})(\d{2})$/.exec(t);
    if (m) return `${m[2]}-${m[3]}`;
    const m2 = /^(\d{1,2})-(\d{1,2})$/.exec(t);
    if (m2) return `${m2[1].padStart(2, '0')}-${m2[2].padStart(2, '0')}`;
    return t;
  }

  function daysBetween(a?: string, b?: string): number {
    const pa = /^(\d{4})(\d{2})(\d{2})$/.exec(String(a || ''));
    const pb = /^(\d{4})(\d{2})(\d{2})$/.exec(String(b || ''));
    if (!pa || !pb) return 0;
    const da = Date.UTC(Number(pa[1]), Number(pa[2]) - 1, Number(pa[3]));
    const db = Date.UTC(Number(pb[1]), Number(pb[2]) - 1, Number(pb[3]));
    return Math.max(0, Math.round((db - da) / 86400000)) + 1;
  }

  /* ── 日 / 时刻（全部按 data.at 折算） ── */
  const todayStr = computed(() => dayStrOf(nowMs.value));
  const dayLabel = computed(() => fmtDay(data.value?.day));

  const dayCmp = computed(() => {
    const d = String(data.value?.day || '');
    const t = todayStr.value;
    if (!d || !t) return 0;
    return d < t ? -1 : d > t ? 1 : 0;
  });

  const isStale = computed(() => dayCmp.value !== 0);
  const axisWord = computed(() => (dayCmp.value === 0 ? '今天' : '当日'));

  // 今天这几条是不是她早上自己排的。理由是留痕：她为什么排这个、自己去搜什么
  const planSelf = computed(() => !!(data.value as any)?.plan?.self);
  const planTip = computed(() => {
    const p: any = (data.value as any)?.plan || {};
    const bits = [p.why && `她给的理由：${p.why}`, p.query && `自己去搜：${p.query}`, p.book && `挑的书：《${p.book}》`].filter(Boolean);
    return bits.length ? bits.join('　·　') : '她早上自己排的';
  });
  // 她自己没排出来时也留个记号：不然「抽的」被当成「她自己排的」，反而更误导
  const planAutoTip = computed(() => {
    const code = String((data.value as any)?.plan?.lastResult || '');
    return code && code !== 'ok' ? `她自己没排出今天这份（${code}），退回按日期抽签` : '她自己没排出今天这份，退回按日期抽签';
  });
  // 减负日 / 重置日：这一行不是"提示"，是解释——她今天排得少不是坏了，是昨天没做成。
  // 后端不透传 mode 的话，这里永远空着，减负日在界面上等于没发生。
  const planModeLine = computed(() => {
    const mode = String((data.value as any)?.plan?.mode || 'normal');
    if (mode === 'light') return '今天状态不太好，允许自己少做点。';
    if (mode === 'reset') return '连着两天没做成，今天什么都不排。';
    return '';
  });
  const nowHour = computed(() => hourOfDay(nowMs.value));

  /** 此刻线只在「今日 + 落在 06–24」才画，且只一根 */
  const nowTop = computed<number | null>(() => {
    if (!data.value || dayCmp.value !== 0) return null;
    const h = nowHour.value;
    if (h < H0 || h > H1) return null;
    return (h - H0) * PXH;
  });

  /* ── 计划 ── */
  const planItems = computed(() => {
    const raw: any[] = (data.value as any)?.plan?.items || [];
    return raw
      .map((it, i) => ({ it, i }))
      .filter(({ it }) => Number.isFinite(Number(it?.from)) && Number.isFinite(Number(it?.to)))
      .sort((a, b) => Number(a.it.from) - Number(b.it.from) || Number(a.it.to) - Number(b.it.to))
      .map(({ it, i }) => ({
        i,
        from: Number(it.from),
        to: Math.max(Number(it.to), Number(it.from)),
        what: String(it.what || ''),
        note: String(it.note || ''),
        // 对账结果：true 做了 / false 没做 / 'skip' 自己说了不做 / null 还没到点
        done: (it.done === true ? true : it.done === false ? false : it.done === 'skip' ? 'skip' : it.done === '?' ? '?' : null) as true | false | 'skip' | '?' | null,
        // 退出条件：这块做到哪儿就停。没有它，深度块会一直延长
        stop: String(it.stop || ''),
      }));
  });

  /* 轴外那一行：睡到几点。
     旧版是写死的「00:00 — 06:00 · 她还在睡，07:00 醒」——两个时间自相矛盾，
     而且她的第一段起点带漂移以后，这句话每天都是错的。 */
  const sleepLine = computed(() => {
    const first = planItems.value[0];
    if (!first) return '';
    const from = Number(first.from);
    if (!Number.isFinite(from) || from > 12) return '';
    return `00:00 — ${hhmm(from)} · 她还在睡`;
  });

  function phaseOf(from: number, to: number): Phase {
    if (dayCmp.value < 0) return 'past';
    if (dayCmp.value > 0) return 'future';
    const h = nowHour.value;
    if (h >= from && h < to) return 'now';
    return h >= to ? 'past' : 'future';
  }

  /**
   * 一次性算出轴上的全部图形与文字行。
   * 密度阶梯按「相邻两段 from 差 × 26px」判定；L2 只省文字，不省胶囊/tick。
   */
  const tl = computed(() => {
    const all: EvRow[] = [];
    const nowH = nowHour.value;

    for (const it of planItems.value) {
      if (it.to <= H0 || it.from >= H1) continue;
      const from = clamp(it.from, H0, H1);
      const to = clamp(it.to, H0, H1);
      const durMin = (to - from) * 60;
      const kind: 'cap' | 'tick' = durMin < TICK_MIN ? 'tick' : 'cap';
      const phase = phaseOf(it.from, it.to);
      all.push({
        key: `e${it.i}-${it.from}-${it.to}`,
        from: it.from,
        to: it.to,
        what: it.what,
        note: it.note,
        done: it.done,
        stop: it.stop,
        phase,
        kind,
        top: (from - H0) * PXH,
        height: kind === 'tick' ? 8 : Math.max(MIN_CAP, (to - from) * PXH),
        center: ((from + to) / 2 - H0) * PXH,
        level: 'L0',
        leftMin: phase === 'now' ? Math.max(0, Math.ceil((it.to - nowH) * 60)) : 0,
        annos: [],
      });
    }

    // 密度阶梯：按「上一行中心 → 这一行中心」的像素距离，不再按两段的起点差。
    // 老算法拿 from 差判：9:00 上课（80 分钟）和 10:20 缓冲（10 分钟）起点差 42px
    // 判成 L0，但两个中心只差 24px，两行各 40px 高，于是叠字——看起来就像
    // 「上课的副标题里混进了一句莫名其妙的话」，其实是缓冲那行压上来了。
    const rows: EvRow[] = [];
    let prevCenter: number | null = null;
    let prevRow: EvRow | null = null;
    for (const ev of all) {
      const centerGap = prevCenter === null ? Number.POSITIVE_INFINITY : ev.center - prevCenter;
      let level: Level = centerGap >= GAP_L0 ? 'L0' : centerGap >= GAP_L1 ? 'L1' : 'L2';
      // 10–23 分钟的 tick 块不给整行：轴上那枚 tick 已经表示"这里断了一下"，
      // 文字降成上一行的注释。它本来就不是一件要做的事，占整行反而挤坏前后。
      if (ev.kind === 'tick' && ev.phase !== 'now') level = 'L2';
      // 进行中永不降级：过近时降前一行
      if (ev.phase === 'now' && level !== 'L0') {
        level = 'L0';
        if (prevRow && prevRow.level === 'L0') prevRow.level = 'L1';
      }
      ev.level = level;
      if (level === 'L2' && prevRow) {
        const tail = ev.note && !ev.stop ? `：${ev.note.slice(0, 12)}` : '';
        prevRow.annos.push(`${hhmm(ev.from)}–${hhmm(ev.to)} · ${ev.what}${tail}`);
      } else {
        rows.push(ev);
        prevRow = ev;
        prevCenter = ev.center;
      }
    }

    // 空档不再标出来（旧版这里算「≥90 分钟、取最长的两处」再画一条「空 X 小时」）。
    // 理由见模板里的注释：空白就是空白，标出来反而像故障。

    return {
      all,
      rows,
      caps: all.filter((e) => e.kind === 'cap'),
      ticks: all.filter((e) => e.kind === 'tick'),
    };
  });

  function phaseWord(p: Phase): string {
    return p === 'now' ? '进行中' : p === 'past' ? '已过' : '未到';
  }

  /** 倒计时文案：leftMin 现有算法不动，这里只美化到点后的显示 */
  function leftWord(n: number): string {
    if (n <= 0) return '到点了';
    return String(n);
  }

  /* ── 侧栏 ── */
  const moodBase = computed(() => (data.value as any)?.mood?.base || null);

  const moodVal = computed(() => Number(moodBase.value?.valence ?? 0));

  const moodSign = computed(() => {
    const v = moodVal.value;
    if (Math.abs(v) < 0.15) return '';
    return v > 0 ? '+' : '−';
  });

  const moodAbs = computed(() => Math.abs(moodVal.value).toFixed(2));

  const moodLeft = computed(() => `${(((clamp(moodVal.value, -1, 1) + 1) / 2) * 100).toFixed(2)}%`);

  const moodCls = computed(() => {
    const v = moodVal.value;
    if (Math.abs(v) < 0.15) return 'is-neutral';
    return v > 0 ? 'is-ok' : 'is-warm';
  });

  const wishRows = computed(() => ((data.value as any)?.wish || []).slice(0, 3));

  const studyAll = computed<any[]>(() => (data.value as any)?.study?.days || []);
  const studyToday = computed(() => {
    const d = String(data.value?.day || '');
    return studyAll.value.find((x) => String(x.day) === d) || null;
  });
  const studyRest = computed(() => studyAll.value.filter((x) => String(x.day) !== String(data.value?.day || '')));

  function srcWord(s?: string): string {
    return s ? (s === 'subtitle' ? '字幕' : '标题') : '';
  }

  function dotCls(s?: string): string {
    return s === 'subtitle' ? 'is-solid' : 'is-hollow';
  }

  function watchSrc(s?: string): string {
    if (!s) return '视频';
    if (s === 'bilibili') return 'B站';
    if (s === 'douyin') return '抖音';
    return String(s);
  }

  const watchRows = computed(() => {
    const arr = (data.value as any)?.watch || [];
    // 通栏带能横向摊开，今天刷的 10 条全给（后端已按当天筛过）
    return Array.isArray(arr) ? arr.slice(0, 10) : [];
  });

  /** 这批是「今天」还是某天（watch.json 每条都带 day 字符串）
   *  跨天时别硬写某一天：没有新视频就退回全库，那时首条的 day 会骗人（显示 11月16日 却在列 11月15 的） */
  const watchDayLabel = computed(() => {
    const rows = watchRows.value as any[];
    const days = new Set(rows.map((r) => String(r.day || '')).filter(Boolean));
    if (days.size > 1) return '最近';
    return String((rows[0] as any)?.day || '今天');
  });

  /** 刷到的平台分布 + 有没有真拿去开口：刷了十条一条没提，跟刷了就聊是两件事 */
  const watchStatText = computed(() => {
    const rows = watchRows.value as any[];
    if (!rows.length) return '';
    const bySrc: Record<string, number> = {};
    for (const r of rows) {
      const k = watchSrc(r.source);
      bySrc[k] = (bySrc[k] || 0) + 1;
    }
    const parts = Object.entries(bySrc)
      .sort((a, b) => b[1] - a[1])
      .map(([k, n]) => `${k} ${n}`);
    const said = rows.filter((r) => r.used).length;
    return ` · ${parts.join(' / ')}${said ? ` · 提过 ${said} 条` : ' · 一条都还没提过'}`;
  });

  /** 她的作品：atlas 目录里最新那张图（后端读盘，没做过就是 null） */
  const atlasRow = computed(() => ((data.value as any)?.atlas ?? null) as LumiLife['atlas']);

  /* ── 在读：reading.json 的真实进度（后端算好 pct / chunks / 她写下的原话） ── */
  const readingRow = computed<any>(() => (data.value as any)?.reading || {});
  const readingLine = computed<any>(() => (readingRow.value?.lines || [])[0] || null);
  /** 千字读数：3.0 / 120 千字 */
  const readingK = computed(() => {
    const r = readingRow.value;
    if (!r?.chars) return '';
    const k = (n: number) => (n / 1000).toFixed(1);
    return `${k(Number(r.offset) || 0)} / ${k(Number(r.chars))} 千字`;
  });
  const readingBarPct = computed(() => {
    const p = Number(readingRow.value?.pct) || 0;
    // 留 1.5% 起点，否则 0% 时进度条整条是空的，看不出「这本书已经翻开」
    return `${Math.max(1.5, Math.min(100, p))}%`;
  });

  const worldReplied = computed(() => Number((data.value as any)?.world?.today?.replied) || 0);
  const worldNo = computed(() => Number((data.value as any)?.world?.today?.noReply) || 0);
  const worldSum = computed(() => worldReplied.value + worldNo.value);
  const worldOkPct = computed(() => (worldSum.value ? `${(worldReplied.value / worldSum.value) * 100}%` : '0%'));
  const worldRecent = computed<any[]>(() => ((data.value as any)?.world?.recent || []).slice(0, 3));

  const selfRow = computed(() => ((data.value as any)?.selftime || [])[0] || null);

  const selfRange = computed(() => {
    const r: any = selfRow.value;
    if (!r?.from || !r?.to) return '';
    const n = daysBetween(r.from, r.to);
    const head = `${mmdd(r.from)} → ${mmdd(r.to)}`;
    return n > 0 ? `${head} · ${n} 天` : head;
  });

  /* 兴趣：实刷（taste.json，占比合计 100%）+ 设定（config.video.interests）两栏并排。
     条长按「榜首=88%」归一化——绝对占比最高的也只有 16%，按 100% 画会全成一截短线；
     真实百分比写在右侧数字里，条只负责排序感。 */
  const interest = computed<any>(() => (data.value as any)?.interest || {});
  const interestWindow = computed(() => Number(interest.value.windowDays) || 30);
  const interestReal = computed(() => {
    const items: any[] = Array.isArray(interest.value.items) ? interest.value.items.slice(0, 6) : [];
    const max = Math.max(1, ...items.map((t) => Number(t.share) || 0));
    return items.map((t) => ({
      topic: String(t.topic || '—'),
      share: Number(t.share) || 0,
      n: Number(t.n) || 0,
      pm: Number(t.pm) || 0,
      pct: `${Math.min(88, ((Number(t.share) || 0) / max) * 100).toFixed(1)}%`,
    }));
  });
  const interestSet = computed<any[]>(() => {
    const rows: any[] = Array.isArray(interest.value.set) ? interest.value.set : [];
    return rows.map((s) => ({ name: String(s.name || '—'), share: Number(s.share) || 0, n: Number(s.n) || 0 }));
  });
  const interestNever = computed<string[]>(() => (Array.isArray(interest.value.never) ? interest.value.never.map(String) : []));
  /** 她学到的（哪类话题对方愿意接）：topic-weight.json 没有时就是空，整行不显示 */
  const interestLearned = computed(() => {
    const rows: any[] = Array.isArray(interest.value.learned) ? interest.value.learned : [];
    return rows
      .slice(0, 3)
      .map((r) => `${r.cat} ${Number(r.w).toFixed(1)}`)
      .join('、');
  });
  const interestMeta = computed(() => {
    const rows = Number(interest.value.rows) || 0;
    if (!rows) return '';
    const cls = Number(interest.value.classified) || 0;
    return `${rows} 条 · 归类 ${cls}`;
  });

  const todayLabel = computed(() => fmtDay(todayStr.value));
  const filledCount = computed(
    () =>
      [moodBase.value, studyAll.value.length, wishRows.value.length, worldSum.value, selfRow.value, interestReal.value.length, watchRows.value.length, readingRow.value?.title].filter(Boolean).length,
  );
  const showIntro = computed(() => filledCount.value <= 1);

  /* ── 加载 ── */
  const showSkeleton = computed(() => !data.value && !err.value && (loading.value || !firstDone.value));

  function syncClock() {
    nowMs.value = anchor.value.at + (Date.now() - anchor.value.mono);
  }

  async function load() {
    if (loading.value) return;
    loading.value = true;
    try {
      const res = await lumiApi.life();
      if (res) {
        data.value = res;
        anchor.value = { at: Number(res.at) || Date.now(), mono: Date.now() };
        syncClock();
      }
      err.value = '';
    } catch (e: any) {
      // 失败保留旧数据，只挂错误条（清空整页会让人以为数据没了）
      err.value = String(e?.message || e || '未知错误');
    } finally {
      loading.value = false;
      firstDone.value = true;
    }
  }

  usePolling(async () => {
    if (props.active !== true) return;
    await load();
  }, 60_000);

  watch(
    () => props.active,
    (v) => {
      if (v) load();
    },
  );

  onMounted(() => {
    mq = window.matchMedia('(max-width: 559px)');
    narrow.value = mq.matches;
    mq.addEventListener('change', onMq);

    // 60s 重算 now：停页跨点后「进行中」不会自己走
    clockTimer = window.setInterval(syncClock, 60_000);

    if (props.active !== false) load();
  });

  onUnmounted(() => {
    if (clockTimer !== undefined) window.clearInterval(clockTimer);
    clockTimer = undefined;
    mq?.removeEventListener('change', onMq);
    mq = null;
  });
</script>

<style scoped lang="less">
  /* 绝对定位的胶囊高度是「含 padding/border 的总高」，不依赖宿主 antd 的全局重置 */
  .life,
  .life *,
  .life *::before,
  .life *::after {
    box-sizing: border-box;
  }

  .life {
    min-width: 0;
    padding: 24px 28px 40px;
    color: var(--ui-text);
  }

  /* ── 页头 ── */
  .life__hd {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: var(--ui-space-4);
    margin-bottom: var(--ui-space-3);
  }

  .life__hd h2 {
    margin: 0;
    font-size: var(--ui-fs-6);
    font-weight: 600;
    letter-spacing: 0;
    line-height: 1.2;
  }

  .life__date {
    display: flex;
    align-items: center;
    gap: var(--ui-space-2);
    margin: 6px 0 0;
    color: var(--ui-dim);
    font-size: var(--ui-fs-2);
  }

  .life__stale {
    padding: 1px 8px;
    border-radius: var(--ui-r-pill);
    background: var(--ui-chip-bg);
    box-shadow: inset 0 0 0 1px var(--ui-chip-line);
    color: var(--ui-dim-2);
    font-size: var(--ui-fs-1);
  }

  .life__refresh {
    flex: none;
    padding: 6px 14px;
    border: 0;
    border-radius: var(--ui-r-pill);
    background: var(--ui-card);
    color: var(--ui-dim);
    font-size: var(--ui-fs-2);
    box-shadow: var(--ui-elev-1);
    cursor: pointer;
    transition: color var(--ui-dur-1) var(--ui-ease);
  }

  .life__refresh:hover:not(:disabled) {
    color: var(--ui-text);
  }

  .life__refresh:focus-visible {
    outline: 2px solid var(--ui-accent);
    outline-offset: 2px;
  }

  .life__refresh:disabled {
    background: var(--ui-chip-bg);
    color: var(--ui-dim-2);
    cursor: default;
  }

  /* 错误条 / 骨架 / 空态 */
  .life__err {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--ui-space-3);
    margin-bottom: var(--ui-space-3);
    padding: 9px 14px;
    border-radius: var(--ui-r-s);
    background: var(--ui-chip-bg);
    color: var(--ui-err);
    font-size: var(--ui-fs-2);
  }

  .life__err-t {
    min-width: 0;
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
  }

  .life__retry {
    flex: none;
    padding: 3px 12px;
    border: 1px solid var(--ui-chip-line);
    border-radius: var(--ui-r-pill);
    background: var(--ui-card);
    color: var(--ui-text);
    font-size: var(--ui-fs-1);
    cursor: pointer;
  }

  .life__retry:focus-visible {
    outline: 2px solid var(--ui-accent);
    outline-offset: 2px;
  }

  .life__nil {
    padding: 40px 0;
    color: var(--ui-dim-2);
    font-size: var(--ui-fs-3);
    text-align: center;
  }

  .sk {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 340px;
    gap: 20px;
  }

  .sk__b {
    height: 132px;
    border-radius: var(--ui-r-m);
    background: var(--ui-chip-bg);
    animation: skfade 1.6s var(--ui-ease) infinite alternate;
  }

  .sk__b--axis {
    grid-row: span 2;
    height: 420px;
  }

  @keyframes skfade {
    from {
      opacity: 0.55;
    }

    to {
      opacity: 1;
    }
  }

  @media (prefers-reduced-motion: reduce) {
    .sk__b {
      animation: none;
    }
  }

  /* ── 两栏 ── */
  .life__body {
    display: grid;

    /* 侧栏随视口生长：700px 时两列各约 340px；1440 下约 620px（每列 300px）；
       下限抬到 520px，避免 1200–1300 区间把长句挤成四行 */
    grid-template-columns: minmax(0, 1fr) clamp(520px, 43vw, 700px);
    gap: var(--ui-space-5);

    /* 两栏等高：左右底边对齐，视觉上是一条方正的块 */
    align-items: stretch;
  }

  /* ── 主轴卡 ── */
  .tl {
    display: flex;
    flex-direction: column;
    min-width: 0;
    padding: 22px 26px 20px;
    border-radius: var(--ui-radius-m);
    background: var(--ui-card);
    box-shadow: var(--ui-elev-1);
  }

  .tl__head {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: var(--ui-space-3);
    color: var(--ui-dim-2);
    font-size: var(--ui-fs-1);
    letter-spacing: 0.12em;
  }

  /* 头部左侧：日期词 + 「她自己排的」 */
  .tl__hd-l {
    display: inline-flex;
    align-items: baseline;
    gap: 8px;
    min-width: 0;
  }

  .tl__self {
    padding: 1px 7px;
    border: 1px solid var(--ui-chip-line);
    border-radius: var(--ui-r-pill);
    background: var(--ui-chip-bg);
    color: var(--ui-dim);
    font-size: 11px;
    font-style: normal;
    letter-spacing: 0.04em;
    white-space: nowrap;
    cursor: help;
  }

  /* 「抽的」压暗一档：它不是状态，是"今天没排出来"的记号 */
  .tl__self.is-auto {
    border-style: dashed;
    color: var(--ui-dim-2);
    background: transparent;
  }

  /* 头部右侧：时间读数 + 图例 */
  .tl__hd-r {
    display: inline-flex;
    align-items: baseline;
    gap: 14px;
  }

  .tl__nowtag {
    color: var(--ui-accent-ink);
    font-size: var(--ui-fs-1);
    font-variant-numeric: tabular-nums;
    letter-spacing: 0;
  }

  .tl__legend {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    letter-spacing: 0;
  }

  .tl__legend i {
    width: 4px;
    height: 4px;
    margin-left: 8px;
    border-radius: 50%;
    background: var(--ui-line);
  }

  .tl__legend i.is-now {
    background: var(--ui-accent);
  }

  .tl__legend i.is-future {
    background: var(--ui-card);
    box-shadow: inset 0 0 0 1px var(--ui-line);
  }

  .tl__sleep {
    margin: 6px 0 10px;
    color: var(--ui-dim-2);
    font-size: var(--ui-fs-1);
  }

  /* 减负日：一行灰字，不弹窗不告警。她今天少做点不是故障，是账算出来的结果 */
  .tl__mode {
    margin: -2px 0 10px;
    color: var(--ui-dim-2);
    font-size: var(--ui-fs-1);
    line-height: 1.5;
  }

  .tl__scale {
    position: relative;
  }

  .tl__track {
    position: relative;
    height: 468px;
    min-width: 0;
    padding-left: 24px;
  }

  /* 刻度：轴槽内 16px 短刻线，每 2h 一根（7% 纹理性线可用） */
  .tl__rule {
    position: absolute;
    top: 0;
    left: 4px;
    width: 16px;
    height: 100%;
    background: repeating-linear-gradient(to bottom, var(--ui-line-soft) 0 1px, transparent 1px var(--step, 52px));
    pointer-events: none;
  }

  /* 轴中线：信息性的线，14% */
  .tl__axis {
    position: absolute;
    top: 0;
    bottom: 0;
    left: 12px;
    width: 1px;
    background: var(--ui-line);
  }

  .tl__blank {
    position: absolute;
    top: 50%;
    left: 36px;
    right: 0;
    transform: translateY(-50%);
    margin: 0;
    color: var(--ui-dim-2);
    font-size: var(--ui-fs-2);
    line-height: 1.7;
  }

  /* 毫无计划时的紧凑空轴占位 */
  .tl__empty {
    height: 140px;
    margin: 10px 0 0;
    border-radius: var(--ui-r-s);
    background: repeating-linear-gradient(to bottom, var(--ui-line-soft) 0 1px, transparent 1px 18px);
    background-position: center;
    background-size: 100% 18px;
    display: flex;
    align-items: center;
    justify-content: center;
    text-align: center;
    color: var(--ui-dim-2);
    font-size: var(--ui-fs-2);
    line-height: 1.7;
  }

  /* 胶囊（≥23 分钟） */
  .cap {
    position: absolute;
    left: 8px;
    width: 8px;
    border-radius: 4px;
    z-index: 2;
  }

  .cap.is-past {
    background: var(--ui-chip-line);
  }

  .cap.is-now {
    background: var(--ui-accent);
    box-shadow: 0 0 0 4px var(--ui-accent-soft);
  }

  .cap.is-future {
    background: var(--ui-card);
    box-shadow: inset 0 0 0 1px var(--ui-chip-line);
  }

  /* tick（<23 分钟）：3×8，居中在轴心，绝不省略 */
  .tick {
    position: absolute;
    left: 10.5px;
    width: 3px;
    height: 8px;
    margin-top: -4px;
    border-radius: 2px;
    background: var(--ui-chip-line);
    z-index: 2;
  }

  .tick.is-now {
    background: var(--ui-accent);
  }

  .tick.is-future {
    background: var(--ui-card);
    box-shadow: inset 0 0 0 1px var(--ui-chip-line);
  }

  /* 文字列 */
  .row {
    position: absolute;
    left: 36px;
    right: 0;
    transform: translateY(-50%);
    z-index: 3;
  }

  .row__main {
    display: flex;
    flex-direction: column;
    justify-content: center;
    min-height: 40px;

    /* 宽轴（侧栏 700px 时轴约 950px）下把文字块收在 640px 内，注释后面紧跟读数 */
    max-width: 640px;
    border-radius: 8px;
  }

  .row.lvl-L1 .row__main {
    min-height: 22px;
  }

  /* 此刻行不再整行染色：蓝只留给轴内胶囊 + 此刻线 + 现在标签（同一语义簇） */
  .row.is-now .row__main {
    padding: 4px 10px;
    background: transparent;
  }

  .row__lead {
    display: flex;
    align-items: baseline;
    gap: 6px;
    min-width: 0;
  }

  .row__t {
    flex: none;
    color: var(--ui-dim-2);
    font-size: var(--ui-fs-2);
    font-weight: 500;
    font-variant-numeric: tabular-nums;
  }

  .row__what {
    min-width: 0;
    overflow: hidden;
    color: var(--ui-text);
    font-size: var(--ui-fs-4);
    font-weight: 600;
    line-height: 1.4;
    white-space: nowrap;
    text-overflow: ellipsis;
  }

  .row.is-past .row__what {
    color: var(--ui-text);
  }

  .row.is-future .row__what {
    color: var(--ui-dim);
    font-weight: 500;
  }

  /* 对账标记。刻意做得很小：它不是 KPI，只是"这件事发生过没有"的一个记号。
     用色也克制——做成了用中性，没做成才用一点警示色，不做大红大绿。 */
  .row__mark {
    flex: 0 0 auto;
    margin-left: 6px;
    font-size: var(--ui-fs-2);
    font-style: normal;
    line-height: 1;
  }

  .row__mark.is-done {
    color: var(--ui-ok, #2f7d4f);
  }

  .row__mark.is-miss {
    color: var(--ui-warn, #b4553a);
  }

  .row__mark.is-skip {
    color: var(--ui-dim);
    font-size: var(--ui-fs-1);
  }

  .row__mark.is-unknown {
    color: var(--ui-dim);
    font-weight: 600;
  }

  /* 退出条件：跟在"做什么"后面，用更淡的字——它是给她看的，不是给别人看的 */
  .row__stop {
    color: var(--ui-dim);
    font-size: var(--ui-fs-2);
  }

  .row__inline {
    flex: 1 1 auto;
    min-width: 0;
    overflow: hidden;
    color: var(--ui-dim);
    font-size: var(--ui-fs-3);
    white-space: nowrap;
    text-overflow: ellipsis;
  }

  /* 状态词去 pill 化：中性灰、跟在标题后，不再顶最右、不再染蓝 */
  .row__pill {
    flex: none;
    margin-left: 6px;
    background: transparent;
    color: var(--ui-dim-2);
    font-size: var(--ui-fs-1);
    font-weight: 500;
    font-style: normal;
    line-height: 1.4;
    white-space: nowrap;
  }

  /* 倒计时脱离 line-clamp：note 单独 clamp 2 行，倒计时作 flex 兄弟，不再被裁掉 */
  .row__sub {
    display: flex;
    align-items: baseline;
    gap: 6px;
  }

  .row__note {
    display: -webkit-box;
    flex: 0 1 auto;
    min-width: 0;
    margin: 2px 0 0;
    overflow: hidden;
    color: var(--ui-dim);
    font-size: var(--ui-fs-3);
    line-height: 1.5;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
  }

  /* 冻结：不要加 aria-live / role="status"——每分钟打断读屏 */
  .row__left {
    flex: none;
    min-width: 5ch;
    color: var(--ui-dim-2);
    font-size: var(--ui-fs-1);
    font-weight: 500;
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }

  /* L2：挂在本行正文下方 4px，不占行高 */
  .anno {
    position: absolute;
    top: 100%;
    left: 0;
    margin-top: 4px;
    color: var(--ui-dim-2);
    font-size: var(--ui-fs-2);
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }

  /* 此刻线：只占轴槽，轴心(12px) → 34px，恰在文字列起点(36px)之前。
     原先 right:0 会横穿整行文字，像一条把「进行中」划掉的分隔线。 */
  .nowline {
    position: absolute;
    left: 12px;
    width: 22px;
    height: 1px;
    background: var(--ui-accent);
    z-index: 2;
    pointer-events: none;
  }

  .nowline::before {
    content: '';
    position: absolute;
    left: -2.5px;
    top: -2.5px;
    width: 5px;
    height: 5px;
    border-radius: 50%;
    background: var(--ui-accent);
  }

  /* 空档：标在轴右侧 */
  .gap {
    position: absolute;
    left: 36px;
    right: auto;
    transform: translateY(-50%);
    padding: 0 2px;
    background: var(--ui-card);
    color: var(--ui-dim-2);
    font-size: var(--ui-fs-1);
    z-index: 1;
  }

  .tl__foot {
    /* 与侧栏拉齐后多出的高度，全部落在轴与脚注之间，脚注钉在卡底 */
    margin: auto 0 0;
    padding-top: 10px;
    border-top: 1px solid var(--ui-line-soft);
    color: var(--ui-dim-2);
    font-size: var(--ui-fs-2);
    line-height: 1.7;
  }

  /* 窄屏：3px 状态刻度 + 内联时间 */
  .cmp {
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .cmp__row {
    display: flex;
    align-items: center;
    gap: var(--ui-space-2);
    padding: 5px 0;
  }

  .cmp__band {
    flex: none;
    width: 3px;
    align-self: stretch;
    min-height: 18px;
    border-radius: 2px;
    background: var(--ui-line);
  }

  .cmp__band.is-now {
    background: var(--ui-accent);
  }

  .cmp__band.is-future {
    background: var(--ui-card);
    box-shadow: inset 0 0 0 1px var(--ui-line);
  }

  .cmp__t {
    flex: none;
    color: var(--ui-dim-2);
    font-size: var(--ui-fs-2);
    font-weight: 500;
    font-variant-numeric: tabular-nums;
  }

  .cmp__what {
    flex: 1 1 auto;
    min-width: 0;
    overflow: hidden;
    color: var(--ui-text);
    font-size: var(--ui-fs-3);
    font-weight: 600;
    white-space: nowrap;
    text-overflow: ellipsis;
  }

  /* 窄屏可见状态词：now 时 sighted 用户也要看得到「进行中」 */
  .cmp__state {
    flex: none;
    color: var(--ui-dim-2);
    font-size: var(--ui-fs-1);
    font-weight: 500;
    white-space: nowrap;
  }

  .cmp__nil {
    padding: 6px 0;
    color: var(--ui-dim-2);
    font-size: var(--ui-fs-2);
  }

  /* ── 侧栏：顶部读数 + 7 张卡（外壳为透明布局容器） ── */
  .side {
    display: flex;
    flex-direction: column;
    min-width: 0;
    padding: 0;
    background: transparent;
  }

  /* 顶部读数 chips：复用全局 .ui-chip 的 4% 底 + 18% 描边，只加 6px 圆点 */
  .side__chips {
    display: flex;
    flex-wrap: wrap;
    gap: var(--ui-space-2);
    margin-bottom: var(--ui-space-3);
  }

  .side__chip-dot {
    flex: none;
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: var(--ui-dim-2);
  }

  .side__chip-dot.is-ok {
    background: var(--ui-ok);
  }

  .side__chip-dot.is-warm {
    background: var(--ui-warm);
  }

  /* 卡网格：宽侧栏下固定两列（每列约 330px），窄屏回落 auto-fit */
  .side__cards {
    display: grid;
    flex: 1;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: var(--ui-space-3);
    align-content: space-between;
    align-items: stretch;
  }

  /* 7 张卡：3 行 × 2 列 + 末行通栏（兴趣），底边与左列齐平。
     末卡内部的两栏由 .in 自己排，不再依赖这里给 .tp 套网格。 */
  .side__cards > .side__card:last-child {
    grid-column: 1 / -1;
  }

  .side__card {
    display: flex;
    flex-direction: column;
    padding: var(--ui-space-4);
    border: 1px solid var(--ui-line);
    border-radius: var(--ui-r-m);
    background: var(--ui-card);
  }

  .side__hd {
    margin: 0 0 var(--ui-space-3);
    color: var(--ui-dim);
    font-size: var(--ui-fs-1);
    font-weight: 600;
    letter-spacing: 0.14em;
  }

  .side__nil,
  .side__gap {
    margin: 0;
    color: var(--ui-dim-2);
    font-size: var(--ui-fs-2);
    line-height: 1.7;
  }

  /* 空态只留一行文字：虚线占位槽在独立卡片里会读成表单输入框的下划线 */

  /* 几乎全空时给出的温柔引导 */
  .side__intro {
    margin: 0 0 14px;
    padding: 10px 12px;
    border-radius: var(--ui-r-s);
    background: var(--ui-chip-bg);
    box-shadow: inset 0 0 0 1px var(--ui-chip-line);
    color: var(--ui-dim);
    font-size: var(--ui-fs-2);
    line-height: 1.7;
  }

  /* 1 心情底子 */
  .mood__scale {
    position: relative;
    height: 10px;
    margin-bottom: 10px;
  }

  .mood__scale::before {
    content: '';
    position: absolute;
    top: 50%;
    left: 0;
    right: 0;
    height: 1px;
    background: var(--ui-chip-line);
  }

  .mood__zero {
    position: absolute;
    top: 0;
    left: 50%;
    width: 1px;
    height: 8px;
    background: var(--ui-chip-line);
  }

  .mood__dot {
    position: absolute;
    top: 0;
    width: 8px;
    height: 8px;
    margin-left: -4px;
    border-radius: 50%;
    background: var(--ui-dim-2);
    box-shadow: 0 0 0 2px var(--ui-card);
  }

  .mood__dot.is-ok {
    background: var(--ui-ok);
  }

  .mood__dot.is-warm {
    background: var(--ui-warm);
  }

  .mood__dot.is-neutral {
    background: var(--ui-dim-2);
  }

  .mood__foot {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: var(--ui-space-1);
  }

  .mood__num {
    margin: 0;
    color: var(--ui-text);
    font-size: var(--ui-fs-5);
    font-weight: 600;
    font-variant-numeric: tabular-nums;
    line-height: 1.15;
  }

  .mood__sign {
    font-size: var(--ui-fs-4);
    font-weight: 400;
    font-style: normal;
  }

  .mood__note {
    min-width: 0;
    margin: 0;
    color: var(--ui-dim);
    font-size: var(--ui-fs-2);
    line-height: 1.6;
    text-align: left;
  }

  /* 2 她的心事 */
  .wish {
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .wish li + li {
    margin-top: 10px;
  }

  .wish__v {
    display: -webkit-box;
    margin: 0;
    overflow: hidden;
    color: var(--ui-text);
    font-size: var(--ui-fs-3);
    line-height: 1.65;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
  }

  .wish__why {
    display: -webkit-box;
    margin: 2px 0 0;
    overflow: hidden;
    color: var(--ui-dim-2);
    font-size: var(--ui-fs-1);
    line-height: 1.6;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
  }

  /* 3 上课学到 */
  .st {
    display: block;
  }

  .st__src {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    color: var(--ui-dim-2);
    font-size: var(--ui-fs-1);
  }

  .st__dot {
    flex: none;
    width: 6px;
    height: 6px;
    border-radius: 50%;
  }

  .st__dot.is-solid {
    background: var(--ui-dim-2);
  }

  .st__dot.is-hollow {
    background: transparent;
    box-shadow: inset 0 0 0 1px var(--ui-line);
  }

  /* 今天那条：靠 15px 字号 + 上下留白拉层级，没有左侧竖线 */
  .st--today {
    margin: 0 0 12px;
  }

  .st__quote {
    margin: 8px 0 12px;
    color: var(--ui-text);
    font-size: var(--ui-fs-4);
    line-height: 1.7;
  }

  .st__fold {
    padding: 3px 0;
    border: 0;
    background: none;
    color: var(--ui-dim-2);
    font-size: var(--ui-fs-1);
    cursor: pointer;
  }

  .st__fold::before {
    content: '';
    display: inline-block;
    width: 0;
    height: 0;
    margin-right: 5px;
    border-left: 4px solid currentcolor;
    border-top: 3px solid transparent;
    border-bottom: 3px solid transparent;
    vertical-align: 1px;
    transition: transform var(--ui-dur-1) var(--ui-ease);
  }

  .st__fold[aria-expanded='true']::before {
    transform: rotate(90deg) translateX(-1px);
  }

  .st__fold:hover {
    color: var(--ui-text);
  }

  .st__fold:focus-visible {
    outline: 2px solid var(--ui-accent);
    outline-offset: 2px;
    border-radius: 4px;
  }

  .st__list {
    margin: 2px 0 0;
    padding: 0;
    list-style: none;
  }

  .st__list .st {
    padding: 5px 0;
  }

  .st__v {
    display: -webkit-box;
    margin-top: 1px;
    overflow: hidden;
    color: var(--ui-dim);
    font-size: var(--ui-fs-2);
    line-height: 1.6;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
  }

  /* 4 世界怎么回的：8px、圆角 4、两段 0 间隙 */
  .w__bar {
    display: flex;
    width: 100%;
    height: 8px;
    overflow: hidden;
    border-radius: 4px;
  }

  .w__ok {
    background: var(--ui-ok);
  }

  .w__no {
    flex: 1 1 auto;
    background: var(--ui-line);
  }

  .w__n {
    display: flex;
    justify-content: flex-end;
    gap: var(--ui-space-3);
    margin-top: 6px;
    color: var(--ui-dim-2);
    font-size: var(--ui-fs-1);
  }

  .w__n b {
    color: var(--ui-text);
    font-weight: 600;
    font-variant-numeric: tabular-nums;
  }

  /* 世界怎么回的：3 条原话，11px 时间（跨天带日期）+ 引文 2 行 clamp */
  .w__recent {
    margin: 10px 0 0;
    padding: 0;
    list-style: none;
  }

  .w__recent li + li {
    margin-top: 8px;
  }

  .w__time {
    color: var(--ui-dim-2);
    font-size: var(--ui-fs-1);
    font-variant-numeric: tabular-nums;
  }

  .w__quote {
    display: -webkit-box;
    margin: 2px 0 0;
    overflow: hidden;
    color: var(--ui-dim);
    font-size: var(--ui-fs-2);
    line-height: 1.6;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
  }

  /* 今天没有回音、但卡里还留着前几天的：把日期和口径都说明白。
     不能再和旧引文一起显示「今天还没人跟她搭话呢」——那会被读成一条聊天记录。 */
  .w__old {
    margin: 8px 0 0;
    color: var(--ui-dim-2);
    font-size: var(--ui-fs-1);
    line-height: 1.6;
  }

  /* 5 以前的你：21 天跨度线 */
  .span__lb {
    margin: 0;
    color: var(--ui-dim-2);
    font-size: var(--ui-fs-1);
    font-variant-numeric: tabular-nums;
  }

  .span__line {
    position: relative;
    display: flex;
    align-items: center;
    justify-content: space-between;
    height: 6px;
    margin: 8px 0 10px;
  }

  /* 1px 跨度线：横线本身 14%，两端 6px 圆点压在线上 */
  .span__line::before {
    content: '';
    position: absolute;
    top: 50%;
    left: 0;
    right: 0;
    height: 1px;
    background: var(--ui-line);
  }

  .span__dot {
    position: relative;
    flex: none;
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: var(--ui-dim-2);
  }

  .self__line {
    display: -webkit-box;
    margin: 0;
    overflow: hidden;
    color: var(--ui-text);
    font-size: var(--ui-fs-4);
    line-height: 1.7;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 4;
  }

  /* 6 兴趣：左实刷（有分母的占比）右设定（配置口径），底下一行写清"设定里没兑现的" */
  .in__meta {
    margin-left: 8px;
    color: var(--ui-dim);
    font-size: var(--ui-fs-1);
    font-weight: 400;
    letter-spacing: 0;
  }

  .in {
    display: grid;
    grid-template-columns: minmax(0, 1.2fr) minmax(0, 1fr);
    gap: 4px 26px;
    align-items: start;
  }

  .in__col {
    min-width: 0;
  }

  .in__lb {
    margin: 0 0 6px;
    color: var(--ui-dim);
    font-size: var(--ui-fs-1);
  }

  .in__list {
    display: flex;
    flex-direction: column;
    gap: 5px;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .in__list > li {
    display: grid;
    grid-template-columns: 50px minmax(0, 1fr) 42px;
    align-items: center;
    gap: var(--ui-space-2);
  }

  .in__list--set > li {
    grid-template-columns: minmax(0, 1fr) 44px;
  }

  .in__k {
    overflow: hidden;
    color: var(--ui-dim);
    font-size: var(--ui-fs-1);
    white-space: nowrap;
    text-overflow: ellipsis;
  }

  .in__bar {
    height: 4px;
    overflow: hidden;
    border-radius: 2px;
    background: var(--ui-line);
  }

  .in__bar i {
    display: block;
    height: 100%;
    border-radius: 2px;
    background: var(--ui-accent);
  }

  .in__v {
    color: var(--ui-dim-2);
    font-size: var(--ui-fs-1);
    font-variant-numeric: tabular-nums;
    text-align: right;
  }

  /* 设定里一条都没刷到的：压到最轻，但不隐藏——这是这张卡最该被看见的信息 */
  .in__list--set > li.is-zero .in__k,
  .in__list--set > li.is-zero .in__v {
    opacity: 0.5;
  }

  .in__foot {
    margin: 8px 0 0;
    color: var(--ui-dim);
    font-size: var(--ui-fs-1);
    line-height: 1.55;
  }

  /* 在读：书名 + 进度轨 + 她自己写的话（口径全在 reading.json / manifest） */
  .bk__t {
    margin: 0;
    color: var(--ui-text);
    font-size: var(--ui-fs-3);
    font-weight: 600;
    line-height: 1.5;
  }

  .bk__a {
    margin-left: 2px;
    color: var(--ui-dim-2);
    font-size: var(--ui-fs-1);
    font-weight: 400;
  }

  .bk__bar {
    position: relative;
    height: 4px;
    margin: 8px 0 0;
    overflow: hidden;
    border-radius: 2px;
    background: var(--ui-line-soft);
  }

  .bk__bar i {
    position: absolute;
    inset: 0 auto 0 0;
    border-radius: 2px;
    background: var(--ui-accent);
  }

  .bk__n {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: var(--ui-space-2);
    margin-top: 4px;
    color: var(--ui-dim-2);
    font-size: var(--ui-fs-1);
    font-variant-numeric: tabular-nums;
  }

  .bk__n b {
    color: var(--ui-accent-ink);
    font-weight: 600;
  }

  .bk__line {
    display: -webkit-box;
    margin: 7px 0 0;
    overflow: hidden;
    color: var(--ui-dim);
    font-size: var(--ui-fs-2);
    line-height: 1.6;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
  }

  .bk__when {
    margin: 3px 0 0;
    color: var(--ui-dim-2);
    font-size: var(--ui-fs-1);
  }

  /* 她的作品入口：跟"她写的话"同一层级，但不抢戏——只在真做过图时才出现 */
  .bk__work {
    display: inline-block;
    margin-top: 8px;
    padding: 2px 8px;
    border-radius: var(--ui-r-pill);
    background: var(--ui-chip-bg);
    box-shadow: inset 0 0 0 1px var(--ui-chip-line);
    color: var(--ui-dim);
    font-size: var(--ui-fs-1);
    text-decoration: none;
  }

  .bk__work:hover {
    color: var(--ui-accent-ink);
    box-shadow: inset 0 0 0 1px var(--ui-accent);
  }

  .bk__work:focus-visible {
    outline: 2px solid var(--ui-accent);
    outline-offset: 2px;
  }

  @media (min-width: 1180px) {
    /* 宽屏下七张卡全在，顶部 chips 与卡内数字同源，隐掉才能和左侧时间轴的顶边对齐 */
    .side__chips {
      display: none;
    }
  }

  /* ── 今天刷到的：通栏带（10 条全给，不塞侧栏） ── */
  .wband {
    margin-top: var(--ui-space-5);
    padding: 20px 22px 18px;
    border-radius: var(--ui-radius-m);
    background: var(--ui-card);
    box-shadow: var(--ui-elev-1);
  }

  .wband__hd {
    display: flex;
    align-items: baseline;
    gap: 10px;
    margin-bottom: 12px;
    color: var(--ui-dim-2);
    font-size: var(--ui-fs-1);
  }

  .wband__t {
    margin: 0;
    color: var(--ui-dim);
    font-size: var(--ui-fs-1);
    font-weight: 600;
    letter-spacing: 0.14em;
  }

  .wband__more {
    margin-left: auto;
    padding: 0;
    border: 0;
    background: none;
    color: var(--ui-dim-2);
    font-size: var(--ui-fs-1);
    cursor: pointer;
  }

  .wband__more:hover {
    color: var(--ui-text);
  }

  .wband__more:focus-visible {
    outline: 2px solid var(--ui-accent);
    outline-offset: 2px;
    border-radius: 4px;
  }

  .wband__list {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
    gap: var(--ui-space-3);
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .wcard {
    display: flex;
    flex-direction: column;
    padding: 12px 14px;
    border: 1px solid var(--ui-line);
    border-radius: var(--ui-r-m);
    background: var(--ui-chip-bg);
  }

  .wcard__t {
    display: -webkit-box;
    margin: 0;
    overflow: hidden;
    color: var(--ui-text);
    font-size: var(--ui-fs-3);
    font-weight: 600;
    line-height: 1.45;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
  }

  /* 视频到底讲了什么：摄入时已写好摘要，直接摊在标题下面，不再让她复述一遍 */
  .wcard__s {
    display: -webkit-box;
    margin: 4px 0 0;
    overflow: hidden;
    color: var(--ui-dim);
    font-size: var(--ui-fs-1);
    line-height: 1.55;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
  }

  .wcard__m {
    display: flex;
    align-items: center;
    gap: var(--ui-space-2);
    margin-top: auto;
    padding-top: 8px;
  }

  /* 她为什么点进去：摄入时她自己写的一句话，用引号标出来是"她说"，不是系统摘要 */
  .wcard__why {
    display: -webkit-box;
    margin: 6px 0 0;
    overflow: hidden;
    color: var(--ui-dim-2);
    font-size: var(--ui-fs-1);
    line-height: 1.5;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
  }

  .wcard__used {
    padding: 0 6px;
    border-radius: var(--ui-r-pill);
    background: var(--ui-accent-soft, rgba(46, 111, 184, 0.1));
    color: var(--ui-accent-ink);
    font-size: var(--ui-fs-1);
  }

  .wcard__time {
    color: var(--ui-dim-2);
    font-size: var(--ui-fs-1);
    font-variant-numeric: tabular-nums;
  }

  .wcard__src {
    padding: 0 6px;
    border-radius: var(--ui-r-pill);
    background: var(--ui-card);
    box-shadow: inset 0 0 0 1px var(--ui-chip-line);
    color: var(--ui-dim-2);
    font-size: var(--ui-fs-1);
  }

  .wcard__go {
    margin-left: auto;
    color: var(--ui-dim);
    font-size: var(--ui-fs-1);
    text-decoration: none;
    cursor: pointer;
  }

  .wcard__go:hover {
    color: var(--ui-text);
  }

  .wcard__go:focus-visible {
    outline: 2px solid var(--ui-accent);
    outline-offset: 2px;
    border-radius: 4px;
  }

  /* 视觉隐藏：三态文字给读屏 */
  .sr {
    position: absolute;
    width: 1px;
    height: 1px;
    margin: -1px;
    padding: 0;
    overflow: hidden;
    border: 0;
    clip: rect(0 0 0 0);
    white-space: nowrap;
  }

  /* ── 响应式 ── */
  @media (max-width: 1179px) {
    .life__body,
    .sk {
      grid-template-columns: minmax(0, 1fr);
    }

    .side__cards {
      grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
    }

    .sk__b--axis {
      grid-row: auto;
      height: 300px;
    }
  }

  /* ≤559：卡片确定性单列（auto-fit 在窄屏仍可能试排两列） */
  @media (max-width: 559px) {
    .side__cards {
      grid-template-columns: minmax(0, 1fr);
    }
  }

  @media (max-width: 899px) {
    .life {
      padding: 20px 18px 32px;
    }
  }

  @media (max-width: 559px) {
    .life {
      padding: 14px 14px 24px;
    }

    .life__hd {
      flex-direction: column;
      align-items: flex-start;
      gap: 10px;
    }

    .tl {
      padding: 14px 14px 12px;
    }

    .side {
      padding: var(--ui-space-4);
    }

    /* 窄屏单列时「兴趣」两栏并排会挤，改成上下：实刷在上、设定在下 */
    .in {
      grid-template-columns: minmax(0, 1fr);
      gap: 12px;
    }

    .in__list > li {
      grid-template-columns: 52px minmax(0, 1fr) 40px;
    }
  }

  /* 360px 以下保险：时间区间进一步降级，避免 3px 刻度 + 状态词把行挤折 */
  @media (max-width: 359px) {
    .cmp__t {
      font-size: var(--ui-fs-1);
    }
  }
</style>
