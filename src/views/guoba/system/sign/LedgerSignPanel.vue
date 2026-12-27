<template>
  <div class="lg-sign">
    <!-- 顶部 KPI：今日签到 / 登录账号 / 已绑角色 / 结果订阅 -->
    <section class="db-kpi">
      <div class="db-kpi__card">
        <div class="db-kpi__icon is-plain">
          <GameIcon :game="game" :size="24" />
        </div>
        <div class="db-kpi__body">
          <div class="db-kpi__label">今日签到</div>
          <div class="db-kpi__value">
            {{ today.ok }}<small>/ {{ today.accounts || today.total }}</small>
          </div>
          <div class="db-kpi__foot">{{ today.accounts ? `成功率 ${today.rate}%（按档案最终状态 · 原始调用失败 ${today.rawFail ?? today.fail} 条）` : '今天还没记录' }}</div>
        </div>
      </div>

      <div class="db-kpi__card">
        <div class="db-kpi__body">
          <div class="db-kpi__label">登录账号</div>
          <div class="db-kpi__value">
            {{ meta.loggedIn ?? 0 }}<small>/ {{ meta.accounts ?? 0 }}</small>
          </div>
          <div class="db-kpi__foot">来自 {{ meta.source || '插件' }} 登录态</div>
        </div>
      </div>

      <div class="db-kpi__card">
        <div class="db-kpi__body">
          <div class="db-kpi__label">已绑角色</div>
          <div class="db-kpi__value">
            {{ meta.roles ?? 0 }}<small>个</small>
          </div>
          <div class="db-kpi__foot">{{ (game === 'ark' || game === 'end') ? '森空岛已绑角色' : '塔吉多主绑定角色' }}</div>
        </div>
      </div>

      <div class="db-kpi__card">
        <div class="db-kpi__body">
          <div class="db-kpi__label">结果订阅</div>
          <div class="db-kpi__value">
            {{ meta.subs ?? 0 }}<small>人</small>
          </div>
          <div class="db-kpi__foot">自动签到后私聊推送</div>
        </div>
      </div>
    </section>

    <!-- 趋势 -->
    <div class="g-card">
      <div class="gm-panel__head">
        <div class="gm-panel__title">
          <i><Icon :icon="$gm('chart')" :size="13" /></i>
          近 {{ days }} 天签到趋势
          <span class="gm-panel__extra" style="margin-left: 8px">共 {{ summary.records }} 条 · 平均成功率 {{ summary.avgOkRate }}%</span>
        </div>
        <div class="toolbar">
          <Button size="small" :loading="loading" @click="load">刷新</Button>
        </div>
      </div>

      <div v-if="!trend.length" class="lg-empty">
        <Icon :icon="$gm('info')" :size="15" />
        <span>
          台账还没有记录。{{ game === 'ark' ? '在聊天里发「#ak签到」' : game === 'end' ? '在聊天里发「#end签到」' : '在聊天里发「#nte签到」' }}或等每天 08:05
          自动签到跑过一次，这里就会出数据。
        </span>
      </div>
      <div v-else class="lg-chart">
        <div v-for="p in trend" :key="p.date" class="lg-bar" :title="`${p.date}：成功 ${p.ok} / 失败 ${p.fail} / 共 ${p.total}`">
          <div class="lg-bar__stack">
            <i class="lg-bar__fail" :style="{ height: `${pct(p.fail)}%` }" />
            <i class="lg-bar__ok" :style="{ height: `${pct(p.ok)}%` }" />
          </div>
          <div class="lg-bar__date">{{ p.date.slice(5) }}</div>
        </div>
      </div>
    </div>

    <!-- 明细 -->
    <div class="g-card">
      <div class="gm-panel__head">
        <div class="gm-panel__title">
          <i><Icon :icon="$gm('list')" :size="13" /></i>
          签到明细
          <span class="gm-panel__extra" style="margin-left: 8px">共 {{ pager.total }} 条</span>
        </div>
        <div class="toolbar">
          <GSelect v-model="filters.ok" :options="okOptions" placeholder="全部结果" width="120px" @change="resetPage" />
          <GSearch v-model="filters.q" placeholder="搜索 QQ / 角色 / 奖励" width="220px" @search="resetPage" />
          <Button @click="resetPage">查询</Button>
        </div>
      </div>

      <GEmpty
        v-if="!records.length"
        :title="loading ? '加载中…' : '暂无签到记录'"
        :desc="loading ? '' : '有账号签到之后，这里按时间倒序列出每一次结果'"
      />
      <Table
        v-else
        row-key="__key"
        size="small"
        :columns="columns"
        :data-source="records"
        :loading="loading"
        :pagination="pagination"
        :scroll="{ x: 860 }"
        @change="onTableChange"
      >
        <template #bodyCell="{ column, record }">
          <template v-if="column.key === 'account'">
            <div class="lg-who">{{ record.name || record.nick || record.qq }}</div>
            <div class="lg-sub mono">QQ {{ record.qq }}</div>
          </template>
          <template v-else-if="column.key === 'roleId'">
            <span class="mono">{{ record.roleId || '—' }}</span>
          </template>
          <template v-else-if="column.key === 'result'">
            <span class="g-status" :class="record.ok ? 'is-ok' : 'is-err'">
              {{ record.status === 'already' ? '已签' : record.ok ? '成功' : '失败' }}
            </span>
          </template>
          <template v-else-if="column.key === 'rewards'">
            <span class="lg-reward" :title="record.rewardText">{{ record.rewardText || '—' }}</span>
          </template>
          <template v-else-if="column.key === 'msg'">
            <span class="lg-reward" :title="record.msg">{{ record.msg || '—' }}</span>
          </template>
          <template v-else-if="column.key === 'time'">
            <span class="mono lg-time">{{ record.date }} {{ record.time }}</span>
          </template>
        </template>
      </Table>
    </div>
  </div>
</template>

<script setup lang="ts">
  import { computed, onMounted, reactive, ref, watch } from 'vue';
  import { Button, Table } from 'ant-design-vue';
  import { Icon } from '/@/components/Icon';
  import GameIcon from '../_shared/GameIcon.vue';
  import GEmpty from '../_shared/GEmpty.vue';
  import GSearch from '../_shared/form/GSearch.vue';
  import GSelect from '../_shared/form/GSelect.vue';
  import type { LedgerGame, LedgerOverview, LedgerRecord } from './api';
  import { ledgerSignApi } from './api';

  defineOptions({ name: 'LedgerSignPanel' });

  const props = defineProps<{ game: LedgerGame; days: number }>();

  const loading = ref(false);
  const overview = ref<LedgerOverview>({
    available: false,
    meta: { available: false },
    today: null,
    trend: [],
    recent: [],
  });
  const records = ref<LedgerRecord[]>([]);
  const pager = reactive({ page: 1, size: 15, total: 0 });
  const filters = reactive<{ q: string; ok: string }>({ q: '', ok: '' });

  const okOptions = [
    { label: '全部结果', value: '' },
    { label: '成功 / 已签', value: 'ok' },
    { label: '失败', value: 'fail' },
  ];

  const meta = computed(() => overview.value.meta || {});
  const trend = computed(() => overview.value.trend || []);
  const summary = computed(
    () => overview.value.summary || { days: 0, records: 0, users: 0, avgOkRate: 0 },
  );
  const today = computed(
    () => overview.value.today || { date: '', total: 0, ok: 0, fail: 0, already: 0, users: 0, rate: 0 },
  );
  const maxTotal = computed(() => Math.max(1, ...trend.value.map((p) => p.total)));

  function pct(v: number) {
    return Math.round((Number(v || 0) / maxTotal.value) * 100);
  }

  const columns = [
    { title: '时间', key: 'time', width: 165 },
    { title: '账号', key: 'account', width: 170 },
    { title: '角色 UID', key: 'roleId', width: 120 },
    { title: '结果', key: 'result', width: 90 },
    { title: '奖励', key: 'rewards', width: 180 },
    { title: '说明', key: 'msg' },
  ];

  const pagination = computed(() => ({
    current: pager.page,
    pageSize: pager.size,
    total: pager.total,
    showSizeChanger: true,
    pageSizeOptions: ['15', '30', '50'],
    showTotal: (total: number) => `共 ${total} 条`,
  }));

  async function load() {
    loading.value = true;
    try {
      const [ov, rec] = await Promise.all([
        ledgerSignApi.getOverview(props.game, props.days),
        ledgerSignApi.getRecords(props.game, {
          q: filters.q || undefined,
          ok: filters.ok || undefined,
          page: pager.page,
          size: pager.size,
        }),
      ]);
      overview.value = ov;
      records.value = (rec?.list || []).map((r: any, i: number) => ({
        ...r,
        __key: `${r.date}-${r.time}-${r.qq}-${r.roleId}-${i}`,
      }));
      pager.total = rec?.total ?? 0;
    } catch {
      records.value = [];
      pager.total = 0;
    } finally {
      loading.value = false;
    }
  }

  function resetPage() {
    pager.page = 1;
    load();
  }

  function onTableChange(pag: any) {
    pager.page = pag?.current ?? 1;
    pager.size = pag?.pageSize ?? 15;
    load();
  }

  watch(
    () => [props.game, props.days],
    () => {
      pager.page = 1;
      filters.q = '';
      filters.ok = '';
      load();
    },
  );

  onMounted(load);
</script>

<style scoped lang="less">
  .lg-sign {
    display: flex;
    flex-direction: column;
    gap: 14px;
  }

  .lg-empty {
    display: flex;
    gap: 8px;
    align-items: flex-start;
    padding: 18px 16px;
    font-size: 13px;
    line-height: 1.6;
    color: var(--g-text-sub);
    background: var(--g-card-bg-soft);
    border: 1px dashed var(--g-card-border-strong);
    border-radius: 10px;
  }

  /* 趋势柱：成功在下、失败在上，颜色区分一眼看出哪天出错 */
  .lg-chart {
    display: flex;
    gap: 6px;
    align-items: flex-end;
    height: 168px;
    padding: 8px 4px 0;
    overflow-x: auto;
  }

  .lg-bar {
    display: flex;
    flex: 1 0 26px;
    flex-direction: column;
    gap: 6px;
    align-items: center;
    min-width: 26px;
  }

  .lg-bar__stack {
    display: flex;
    flex-direction: column;
    justify-content: flex-end;
    width: 100%;
    height: 132px;
    overflow: hidden;
    background: var(--g-chip-bg);
    border-radius: 6px;
  }

  .lg-bar__ok {
    display: block;
    width: 100%;
    background: linear-gradient(180deg, #4ed4a4, #2fa87c);
  }

  .lg-bar__fail {
    display: block;
    width: 100%;
    background: linear-gradient(180deg, #ff8e8e, #e35d5d);
  }

  .lg-bar__date {
    font-size: 11px;
    color: var(--g-text-mute);
  }

  .lg-who {
    font-size: 13px;
    font-weight: 600;
    color: var(--g-text);
  }

  .lg-sub {
    font-size: 11.5px;
    color: var(--g-text-mute);
  }

  .lg-reward {
    display: inline-block;
    max-width: 100%;
    overflow: hidden;
    font-size: 12.5px;
    color: var(--g-text-sub);
    white-space: nowrap;
    text-overflow: ellipsis;
  }

  .lg-time {
    font-size: 12px;
    color: var(--g-text-sub);
  }

  .db-kpi__icon.is-plain {
    background: var(--g-card-bg-soft);
    border: 1px solid var(--g-card-border);
  }
</style>
