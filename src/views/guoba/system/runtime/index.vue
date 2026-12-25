<template>
  <div class="rt-page">
    <div class="rt">
      <!-- ============================ 顶部状态条 ============================ -->
      <section class="rt-top g-card">
        <div class="rt-top__main">
          <span class="rt-dot" :class="status?.running ? 'is-on' : 'is-off'" />
          <div>
            <div class="rt-top__title">ComWeChat 客户端</div>
            <div class="rt-top__sub">
              {{ status?.running ? `PID ${status?.pid} · ${status?.name}` : '未运行' }}
            </div>
          </div>
        </div>
        <div class="rt-top__side">
          <Tag :color="status?.running ? 'green' : 'red'">
            {{ status?.running ? 'ONLINE' : 'OFFLINE' }}
          </Tag>
          <Button size="small" :loading="loading" @click="pullAll">刷新</Button>
        </div>
      </section>

      <Spin :spinning="loading && !status">
        <!-- ============================ ① 进程级运行监控 ============================ -->
        <Card class="rt-card" title="进程级运行监控" size="small">
          <Row :gutter="12">
            <Col :span="8" v-for="m in procMetrics" :key="m.k">
              <div class="rt-stat">
                <span class="rt-stat__k">{{ m.k }}</span>
                <b class="rt-stat__v">{{ m.v }}</b>
              </div>
            </Col>
          </Row>
          <Alert
            v-if="status?.error"
            type="warning"
            style="margin-top: 10px"
            :message="`状态采集异常：${status.error}（进程可能未启动或 PowerShell 不可用）`"
          />
        </Card>

        <!-- ============================ ② 实时日志流 ============================ -->
        <Card class="rt-card" title="实时日志流（ComWeChat 客户端）" size="small">
          <template #extra>
            <Badge
              :status="streamState === 'live' ? 'processing' : streamState === 'down' ? 'error' : 'default'"
              :text="streamState === 'live' ? '实时' : streamState === 'down' ? '断流重连中' : '未连接'"
            />
          </template>
          <div class="rt-log-bar">
            <GSelect
              v-model="selectedFile"
              size="sm"
              width="300px"
              placeholder="选择日志文件"
              :options="fileOptions"
              @change="onFileChange"
            />
            <GSelect
              v-model="levelFilter"
              size="sm"
              width="110px"
              :options="levelOptions"
              @change="applyFilter"
            />
            <GInput
              v-model="qFilter"
              size="sm"
              width="180px"
              placeholder="关键字过滤"
              @press-enter="applyFilter"
              @update:model-value="onQChange"
            />
          </div>
          <div ref="termRef" class="rt-term" @scroll="onScroll">
            <div v-if="!entries.length" class="rt-term__empty">
              等待日志…（选择上方文件后开始实时跟随）
            </div>
            <div v-for="(e, i) in entries" :key="i" :class="['ln', lvlClass(e.level)]">{{ e.text }}</div>
          </div>
        </Card>

        <Row :gutter="12">
          <!-- ============================ ③ 实时会话动态 ============================ -->
          <Col :xs="24" :lg="12">
            <Card class="rt-card" title="实时会话动态（荧 / lumi 实时）" size="small">
              <Row :gutter="12">
                <Col :span="8" v-for="m in liveMetrics" :key="m.k">
                  <div class="rt-stat">
                    <span class="rt-stat__k">{{ m.k }}</span>
                    <b class="rt-stat__v">{{ m.v }}</b>
                  </div>
                </Col>
              </Row>
              <div v-if="liveErr" class="rt-note is-warn">实时数据读取失败：{{ liveErr }}</div>
            </Card>
          </Col>

          <!-- ============================ ④ 插件 / 系统健康快照 ============================ -->
          <Col :xs="24" :lg="12">
            <Card class="rt-card" title="插件 / 系统健康快照" size="small">
              <div class="rt-snap">
                <div class="rt-snap__item">
                  <span class="rt-snap__k">插件加载</span>
                  <b :class="healthErr ? 'is-warn-t' : healthBad > 0 ? 'is-warn-t' : 'is-on-t'">
                    {{ healthErr ? '读取失败' : `${healthOk} 正常 / ${healthBad} 异常` }}
                  </b>
                </div>
                <div class="rt-snap__item">
                  <span class="rt-snap__k">近期告警</span>
                  <b :class="alertsErr ? 'is-warn-t' : 'is-on-t'">
                    {{ alertsErr ? '读取失败' : `${alertCount} 条` }}
                  </b>
                </div>
                <div class="rt-snap__item">
                  <span class="rt-snap__k">定时任务</span>
                  <b :class="tasksErr ? 'is-warn-t' : 'is-on-t'">
                    {{ tasksErr ? '读取失败' : `${taskOn} 启用 / ${taskTotal} 总数` }}
                  </b>
                </div>
              </div>
            </Card>
          </Col>
        </Row>
      </Spin>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted, nextTick } from 'vue'
import { Card, Row, Col, Tag, Button, Badge, Alert, Spin } from 'ant-design-vue'
import GSelect from '../_shared/form/GSelect.vue'
import GInput from '../_shared/form/GInput.vue'
import { defHttp } from '/@/utils/http/axios'
import { clientApi, clientLogStreamUrl } from './api'
import type { ClientStatus, ClientLogEntry } from './api'
import { lumiApi } from '/@/views/guoba/system/lumi/api'
import { pluginHealthApi } from '/@/views/guoba/system/pluginhealth/api'
import { alertCenterApi } from '/@/views/guoba/system/alertcenter/api'
import { cronApi } from '/@/views/guoba/system/scheduler/api'

defineOptions({ name: 'Runtime' })

/* ------------------------------ ① 进程状态 ------------------------------ */

const status = ref<ClientStatus | null>(null)
const loading = ref(false)
const host = ref<{ cpu: string; mem: string } | null>(null)

const procMetrics = computed(() => {
  const s = status.value
  const base: { k: string; v: string }[] = []
  if (!s || !s.running) {
    base.push(
      { k: '进程', v: '未运行' },
      { k: '运行时长', v: '—' },
      { k: 'CPU 占用', v: '—' },
      { k: '内存 RSS', v: '—' },
      { k: '虚拟内存', v: '—' },
      { k: '线程 / 句柄', v: '—' },
      { k: 'CWeChat', v: s?.cwechatRunning ? '已注入' : '未注入' },
    )
  } else {
    base.push(
      { k: 'PID', v: String(s.pid) },
      { k: '运行时长', v: fmtUptime(s.uptimeMs) },
      { k: 'CPU 占用', v: `${s.cpuPercent ?? '—'}%` },
      { k: '内存 RSS', v: fmtBytes(s.memRssBytes) },
      { k: '虚拟内存', v: fmtBytes(s.memVirtualBytes) },
      { k: '线程 / 句柄', v: `${s.threads} / ${s.handles}` },
      { k: 'CWeChat', v: s.cwechatRunning ? `已注入(${s.cwechatPid})` : '未注入' },
      { k: '逻辑核数', v: String(s.cpuCores ?? '—') },
    )
  }
  if (host.value) {
    base.push({ k: '宿主 CPU', v: host.value.cpu }, { k: '宿主内存', v: host.value.mem })
  }
  return base
})

async function pullStatus() {
  try {
    status.value = await clientApi.status()
  } catch (e: any) {
    status.value = { running: false, error: e?.message || String(e) }
  }
}

async function pullHost() {
  try {
    const si: any = await defHttp.get({ url: '/admin/sysinfo/info' })
    const cpu = si?.cpu?.usedPercent ?? si?.cpu?.used ?? null
    const memUsed = si?.memory?.usedPercent ?? si?.memory?.used ?? null
    host.value = {
      cpu: cpu == null ? '—' : `${Math.round(Number(cpu) * 10) / 10}%`,
      mem: memUsed == null ? '—' : `${Math.round(Number(memUsed) * 10) / 10}%`,
    }
  } catch {
    host.value = null
  }
}

/* ------------------------------ ② 实时日志流 ------------------------------ */

const fileList = ref<{ file: string; name: string; kind: string; size: number }[]>([])
const selectedFile = ref('')
const levelFilter = ref('ALL')
const qFilter = ref('')
const entries = ref<ClientLogEntry[]>([])
const streamState = ref<'off' | 'live' | 'down'>('off')
const streamErr = ref('')

const levelOptions = [
  { label: '全部', value: 'ALL' },
  { label: 'INFO', value: 'INFO' },
  { label: 'WARN', value: 'WARN' },
  { label: 'ERROR', value: 'ERROR' },
  { label: 'DEBUG', value: 'DEBUG' },
  { label: 'FATAL', value: 'FATAL' },
]

const fileOptions = computed(() =>
  fileList.value.map((f) => ({
    label: `${f.name}  (${fmtBytes(f.size)})`,
    value: f.file,
  })),
)

let es: EventSource | null = null
const termRef = ref<HTMLElement | null>(null)
const stickBottom = ref(true)

function lvlClass(level: string) {
  return `lv-${String(level || 'INFO').toUpperCase()}`
}

function appendEntries(list: ClientLogEntry[]) {
  if (!list?.length) return
  const next = entries.value.concat(list)
  if (next.length > 2000) next.splice(0, next.length - 2000)
  entries.value = next
  nextTick(() => {
    const el = termRef.value
    if (el && stickBottom.value) el.scrollTop = el.scrollHeight
  })
}

function onScroll(e: Event) {
  const el = e.target as HTMLElement
  stickBottom.value = el.scrollHeight - el.scrollTop - el.clientHeight < 60
}

function closeStream() {
  if (es) {
    es.close()
    es = null
  }
  streamState.value = 'off'
}

function openStream() {
  closeStream()
  if (!selectedFile.value) return
  const url = clientLogStreamUrl({
    file: selectedFile.value,
    level: levelFilter.value,
    q: qFilter.value,
  })
  es = new EventSource(url)
  es.onopen = () => {
    streamState.value = 'live'
    streamErr.value = ''
  }
  es.onmessage = (ev) => {
    let msg: any
    try {
      msg = JSON.parse(ev.data)
    } catch {
      return
    }
    if (msg.type === 'open') {
      streamState.value = 'live'
      entries.value = []
    } else if (msg.type === 'entries') {
      appendEntries(msg.entries)
    } else if (msg.type === 'reset') {
      entries.value = []
    } else if (msg.type === 'error') {
      streamErr.value = msg.message
    }
  }
  es.onerror = () => {
    streamState.value = 'down'
  }
}

async function fetchBacklog() {
  if (!selectedFile.value) return
  try {
    const data = await clientApi.log({
      file: selectedFile.value,
      lines: 300,
      level: levelFilter.value,
      q: qFilter.value,
    })
    entries.value = data.entries || []
    nextTick(() => {
      const el = termRef.value
      if (el) el.scrollTop = el.scrollHeight
    })
  } catch (e: any) {
    streamErr.value = e?.message || String(e)
  }
}

async function onFileChange() {
  entries.value = []
  await fetchBacklog()
  openStream()
}

async function applyFilter() {
  await fetchBacklog()
  openStream()
}

let qTimer: any = null
function onQChange() {
  clearTimeout(qTimer)
  qTimer = setTimeout(applyFilter, 400)
}

async function loadFiles() {
  try {
    const r = await clientApi.logs()
    fileList.value = r.files || []
    if (!selectedFile.value && fileList.value.length) {
      selectedFile.value = fileList.value[0].file
      await onFileChange()
    }
  } catch (e: any) {
    streamErr.value = e?.message || String(e)
  }
}

/* ------------------------------ ③ 实时会话动态 ------------------------------ */

const live = ref<any>(null)
const liveErr = ref('')

const liveMetrics = computed(() => {
  const l = live.value
  if (!l) {
    return [
      { k: '在线', v: '—' },
      { k: '今日 Token', v: '—' },
      { k: '今日调用', v: '—' },
      { k: '活跃会话', v: '—' },
      { k: '预算占比', v: '—' },
      { k: '预算模式', v: '—' },
    ]
  }
  return [
    { k: '在线', v: l.online ? '是' : '否' },
    { k: '今日 Token', v: l.todayTokens != null ? String(l.todayTokens) : '—' },
    { k: '今日调用', v: l.todayCalls != null ? String(l.todayCalls) : '—' },
    { k: '活跃会话', v: l.peers != null ? String(l.peers) : '—' },
    { k: '预算占比', v: l.ratio != null ? `${Math.round(l.ratio * 100)}%` : '—' },
    { k: '预算模式', v: l.mode || '—' },
  ]
})

async function pullLive() {
  try {
    live.value = await lumiApi.live()
    liveErr.value = ''
  } catch (e: any) {
    liveErr.value = e?.message || String(e)
  }
}

/* ------------------------------ ④ 健康快照 ------------------------------ */

const healthOk = ref(0)
const healthBad = ref(0)
const healthErr = ref('')
const alertCount = ref(0)
const alertsErr = ref('')
const taskOn = ref(0)
const taskTotal = ref(0)
const tasksErr = ref('')

async function pullHealth() {
  try {
    const rows: any[] = (await pluginHealthApi.list()) || []
    let ok = 0
    let bad = 0
    for (const r of rows) {
      if (r.level === 'error' || r.level === 'warn' || r.status === 'error') bad++
      else ok++
    }
    healthOk.value = ok
    healthBad.value = bad
    healthErr.value = ''
  } catch (e: any) {
    healthErr.value = e?.message || String(e)
  }

  try {
    const al: any = await alertCenterApi.list()
    const list = al?.list || al?.rows || al || []
    alertCount.value = Array.isArray(list) ? list.length : Number(list) || 0
    alertsErr.value = ''
  } catch (e: any) {
    alertsErr.value = e?.message || String(e)
  }

  try {
    const t: any = await cronApi.getTasks()
    const list = t?.list || t?.rows || t || []
    const arr = Array.isArray(list) ? list : []
    taskTotal.value = arr.length
    taskOn.value = arr.filter((x: any) => x.enabled !== false).length
    tasksErr.value = ''
  } catch (e: any) {
    tasksErr.value = e?.message || String(e)
  }
}

/* ------------------------------ 聚合拉取 + 轮询 ------------------------------ */

async function pullAll() {
  loading.value = true
  await Promise.all([pullStatus(), pullHost(), pullLive(), pullHealth()])
  loading.value = false
}

let tStatus: any, tLive: any, tHealth: any

onMounted(async () => {
  await loadFiles()
  await pullAll()
  tStatus = setInterval(pullStatus, 3000)
  tLive = setInterval(pullLive, 10000)
  tHealth = setInterval(pullHealth, 15000)
})

onUnmounted(() => {
  closeStream()
  clearInterval(tStatus)
  clearInterval(tLive)
  clearInterval(tHealth)
})

/* ------------------------------ 格式化 ------------------------------ */

function fmtUptime(ms?: number) {
  const n = Number(ms) || 0
  if (!n) return '—'
  const s = Math.floor(n / 1000)
  const d = Math.floor(s / 86400)
  const h = Math.floor((s % 86400) / 3600)
  const m = Math.floor((s % 3600) / 60)
  if (d) return `${d}天 ${h}时${m}分`
  if (h) return `${h}时${m}分`
  return `${m}分`
}

function fmtBytes(n?: number) {
  const v = Number(n) || 0
  if (v < 1024) return `${v} B`
  if (v < 1024 * 1024) return `${(v / 1024).toFixed(1)} KB`
  if (v < 1024 * 1024 * 1024) return `${(v / 1024 / 1024).toFixed(1)} MB`
  return `${(v / 1024 / 1024 / 1024).toFixed(2)} GB`
}
</script>

<style lang="less" scoped>
.rt-page {
  margin-top: 2px;
}
.rt {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.g-card {
  background: var(--g-card-bg);
  border: 1px solid var(--g-card-border);
  border-radius: 14px;
}

.rt-top {
  display: flex;
  align-items: center;
  gap: 18px;
  padding: 14px 18px;

  &__main {
    display: flex;
    align-items: center;
    gap: 10px;
  }
  &__title {
    font-size: 15px;
    font-weight: 600;
    color: var(--g-text);
  }
  &__sub {
    margin-top: 2px;
    font-size: 12px;
    font-weight: 400;
    color: var(--g-text-mute);
  }
  &__side {
    display: flex;
    align-items: center;
    gap: 10px;
    margin-left: auto;
  }
}

.rt-dot {
  width: 12px;
  height: 12px;
  border-radius: 50%;
  &.is-on {
    background: #3fae72;
    box-shadow: 0 0 0 3px rgb(63 174 114 / 16%);
  }
  &.is-off {
    background: #bcc5cf;
  }
}

.rt-card {
  background: var(--g-card-bg);
  border: 1px solid var(--g-card-border);
  border-radius: 14px;
  :deep(.ant-card-head) {
    border-bottom: 1px solid var(--g-card-border);
    min-height: 42px;
  }
  :deep(.ant-card-head-title) {
    color: var(--g-text);
    font-size: 13px;
  }
}

.rt-stat {
  display: flex;
  flex-direction: column;
  padding: 10px 12px;
  background: var(--g-card-bg);
  border: 1px solid var(--g-card-border);
  border-radius: 10px;
  margin-bottom: 8px;
  &__k {
    font-size: 11px;
    color: var(--g-text-mute);
    margin-bottom: 3px;
  }
  &__v {
    font-size: 15px;
    font-weight: 650;
    color: var(--g-text);
    font-variant-numeric: tabular-nums;
    word-break: break-all;
  }
}

.rt-log-bar {
  display: flex;
  gap: 8px;
  margin-bottom: 10px;
  flex-wrap: wrap;
}

.rt-term {
  height: 360px;
  overflow-y: auto;
  background: #060a12;
  border: 1px solid var(--g-card-border);
  border-radius: 10px;
  padding: 10px 12px;
  font-family: ui-monospace, Consolas, monospace;
  font-size: 12px;
  line-height: 1.6;
  color: #b9c6d6;
  &__empty {
    color: var(--g-text-mute);
    text-align: center;
    margin-top: 140px;
  }
}

.ln {
  white-space: pre-wrap;
  word-break: break-all;
}
.lv-INFO { color: #b9c6d6; }
.lv-DEBUG { color: #7c96b6; }
.lv-WARN { color: #e0a04e; }
.lv-ERROR { color: #ef6d8d; }
.lv-FATAL { color: #c77dff; }

.rt-snap {
  display: flex;
  flex-direction: column;
  gap: 10px;
  &__item {
    display: flex;
    justify-content: space-between;
    align-items: center;
    padding: 10px 12px;
    background: var(--g-card-bg);
    border: 1px solid var(--g-card-border);
    border-radius: 10px;
  }
  &__k {
    font-size: 12px;
    color: var(--g-text-mute);
  }
  b {
    font-size: 14px;
    font-weight: 650;
    color: var(--g-text);
    font-variant-numeric: tabular-nums;
    &.is-on-t { color: var(--g-green); }
    &.is-warn-t { color: #ef6d8d; }
  }
}

.rt-note {
  margin-top: 10px;
  font-size: 12px;
  color: var(--g-amber);
}

.is-on-t { color: var(--g-green); }
.is-warn-t { color: #ef6d8d; }
</style>
