<!--
  控制台 —— 荧后台「控制台」页（Phase 2 全量 / UI 重制版）

  数据链路（与重制前完全一致，键名零改动）：
    · 读  GET /admin/lumi/config        → 合并后的运行配置（config.yaml + override 安全子集）
    · 写  POST /admin/lumi/config/save  → 白名单键写回 config.override.yaml
    · 重启 POST /admin/lumi/restart     → 延迟退出，pm2 自动拉起（受控冷重启）

  生效方式：config.override.yaml 是 lumi watchFile 盯着的，保存后 2 秒内热重载，
  日常改动不用重启；重启按钮只留给「改了但没生效」的兜底场景。

  UI 结构（模块化）：
    顶栏（标题/未保存计数/保存/还原/受控重启）
    └ 2 列模块卡：唤醒与私聊 gate · 主动性 proactive · 表情与回复 stickers/reply · 自检阈值 targets
    └ 全宽卡：人设 persona · 出身 origin（默认折叠）

  ⚠️ LESS 纪律：顶层规则一律写完整类名（.ct-xxx），& 只在块内嵌套用。
  旧版顶层 &-xxx 在根级没有父选择器，less 静默截断了 .ct-hot 之后的全部规则，
  这是旧控制台在生产上「半裸样式、看起来糙」的根因。
-->
<template>
  <section class="ct">
    <!-- 顶栏：说明 + 动作 -->
    <div class="ct-head g-card">
      <div class="ct-head__txt">
        <b><i class="ct-no">06</i>控制台</b>
        <span>配置写入 config.override.yaml · <em class="ct-hot">保存后 2 秒内热重载生效</em> · 白名单外的键会被忽略</span>
      </div>
      <div class="ct-head__act">
        <span v-if="dirtyCount > 0" class="ct-dirty">{{ dirtyCount }} 项未保存</span>
        <button type="button" class="ct-btn ct-btn--save" :disabled="saving || !dirtyCount" @click="save">
          {{ saving ? '保存中…' : '保存全部' }}
        </button>
        <button type="button" class="ct-btn" :disabled="saving" @click="reset">还原</button>
        <button
          type="button"
          class="ct-btn ct-btn--restart"
          :class="{ 'is-armed': restartArmed }"
          @click="onRestart"
        >{{ restartArmed ? '确认重启？再点一次' : '受控重启' }}</button>
      </div>
      <p v-if="tip" class="ct-tip" :class="{ 'is-bad': tipBad }">{{ tip }}</p>
    </div>

    <div v-if="loadErr" class="ct-errnote">
      <span>{{ loadErr }}</span>
      <button type="button" class="ct-retry" @click="load">重试</button>
    </div>

    <template v-if="form">
      <div class="ct-grid">
        <!-- 唤醒与私聊 -->
        <div class="g-card ct-card">
          <div class="ct-card__hd">
            <span class="ct-ico ct-ico--blue">
              <svg viewBox="0 0 24 24"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" /><path d="M13.7 21a2 2 0 0 1-3.4 0" /></svg>
            </span>
            <div class="ct-card__tt">
              <b>唤醒与私聊</b>
              <span>她在群里怎么被叫醒，私聊答不答话</span>
            </div>
            <code class="ct-key">gate</code>
          </div>

          <div class="ct-row">
            <div class="ct-row__tt"><label>群唤醒方式</label><span>只有 @ 到她才接话，还是全程旁听随时插嘴</span></div>
            <select v-model="form.gate.groupWake" class="ct-select">
              <option value="mention">@ 提及才醒</option>
              <option value="always">总是参与</option>
            </select>
          </div>

          <div class="ct-row">
            <div class="ct-row__tt"><label>唤醒概率</label><span>没被点名时，她有多大比例自己醒过来</span></div>
            <div class="ct-slider">
              <input
                v-model.number="form.gate.wakeProbability"
                type="range" min="0" max="1" step="0.05"
                :style="{ '--p': `${gatePct}%` }"
              />
              <b class="ct-pct">{{ gatePct }}%</b>
            </div>
          </div>

          <div class="ct-row">
            <div class="ct-row__tt"><label>私聊应答</label><span>关掉后私聊只留主人能聊</span></div>
            <button type="button" class="ct-switch" :class="{ on: form.gate.privateChat }" @click="form.gate.privateChat = !form.gate.privateChat">
              <i />
            </button>
          </div>
        </div>

        <!-- 主动性 -->
        <div class="g-card ct-card">
          <div class="ct-card__hd">
            <span class="ct-ico ct-ico--violet">
              <svg viewBox="0 0 24 24"><path d="M22 12h-4l-3 9L9 3l-3 9H2" /></svg>
            </span>
            <div class="ct-card__tt">
              <b>主动性</b>
              <span>没人的时候，她什么条件下自己开口</span>
            </div>
            <code class="ct-key">proactive</code>
          </div>

          <div class="ct-row">
            <div class="ct-row__tt"><label>私聊主动开口</label><span>隔一阵子主动找主人说句话</span></div>
            <button type="button" class="ct-switch" :class="{ on: form.proactive.private }" @click="form.proactive.private = !form.proactive.private">
              <i />
            </button>
          </div>
          <div class="ct-row">
            <div class="ct-row__tt"><label>群主动开口</label><span>在白名单群里自己接话题</span></div>
            <button type="button" class="ct-switch" :class="{ on: form.proactive.group }" @click="form.proactive.group = !form.proactive.group">
              <i />
            </button>
          </div>
          <div class="ct-row">
            <div class="ct-row__tt"><label>每天主动上限</label><span>两类主动加起来一天最多这么多条</span></div>
            <div class="ct-field">
              <input v-model.number="form.proactive.dailyMax" type="number" min="0" max="100" />
              <span>条</span>
            </div>
          </div>
          <div class="ct-row">
            <div class="ct-row__tt"><label>沉默几小时后可主动</label><span>群里静默超过这个时长才考虑开口</span></div>
            <div class="ct-field">
              <input v-model.number="form.proactive.minIdleHours" type="number" min="0" max="72" step="0.5" />
              <span>小时</span>
            </div>
          </div>
          <div class="ct-row">
            <div class="ct-row__tt"><label>同一人间隔</label><span>对同一个人两次主动至少隔多久</span></div>
            <div class="ct-field">
              <input v-model.number="form.proactive.perPeerIntervalHours" type="number" min="0" max="168" />
              <span>小时</span>
            </div>
          </div>
          <div class="ct-row">
            <div class="ct-row__tt"><label>清醒时段</label><span>只有这个区间里才会主动，0 = 凌晨零点</span></div>
            <div class="ct-window">
              <select v-model.number="form.proactive.windowStart">
                <option v-for="h in 24" :key="`s${h}`" :value="h - 1">{{ pad(h - 1) }} 点</option>
              </select>
              <span class="ct-arrow">→</span>
              <select v-model.number="form.proactive.windowEnd">
                <option v-for="h in 24" :key="`e${h}`" :value="h - 1">{{ pad(h - 1) }} 点</option>
              </select>
            </div>
          </div>
          <div class="ct-row">
            <div class="ct-row__tt"><label>不回就停</label><span>连续几次没得到回应就不再打扰（-1 = 永不停）</span></div>
            <div class="ct-field">
              <input v-model.number="form.proactive.unansweredLimit" type="number" min="-1" max="10" />
              <span>次</span>
            </div>
          </div>
        </div>

        <!-- 表情与回复 -->
        <div class="g-card ct-card">
          <div class="ct-card__hd">
            <span class="ct-ico ct-ico--green">
              <svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10" /><path d="M8 14s1.5 2 4 2 4-2 4-2" /><line x1="9" y1="9" x2="9.01" y2="9" /><line x1="15" y1="9" x2="15.01" y2="9" /></svg>
            </span>
            <div class="ct-card__tt">
              <b>表情与回复</b>
              <span>表情包发多勤，一条话最多多长</span>
            </div>
            <code class="ct-key">stickers / reply</code>
          </div>

          <div class="ct-row">
            <div class="ct-row__tt"><label>表情包概率</label><span>有情绪反应时，附带表情包的比例</span></div>
            <div class="ct-slider">
              <input
                v-model.number="form.stickers.chance"
                type="range" min="0" max="1" step="0.01"
                :style="{ '--p': `${stickerPct}%` }"
              />
              <b class="ct-pct">{{ stickerPct }}%</b>
            </div>
          </div>
          <div class="ct-row">
            <div class="ct-row__tt"><label>每天表情上限</label><span>一天最多发多少张，防止刷屏</span></div>
            <div class="ct-field">
              <input v-model.number="form.stickers.dailyMax" type="number" min="0" max="200" />
              <span>张</span>
            </div>
          </div>
          <div class="ct-row">
            <div class="ct-row__tt"><label>单条回复上限</label><span>超过这个字数就按下面的策略处理</span></div>
            <div class="ct-field">
              <input v-model.number="form.reply.maxChars" type="number" min="100" max="8000" step="100" />
              <span>字</span>
            </div>
          </div>
          <div class="ct-row">
            <div class="ct-row__tt"><label>长文投递</label><span>超长内容是自动拆条还是一律拆</span></div>
            <select v-model="form.reply.delivery" class="ct-select">
              <option value="auto">auto · 超限自动拆</option>
              <option value="split">split · 一律拆</option>
            </select>
          </div>
        </div>

        <!-- 自检阈值 -->
        <div class="g-card ct-card">
          <div class="ct-card__hd">
            <span class="ct-ico ct-ico--amber">
              <svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="10" /><circle cx="12" cy="12" r="6" /><circle cx="12" cy="12" r="2" /></svg>
            </span>
            <div class="ct-card__tt">
              <b>自检阈值</b>
              <span>记忆体检和看板进度条的「满分线」</span>
            </div>
            <code class="ct-key">targets</code>
          </div>

          <div class="ct-row">
            <div class="ct-row__tt"><label>累计事实目标</label><span>事实卡攒到多少条算达标</span></div>
            <div class="ct-field">
              <input v-model.number="form.targets.facts" type="number" min="1" max="9999" />
              <span>条</span>
            </div>
          </div>
          <div class="ct-row">
            <div class="ct-row__tt"><label>陪伴天数目标</label><span>一起多少天算一个里程碑</span></div>
            <div class="ct-field">
              <input v-model.number="form.targets.days" type="number" min="1" max="9999" />
              <span>天</span>
            </div>
          </div>
          <p class="ct-dimnote">改完保存，记忆体检与看板的进度条目标随之变化（ring 按当前值 / 目标算百分比）。</p>
        </div>

        <!-- 11-26 新增：她自己的世界 -->
        <div class="g-card ct-card">
          <div class="ct-card__hd">
            <span class="ct-ico ct-ico--violet">
              <svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>
            </span>
            <div class="ct-card__tt"><b>她自己的世界</b><span>熟人互动 / 屋子 / 到点提醒</span></div>
            <code class="ct-key">11-26</code>
          </div>
          <div class="ct-row">
            <div class="ct-row__tt"><label>让她自己评熟人</label><span>不用每次点头，每天从关注列表挑人，先点赞、说不说由她</span></div>
            <button type="button" class="ct-switch" :class="{ on: form.douyinSocial?.auto }" @click="form.douyinSocial.auto = !form.douyinSocial.auto"><i /></button>
          </div>
          <div class="ct-row">
            <div class="ct-row__tt"><label>每天最多几个人</label><span>按人算，不是按次数</span></div>
            <div class="ct-field"><input v-model.number="form.douyinSocial.dailyMax" type="number" min="0" max="20" /><span>人</span></div>
          </div>
          <div class="ct-row">
            <div class="ct-row__tt"><label>评论前先看画面</label><span>关掉就只按文案评，她会知道"只看到文案"</span></div>
            <button type="button" class="ct-switch" :class="{ on: form.douyinSocial?.readImage }" @click="form.douyinSocial.readImage = !form.douyinSocial.readImage"><i /></button>
          </div>
          <div class="ct-row">
            <div class="ct-row__tt"><label>屋子的感知</label><span>每轮告诉她屋里什么样；关掉就一个字都不加</span></div>
            <button type="button" class="ct-switch" :class="{ on: form.world?.perception }" @click="form.world.perception = !form.world.perception"><i /></button>
          </div>
          <div class="ct-row">
            <div class="ct-row__tt"><label>约定提醒</label><span>她答应了什么，到点真的说（准点、不掷骰）</span></div>
            <button type="button" class="ct-switch" :class="{ on: form.reminder?.enabled }" @click="form.reminder.enabled = !form.reminder.enabled"><i /></button>
          </div>
          <div class="ct-row">
            <div class="ct-row__tt"><label>话题凉了就不插话</label><span>群里上次说话超过这么久就不再随机接话，0 = 关</span></div>
            <div class="ct-field"><input v-model.number="form.gateTopicFreshMin" type="number" min="0" max="120" /><span>分钟</span></div>
          </div>
        </div>

        <!-- 她自己的判断 -->
        <div class="g-card ct-card">
          <div class="ct-card__hd">
            <span class="ct-ico ct-ico--violet">
              <svg viewBox="0 0 24 24"><path d="M12 3l8 4v6c0 5-3.5 7.5-8 8-4.5-.5-8-3-8-8V7l8-4z" /></svg>
            </span>
            <div class="ct-card__tt"><b>她自己的判断</b><span>独立于好感分 · 有证据才降档 · 只压不抬</span></div>
            <code class="ct-key">stance</code>
          </div>
          <div class="ct-row">
            <div class="ct-row__tt"><label>记录她自己的态度</label><span>被骂/道歉会留下带原话的证据，主人恒亲近</span></div>
            <button type="button" class="ct-switch" :class="{ on: form.stance?.enabled }" @click="form.stance.enabled = !form.stance.enabled"><i /></button>
          </div>
          <div class="ct-row">
            <div class="ct-row__tt"><label>不想理就少做</label><span>不贴表情、不追问、不接闲聊，也允许她只回 SKIP</span></div>
            <button type="button" class="ct-switch" :class="{ on: form.stance?.behavior }" @click="form.stance.behavior = !form.stance.behavior"><i /></button>
          </div>
          <div class="ct-row">
            <div class="ct-row__tt"><label>冲突时她说了算</label><span>立场与好感分冲突时按她自己的；只往下压</span></div>
            <button type="button" class="ct-switch" :class="{ on: form.stance?.tone }" @click="form.stance.tone = !form.stance.tone"><i /></button>
          </div>
          <div class="ct-row">
            <div class="ct-row__tt"><label>不摆他的私事</label><span>对她不想理的人，不把关于他的私事摆进对话</span></div>
            <button type="button" class="ct-switch" :class="{ on: form.stance?.disclosure }" @click="form.stance.disclosure = !form.stance.disclosure"><i /></button>
          </div>
          <div class="ct-row">
            <div class="ct-row__tt"><label>查资料</label><span>〔查〕会真读公开网页正文并带来源，不进记忆</span></div>
            <button type="button" class="ct-switch" :class="{ on: form.webRead?.enabled }" @click="form.webRead.enabled = !form.webRead.enabled"><i /></button>
          </div>
        </div>

        <!-- 人设 -->
        <div class="g-card ct-card ct-card--wide">
          <div class="ct-card__hd">
            <span class="ct-ico ct-ico--blue">
              <svg viewBox="0 0 24 24"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" /><circle cx="12" cy="7" r="4" /></svg>
            </span>
            <div class="ct-card__tt">
              <b>人设</b>
              <span>她每轮对话都会带着这段话 · 写「她是谁」，别写「你应该」</span>
            </div>
            <code class="ct-key">persona</code>
          </div>
          <textarea v-model="form.persona" class="ct-area" rows="12" spellcheck="false" />
          <p class="ct-dimnote">{{ personaMeta }}</p>
        </div>

        <!-- 出身 -->
        <div class="g-card ct-card ct-card--wide" :class="{ 'is-folded': !showOrigin }">
          <div class="ct-card__hd">
            <span class="ct-ico ct-ico--violet">
              <svg viewBox="0 0 24 24"><rect x="3" y="11" width="18" height="11" rx="2" /><path d="M7 11V7a5 5 0 0 1 10 0v4" /></svg>
            </span>
            <div class="ct-card__tt">
              <b>出身</b>
              <span>她不会主动说 · 「知道但永不说出口」的那段</span>
            </div>
            <code class="ct-key">origin</code>
            <button type="button" class="ct-fold" @click="showOrigin = !showOrigin">
              {{ showOrigin ? '收起' : '展开' }}
              <i class="ct-chev" :class="{ open: showOrigin }" />
            </button>
          </div>
          <textarea v-if="showOrigin" v-model="form.origin" class="ct-area" rows="8" spellcheck="false" />
        </div>
      </div>
    </template>
  </section>
</template>

<script setup lang="ts">
  import { computed, onMounted, ref } from 'vue';
  import { lumiApi } from './api';

  defineProps<{
    gm: (k: string) => string;
  }>();

  const form = ref<Record<string, any> | null>(null);
  const initial = ref<Record<string, any>>({});
  const loadErr = ref('');
  const saving = ref(false);
  const tip = ref('');
  const tipBad = ref(false);
  const showOrigin = ref(false);
  const restartArmed = ref(false);
  let restartTimer: ReturnType<typeof setTimeout> | undefined;

  const pad = (n: number) => String(n).padStart(2, '0');
  const gatePct = computed(() => Math.round((Number(form.value?.gate?.wakeProbability) || 0) * 100));
  const stickerPct = computed(() => Math.round((Number(form.value?.stickers?.chance) || 0) * 100));
  const personaMeta = computed(() => {
    const t = String(form.value?.persona ?? '');
    const lines = t ? t.split('\n').length : 0;
    return `${lines} 行 · ${t.length} 字 · 保存后 2 秒内生效`;
  });

  /** 19 个白名单键，与后端 /config/save 的白单一字不差 */
  function buildPatch(f: Record<string, any>) {
    return {
      'gate.groupWake': f.gate.groupWake,
      'gate.wakeProbability': f.gate.wakeProbability,
      'gate.privateChat': f.gate.privateChat,
      'proactive.dailyMax': f.proactive.dailyMax,
      'proactive.minIdleHours': f.proactive.minIdleHours,
      'proactive.perPeerIntervalHours': f.proactive.perPeerIntervalHours,
      'proactive.windowStart': f.proactive.windowStart,
      'proactive.windowEnd': f.proactive.windowEnd,
      'proactive.unansweredLimit': f.proactive.unansweredLimit,
      'proactive.private': f.proactive.private,
      'proactive.group': f.proactive.group,
      'stickers.chance': f.stickers.chance,
      'stickers.dailyMax': f.stickers.dailyMax,
      'reply.maxChars': f.reply.maxChars,
      'reply.delivery': f.reply.delivery,
      'targets.facts': f.targets.facts,
      'targets.days': f.targets.days,
      'douyinSocial.dailyMax': f.douyinSocial?.dailyMax,
      'douyinSocial.auto': f.douyinSocial?.auto,
      'douyinSocial.readImage': f.douyinSocial?.readImage,
      'world.perception': f.world?.perception,
      'reminder.enabled': f.reminder?.enabled,
      'stance.enabled': f.stance?.enabled,
      'stance.behavior': f.stance?.behavior,
      'stance.tone': f.stance?.tone,
      'stance.disclosure': f.stance?.disclosure,
      'webRead.enabled': f.webRead?.enabled,
      'gate.topicFreshMin': f.gateTopicFreshMin,
      persona: f.persona,
      origin: f.origin,
    };
  }

  const dirtyCount = computed(() => {
    if (!form.value) return 0;
    const cur = buildPatch(form.value);
    return Object.keys(cur).filter((k) => JSON.stringify(cur[k]) !== JSON.stringify(initial.value[k])).length;
  });

  async function load() {
    loadErr.value = '';
    try {
      const cfg: any = await lumiApi.consoleConfig();
      form.value = {
        gate: { ...cfg.gate },
        proactive: { ...cfg.proactive },
        stickers: { ...cfg.stickers },
        reply: { ...cfg.reply },
        targets: { ...cfg.targets },
        douyinSocial: { ...(cfg.douyinSocial || {}) },
        world: { ...(cfg.world || {}) },
        reminder: { ...(cfg.reminder || {}) },
        stance: { ...(cfg.stance || {}) },
        webRead: { ...(cfg.webRead || {}) },
        gateTopicFreshMin: Number(cfg.gateTopicFreshMin ?? 12),
        persona: String(cfg.persona ?? ''),
        origin: String(cfg.origin ?? ''),
      };
      initial.value = buildPatch(form.value);
    } catch {
      loadErr.value = '配置读取失败（后端 /admin/lumi/config 不可用）';
    }
  }

  /** 还原：丢掉本地改动，重新拉服务器当前配置 */
  async function reset() {
    if (saving.value) return;
    await load();
    tipBad.value = false;
    tip.value = '已还原为服务器当前配置';
  }

  onMounted(load);

  async function save() {
    if (!form.value || saving.value) return;
    saving.value = true;
    tip.value = '';
    try {
      const r = await lumiApi.saveConsoleConfig(buildPatch(form.value));
      initial.value = buildPatch(form.value);
      tipBad.value = false;
      tip.value = `已保存 ${r?.applied?.length ?? 0} 项，2 秒内自动生效${r?.skipped?.length ? `（忽略 ${r.skipped.length} 项白名单外的键）` : ''}`;
    } catch (e: any) {
      tipBad.value = true;
      tip.value = `保存失败：${e?.message ?? e}`;
    } finally {
      saving.value = false;
    }
  }

  /** 受控重启：两次点击确认，15 秒不点就解除武装 */
  async function onRestart() {
    if (!restartArmed.value) {
      restartArmed.value = true;
      clearTimeout(restartTimer);
      restartTimer = setTimeout(() => (restartArmed.value = false), 15000);
      return;
    }
    restartArmed.value = false;
    clearTimeout(restartTimer);
    try {
      await lumiApi.restartBot();
      tipBad.value = false;
      tip.value = '重启指令已发出——bot 几秒内下线，pm2 会自动拉起，稍后刷新本页即可';
    } catch (e: any) {
      tipBad.value = true;
      tip.value = `重启失败：${e?.message ?? e}`;
    }
  }
</script>

<style lang="less" scoped>
  /* 顶层规则一律写完整类名；& 只在块内嵌套用（根级 &-xxx 会被 less 静默截断） */

  .ct {
    display: flex;
    flex-direction: column;
    gap: 14px;
    padding: 8px 0 24px;
  }

  .ct-no {
    font-style: normal;
    font-size: var(--ui-fs-1);
    margin-right: 6px;
    padding: 1px 7px;
    border-radius: var(--ui-r-s);
    color: var(--g-amber);
    background: var(--g-card-bg-soft);
    border: 1px solid var(--g-card-border);
  }

  .ct-hot {
    font-style: normal;
    color: var(--g-amber);
  }

  /* ---------- 顶栏 ---------- */
  .ct-head {
    padding: 13px 16px;

    .ct-head__txt {
      display: flex;
      align-items: center;
      gap: 10px;
      flex-wrap: wrap;

      b {
        font-size: var(--ui-fs-3);
        color: var(--g-text);
      }

      span {
        font-size: 11.5px;
        color: var(--g-text-mute);
      }
    }

    .ct-head__act {
      display: flex;
      align-items: center;
      gap: 10px;
      margin-top: 10px;
      flex-wrap: wrap;
    }
  }

  .ct-dirty {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 3px 10px;
    font-size: 11.5px;
    border-radius: var(--ui-r-pill);
    color: var(--g-amber);
    background: var(--g-gold-soft, rgb(211 188 141 / 30%));
    border: 1px solid var(--g-amber);

    &::before {
      content: '';
      width: 6px;
      height: 6px;
      border-radius: 50%;
      background: var(--g-amber);
      animation: ct-pulse 1.6s ease-in-out infinite;
    }
  }

  @keyframes ct-pulse {
    0%,
    100% {
      opacity: 1;
    }
    50% {
      opacity: 0.3;
    }
  }

  .ct-btn {
    padding: 7px 16px;
    font-size: 12.5px;
    border-radius: var(--ui-r-s);
    cursor: pointer;
    border: 1px solid var(--g-card-border);
    background: var(--g-card-bg-soft);
    color: var(--g-text);
    transition: opacity 0.2s ease, background 0.2s ease, border-color 0.2s ease;

    &:hover:not(:disabled) {
      border-color: var(--g-amber);
    }

    &:disabled {
      opacity: 0.45;
      cursor: default;
    }
  }

  .ct-btn--save {
    color: #0d1a26;
    background: var(--g-amber, #e0a24f);
    border-color: transparent;
    font-weight: 600;

    &:hover:not(:disabled) {
      border-color: transparent;
      opacity: 0.88;
    }
  }

  .ct-btn--restart.is-armed {
    color: #fff;
    background: #d9534f;
    border-color: #d9534f;
    font-weight: 600;
    animation: ct-armed 1s ease-in-out infinite;
  }

  @keyframes ct-armed {
    0%,
    100% {
      box-shadow: 0 0 0 0 rgb(217 83 79 / 45%);
    }
    50% {
      box-shadow: 0 0 0 6px rgb(217 83 79 / 0%);
    }
  }

  .ct-tip {
    margin: 8px 0 0;
    font-size: var(--ui-fs-2);
    color: var(--g-text-2);

    &.is-bad {
      color: #e2716e;
    }
  }

  .ct-errnote {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 9px 12px;
    font-size: var(--ui-fs-2);
    border-radius: var(--ui-r-s);
    border: 1px solid rgb(226 113 110 / 30%);
    background: rgb(226 113 110 / 6%);
    color: #e2716e;
  }

  .ct-dimnote {
    margin: 8px 0 0;
    font-size: var(--ui-fs-2);
    color: var(--g-text-mute);
  }

  .ct-retry {
    padding: 3px 10px;
    font-size: 11.5px;
    border-radius: var(--ui-r-s);
    cursor: pointer;
    border: 1px solid var(--g-card-border);
    background: var(--g-card-bg-soft);
    color: var(--g-text);
  }

  /* ---------- 模块卡网格 ---------- */
  .ct-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 14px;
  }

  .ct-card {
    padding: 14px 16px 12px;

    &.ct-card--wide {
      grid-column: 1 / -1;
    }

    &.is-folded {
      opacity: 0.85;
    }

    .ct-card__hd {
      display: flex;
      align-items: center;
      gap: 10px;
      margin-bottom: 12px;
      padding-bottom: 10px;
      border-bottom: 1px solid var(--g-card-border);
    }
  }

  .ct-ico {
    flex: none;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 30px;
    height: 30px;
    border-radius: var(--ui-r-s);
    background: var(--g-card-bg-soft);
    border: 1px solid var(--g-card-border);

    svg {
      width: 15px;
      height: 15px;
      fill: none;
      stroke: currentColor;
      stroke-width: 1.8;
      stroke-linecap: round;
      stroke-linejoin: round;
    }

    &.ct-ico--blue {
      color: var(--g-blue);
    }

    &.ct-ico--violet {
      color: var(--g-violet, #a78bfa);
    }

    &.ct-ico--green {
      color: var(--g-green, #4ade80);
    }

    &.ct-ico--amber {
      color: var(--g-amber);
    }
  }

  .ct-card__tt {
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 0;

    b {
      font-size: var(--ui-fs-3);
      color: var(--g-text);
    }

    span {
      font-size: var(--ui-fs-1);
      color: var(--g-text-mute);
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
  }

  .ct-key {
    margin-left: auto;
    flex: none;
    font-family: Consolas, monospace;
    font-size: var(--ui-fs-1);
    color: var(--g-text-mute);
    background: var(--g-chip-bg, var(--g-card-bg-soft));
    border: 1px solid var(--g-card-border);
    border-radius: var(--ui-r-pill);
    padding: 2px 9px;
  }

  .ct-fold {
    margin-left: auto;
    flex: none;
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 3px 10px;
    font-size: var(--ui-fs-1);
    border-radius: var(--ui-r-s);
    cursor: pointer;
    border: 1px solid var(--g-card-border);
    background: var(--g-card-bg-soft);
    color: var(--g-text-mute);
    transition: color 0.2s ease, border-color 0.2s ease;

    &:hover {
      color: var(--g-text);
      border-color: var(--g-amber);
    }
  }

  .ct-chev {
    width: 0;
    height: 0;
    border-left: 4px solid currentColor;
    border-top: 3.5px solid transparent;
    border-bottom: 3.5px solid transparent;
    transition: transform 0.2s ease;

    &.open {
      transform: rotate(90deg);
    }
  }

  /* ---------- 表单行 ---------- */
  .ct-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 14px;
    padding: 8px 0;

    + .ct-row {
      border-top: 1px dashed var(--g-card-border);
    }
  }

  .ct-row__tt {
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 0;

    label {
      font-size: 12.5px;
      color: var(--g-text-2);
    }

    span {
      font-size: var(--ui-fs-1);
      color: var(--g-text-mute);
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
  }

  .ct-field {
    flex: none;
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 0 10px;
    background: var(--g-card-bg-soft);
    border: 1px solid var(--g-card-border);
    border-radius: var(--ui-r-s);
    transition: border-color 0.2s ease;

    &:focus-within {
      border-color: var(--g-amber);
    }

    input {
      width: 64px;
      padding: 6px 0;
      font-size: 12.5px;
      font-family: Consolas, monospace;
      text-align: right;
      color: var(--g-text);
      background: transparent;
      border: none;
      outline: none;
      appearance: textfield;

      &::-webkit-outer-spin-button,
      &::-webkit-inner-spin-button {
        -webkit-appearance: none;
        margin: 0;
      }
    }

    span {
      flex: none;
      font-size: var(--ui-fs-1);
      color: var(--g-text-mute);
    }
  }

  .ct-window {
    flex: none;
    display: inline-flex;
    align-items: center;
    gap: 6px;

    select {
      padding: 5px 8px;
      font-size: var(--ui-fs-2);
      font-family: Consolas, monospace;
      color: var(--g-text);
      background: var(--g-card-bg-soft);
      border: 1px solid var(--g-card-border);
      border-radius: var(--ui-r-s);
      outline: none;

      &:focus {
        border-color: var(--g-amber);
      }
    }
  }

  .ct-arrow {
    font-size: var(--ui-fs-1);
    color: var(--g-text-mute);
  }

  .ct-select {
    padding: 6px 9px;
    font-size: 12.5px;
    color: var(--g-text);
    background: var(--g-card-bg-soft);
    border: 1px solid var(--g-card-border);
    border-radius: var(--ui-r-s);
    outline: none;

    &:focus {
      border-color: var(--g-amber);
    }
  }

  /* ---------- 滑杆 ---------- */
  .ct-slider {
    flex: none;
    display: inline-flex;
    align-items: center;
    gap: 10px;

    input[type='range'] {
      -webkit-appearance: none;
      appearance: none;
      width: 150px;
      height: 5px;
      border-radius: var(--ui-r-pill);
      outline: none;
      cursor: pointer;
      background: linear-gradient(
        to right,
        var(--g-amber) 0%,
        var(--g-amber) var(--p, 50%),
        var(--g-card-border) var(--p, 50%),
        var(--g-card-border) 100%
      );

      &::-webkit-slider-thumb {
        -webkit-appearance: none;
        width: 14px;
        height: 14px;
        border-radius: 50%;
        background: var(--g-amber);
        border: 2px solid var(--g-card-bg);
        box-shadow: 0 0 0 1px var(--g-amber), 0 0 8px rgb(224 162 79 / 40%);
        transition: transform 0.15s ease;
      }

      &::-webkit-slider-thumb:hover {
        transform: scale(1.15);
      }

      &::-moz-range-thumb {
        width: 12px;
        height: 12px;
        border-radius: 50%;
        background: var(--g-amber);
        border: 2px solid var(--g-card-bg);
      }
    }
  }

  .ct-pct {
    flex: none;
    min-width: 38px;
    font-size: var(--ui-fs-2);
    font-family: Consolas, monospace;
    color: var(--g-amber);
    text-align: right;
  }

  /* ---------- 开关 ---------- */
  .ct-switch {
    position: relative;
    flex: none;
    width: 42px;
    height: 23px;
    border-radius: var(--ui-r-pill);
    cursor: pointer;
    border: 1px solid var(--g-card-border);
    background: var(--g-card-bg-soft);
    transition: background 0.2s ease, border-color 0.2s ease, box-shadow 0.2s ease;

    i {
      position: absolute;
      top: 2px;
      left: 2px;
      width: 17px;
      height: 17px;
      border-radius: 50%;
      background: var(--g-text-mute);
      transition: transform 0.2s ease, background 0.2s ease;
    }

    &.on {
      background: rgb(224 162 79 / 22%);
      border-color: var(--g-amber);
      box-shadow: inset 0 0 6px rgb(224 162 79 / 15%);

      i {
        transform: translateX(19px);
        background: var(--g-amber);
        box-shadow: 0 0 6px rgb(224 162 79 / 55%);
      }
    }
  }

  /* ---------- 大文本 ---------- */
  .ct-area {
    width: 100%;
    box-sizing: border-box;
    padding: 10px 12px;
    font-size: 12.5px;
    line-height: 1.8;
    color: var(--g-text);
    background: var(--g-card-bg-soft);
    border: 1px solid var(--g-card-border);
    border-radius: var(--ui-r-s);
    outline: none;
    resize: vertical;
    font-family: inherit;

    &:focus {
      border-color: var(--g-amber);
    }
  }

  @media (max-width: 1080px) {
    .ct-grid {
      grid-template-columns: 1fr;
    }
  }
</style>
