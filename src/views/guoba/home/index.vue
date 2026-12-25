<template>
  <div class="g-page home ds">
    <!-- ==================== 顶栏：问候 + 区间 + 时钟（数据总览的区间切换并到这里） ==================== -->
    <header class="ds-top">
      <div class="ds-top__brand">
        <span class="ds-top__hi">{{ greeting }}，管理员</span>
        <em>{{ tip }}</em>
        <span v-if="overview.updatedAt" class="ds-top__upd">数据更新于 {{ shortTime(overview.updatedAt) }}</span>
      </div>
      <div class="ds-top__live">
        <div class="ds-seg">
          <b v-for="d in [7, 14, 30, 90, 120]" :key="d" :class="{ on: trendDays === d }" @click="setTrendDays(d)">{{ d }}天</b>
        </div>
        <button type="button" class="ds-refresh" :disabled="loading" @click="refresh()">
          {{ loading ? '刷新中' : '刷新' }}
        </button>
        <span class="ds-live"><i />LIVE</span>
        <span class="ds-clock mono">{{ clock }}</span>
        <button type="button" class="ds-fs" @click="toggleFull">{{ isFull ? '退出全屏' : '全屏' }}</button>
      </div>
    </header>

    <!-- ==================== KPI：8 项 · 零裸数字（每项一个图形载体） ==================== -->
    <section class="ds-kpis">
      <div v-for="k in kpis" :key="k.key" class="ds-kpi" :style="{ '--kc': k.color }">
        <span class="ds-kpi__label">{{ k.label }}</span>
        <b class="ds-kpi__value">{{ k.value }}<small v-if="k.unit">{{ k.unit }}</small></b>
        <div class="ds-kpi__vis">
          <svg v-if="k.vis === 'spark'" viewBox="0 0 120 26" preserveAspectRatio="none">
            <path :d="sparkArea(k.spark)" fill="rgba(77,232,194,.12)" />
            <path :d="sparkLine(k.spark)" fill="none" stroke="var(--kc)" stroke-width="1.5" />
          </svg>
          <svg v-else-if="k.vis === 'ring'" viewBox="0 0 44 44" class="ds-kpi__ring">
            <circle cx="22" cy="22" r="17" fill="none" stroke="rgba(150,180,235,.16)" stroke-width="4" />
            <circle cx="22" cy="22" r="17" fill="none" stroke="var(--kc)" stroke-width="4" stroke-linecap="round" :stroke-dasharray="k.ringDash" transform="rotate(-90 22 22)" />
            <text x="22" y="26" text-anchor="middle" font-size="11" fill="currentColor">{{ k.ringText }}</text>
          </svg>
          <div v-else-if="k.vis === 'stack'" class="ds-kpi__stack">
            <i v-for="(seg, si) in k.stack" :key="si" :style="{ flex: seg.w, background: seg.bg }" />
          </div>
          <div v-else-if="k.vis === 'dots'" class="ds-kpi__dots">
            <template v-if="(k.total || 0) <= 10">
  <i v-for="n in Math.min(Math.max(k.total || 0, 1), 10)" :key="n" :class="{ bad: n > (k.ok || 0) }" />
</template>
<div v-else class="ds-kpi__hbar"><i :style="{ width: k.barW + '%' }" /></div>
          </div>
          <div v-else-if="k.vis === 'lamp'" class="ds-kpi__lamp"><i />{{ k.lampText }}</div>
        </div>
        <span class="ds-kpi__foot">{{ k.foot }}</span>
      </div>
    </section>

    <!-- ==================== 第一屏：趋势（8 列）+ 她（4 列） ==================== -->
    <section class="ds-grid">
      <div class="ds-card ds-span8 ds-trend">
        <div class="ds-card__hd">
          <h3>消息趋势</h3>
          <span class="ds-card__x">
            <i class="dot dot--ice" />接收
            <i class="dot dot--warm" style="margin-left: 8px" />发送
          </span>
        </div>
        <div ref="trendRef" class="ds-echart ds-echart--trend"></div>
      </div>

      <div class="ds-card ds-span4 ds-rc">
        <div class="ds-card__hd"><h3>运行核心</h3><span class="ds-card__x"><span class="ds-tag-s ds-tag-s--b">实时 2s</span></span></div>
        <div class="ds-rc__row">
          <svg viewBox="0 0 44 44" class="ds-rc__ring">
            <circle cx="22" cy="22" r="17" fill="none" stroke="rgba(150,180,235,.16)" stroke-width="4" />
            <circle cx="22" cy="22" r="17" fill="none" stroke="#4de8c2" stroke-width="4" stroke-linecap="round" :stroke-dasharray="rcCpuDash" transform="rotate(-90 22 22)" />
            <text x="22" y="24" text-anchor="middle" font-size="11" fill="currentColor">{{ rcCpuText }}</text>
            <text x="22" y="36" text-anchor="middle" font-size="11" fill="#8ea3c2">CPU</text>
          </svg>
          <svg viewBox="0 0 44 44" class="ds-rc__ring">
            <circle cx="22" cy="22" r="17" fill="none" stroke="rgba(150,180,235,.16)" stroke-width="4" />
            <circle cx="22" cy="22" r="17" fill="none" stroke="#7fb3ff" stroke-width="4" stroke-linecap="round" :stroke-dasharray="rcMemDash" transform="rotate(-90 22 22)" />
            <text x="22" y="24" text-anchor="middle" font-size="11" fill="currentColor">{{ rcMemText }}</text>
            <text x="22" y="36" text-anchor="middle" font-size="11" fill="#8ea3c2">内存</text>
          </svg>
          <div class="ds-rc__bars">
            <div class="dim" style="font-size:11px;">活动内存 {{ rcMemAct }}</div>
            <div class="ds-rc__track"><i :style="{ width: rcMemBar + '%' }" /></div>
            <div class="dim" style="font-size:11px;">堆内存 {{ rcHeapUsed }} / {{ rcHeapTotal }} MB</div>
            <div class="ds-rc__track"><i style="background: #7fb3ff;" :style="{ width: rcHeapPct + '%' }" /></div>
          </div>
        </div>
        <div class="ds-rc__foot">{{ rcHw }}</div>
      </div>
    </section>

    <!-- ==================== 第二屏：她 / 热力 / TOKEN（各 4 列） ==================== -->
    <section class="ds-grid">
      <div class="ds-card ds-span4 ds-her">
        <div class="ds-card__hd"><h3>她今天</h3><a @click="go('/lumi')">驾驶舱 ›</a></div>
        <div class="ds-her__nums">
          <div><span>今日对话</span><b class="mono">{{ lumiHer.talk }}</b><small>句</small></div>
          <div><span>记住的事</span><b class="mono">{{ lumiHer.facts }}</b><small>条</small></div>
          <div><span>关系</span><b class="mono">{{ lumiHer.persons }}</b><small>人</small></div>
          <div><span>心情</span><b class="ds-her__mood">{{ lumiHer.mood }}</b></div>
        </div>

        <div class="ds-her__moodrow">
          <span>心情曲线 · 近 24 次冲击</span>
          <svg viewBox="0 0 280 40" class="ds-mood__svg" preserveAspectRatio="none">
            <line x1="0" y1="20" x2="280" y2="20" stroke="rgba(150,180,235,.18)" stroke-dasharray="3 4" />
            <path :d="moodPath" fill="none" stroke="var(--ui-warm, #f2c9b8)" stroke-width="1.8" />
          </svg>
        </div>


        <div class="ds-her__token">
          <span>TOKEN 今日 {{ thousands(lumi.usage?.today || 0) }} / {{ thousands(lumi.usage?.budget || 0) }} · 已用 {{ usagePct }}%</span>
          <i :style="{ width: `${usagePct}%` }" />
        </div>
      </div>
      <div class="ds-card ds-span4 ds-heat">
        <div class="ds-card__hd"><h3>24 小时活跃热力</h3><span class="ds-card__x">行 = 星期 · 列 = 小时</span></div>
        <div class="ds-heat__grid">
          <template v-for="(row, ri) in heat.rows" :key="ri">
            <span class="ds-heat__wd">{{ WD[ri] }}</span>
            <i
              v-for="(c, hi) in row"
              :key="hi"
              class="ds-heat__cell"
              :style="{ background: heatCell(c) }"
              :title="`周${WD[ri]} ${hi} 点 · ${c} 条`"
            />
          </template>
        </div>
        <div class="ds-heat__foot">
          <span>峰值 {{ thousands(heat.max) }} 条/小时</span>
          <span>低谷时段可用来挑推送时机</span>
        </div>
      </div>

      <div class="ds-card ds-span4 ds-tok7">
        <div class="ds-card__hd">
          <h3>7 日 TOKEN 消耗</h3>
          <span class="ds-card__x">今日 <b class="mono">{{ thousands(lumi.usage?.today || 0) }}</b></span>
        </div>
        <svg class="ds-tok7__svg" viewBox="0 0 350 122" preserveAspectRatio="xMidYMid meet">
          <defs>
            <linearGradient id="tokIce" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="rgba(143,192,245,.9)" />
              <stop offset="100%" stop-color="rgba(143,192,245,.12)" />
            </linearGradient>
            <linearGradient id="tokWarm" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="rgba(242,201,184,.95)" />
              <stop offset="100%" stop-color="rgba(242,201,184,.16)" />
            </linearGradient>
          </defs>
          <line x1="8" y1="30" x2="342" y2="30" stroke="rgba(150,180,235,.10)" stroke-dasharray="3 5" />
          <line x1="8" y1="64" x2="342" y2="64" stroke="rgba(150,180,235,.10)" stroke-dasharray="3 5" />
          <g v-for="(d, i) in tokenDays.items" :key="d.date">
            <rect
              :x="19 + i * 47"
              :y="96 - ((d.tokens || 0) / tokenDays.max) * 76"
              width="22"
              :height="Math.max(2, ((d.tokens || 0) / tokenDays.max) * 76)"
              rx="4"
              :fill="i === tokenDays.items.length - 1 ? 'url(#tokWarm)' : 'url(#tokIce)'"
            />
            <text :x="30 + i * 47" :y="88 - ((d.tokens || 0) / tokenDays.max) * 76" text-anchor="middle" font-size="9.5" fill="#c9d8ef">
              {{ ((d.tokens || 0) / 10000).toFixed(1) }}万
            </text>
            <text :x="30 + i * 47" y="114" text-anchor="middle" font-size="10" fill="#9db0ce">{{ d.date }}</text>
          </g>
        </svg>
      </div>

    </section>

    <!-- ==================== 数据资产：快照覆盖 / 通道（8 列） + 模型（4 列） ==================== -->
    <section class="ds-grid">
      <div class="ds-card ds-span8 ds-assets">
        <div class="ds-card__hd">
          <h3>数据资产 · 快照覆盖曲线</h3>
          <span class="ds-card__x"><span class="ds-tag-s">快照</span><span class="ds-tag-s ds-tag-s--b">整点采集</span></span>
        </div>
        <svg class="ds-assets__curve" viewBox="0 0 560 54" preserveAspectRatio="none">
          <path :d="assetsArea" fill="rgba(77,232,194,.10)" />
          <path :d="assetsLine" fill="none" stroke="#4de8c2" stroke-width="1.8" />
        </svg>
        <div class="ds-assets__nums">
          <div><b class="mono">{{ dailyStats.days }}</b><span>天快照覆盖</span></div>
          <div><b class="mono">{{ dailyStats.firstDay }}</b><span>最早快照日</span></div>
          <div><b class="mono">{{ thousands(dailyStats.snapTotal) }}</b><span>快照入账消息</span></div>
          <div><b class="mono">{{ providers.length }}</b><span>快照通道接入插件</span></div>
        </div>
      </div>
      <div class="ds-card ds-span4 ds-models">
        <div class="ds-card__hd"><h3>模型用量</h3><span class="ds-card__x">tokens 累计</span></div>
        <div v-for="m in modelBars" :key="m.model" class="ds-model__row">
          <span class="ds-model__name mono">{{ m.model }}</span>
          <div class="ds-model__bar"><i :style="{ width: `${m.pct}%` }" /></div>
          <b class="ds-model__num mono">{{ m.tokensText }}</b>
        </div>
        <div v-if="!modelBars.length" class="ds-empty">今日无调用</div>
        <div class="ds-model__foot">
          <span>今日调用 {{ thousands(aiCalls) }} 次</span>
          <span v-if="aiFallback">回退 {{ aiFallback }} 次</span>
          <span v-else>无回退</span>
        </div>
      </div>
    </section>

    <!-- ==================== 波场节律：7×24 活跃塔 3D（整行） ==================== -->
    <section class="ds-grid">
      <div class="ds-card ds-span12 ds-tower">
        <div class="ds-card__hd">
          <h3>波场节律</h3>
          <span class="ds-card__x">
            <span class="ds-seg2"><b :class="{ on: rhythmMode === 'tower' }" @click="rhythmMode = 'tower'">3D 塔</b><b :class="{ on: rhythmMode === 'spark' }" @click="rhythmMode = 'spark'">走势</b></span>
            <span class="ds-tag-s">快照热力</span>
          </span>
        </div>
        <div v-show="rhythmMode === 'tower'" ref="towerRef" class="ds-tower__cv"></div>
        <div v-if="rhythmMode === 'spark' && sparkRows.length" class="ds-tower__spark">
          <div v-for="g in sparkRows" :key="g.gid" class="ds-spark__row">
            <b class="ds-spark__name" :title="g.name || g.gid">{{ g.name || shortGid(g.gid) }}</b>
            <svg class="ds-spark__svg" viewBox="0 0 120 34" preserveAspectRatio="none">
              <line x1="0" y1="29" x2="120" y2="29" stroke="rgba(77,232,194,0.12)" stroke-width="1" vector-effect="non-scaling-stroke" />
              <path :d="g.area" fill="rgba(77,232,194,0.10)" />
              <path :d="g.line" fill="none" stroke="rgba(77,232,194,0.62)" stroke-width="1.4" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke" />
            </svg>
            <span class="ds-spark__meta"><b>{{ fmtNum(g.total) }}</b><em>峰值 {{ g.peak }}</em></span>
          </div>
        </div>
        <div v-else-if="rhythmMode === 'spark'" class="ds-empty">暂无群活跃数据</div>
      </div>
    </section>
    <!-- ==================== 第三屏：关系 / 群排行 / 用户排行（各 4 列） ==================== -->
    <section class="ds-grid">
      <div class="ds-card ds-span4 ds-aff">
        <div class="ds-card__hd"><h3>她记得谁</h3><a @click="go('/lumi')">记忆页 ›</a></div>
        <div v-for="(a, i) in affTop" :key="a.name" class="ds-aff__row">
          <b class="ds-aff__rank mono">{{ i + 1 }}</b>
          <div class="ds-aff__mid">
            <div class="ds-aff__line"><span>{{ a.name }}</span><em>{{ a.tier }}</em></div>
            <div class="ds-aff__bar"><i :style="{ width: `${Math.round(((a.score || 0) / affMax) * 100)}%` }" /></div>
          </div>
          <b class="ds-aff__score mono">{{ a.score }}</b>
        </div>
        <div v-if="!affTop.length" class="ds-empty">暂无名单</div>
      </div>

      <div class="ds-card ds-span4 ds-top8">
        <div class="ds-card__hd"><h3>群消息量 TOP 8</h3><a @click="go('/groups')">群数据 ›</a></div>
        <div v-for="(g, i) in topGroups" :key="g.gid" class="ds-top8__row">
          <b class="ds-top8__rank mono">{{ i + 1 }}</b>
          <div class="ds-top8__mid">
            <div class="ds-top8__line"><span>{{ g.name || shortGid(g.gid) }}</span><em>{{ thousands(g.total) }}</em></div>
            <div class="ds-top8__bar"><i :style="{ width: `${Math.round(((g.total || 0) / topMax) * 100)}%` }" /></div>
          </div>
        </div>
        <div v-if="!topGroups.length" class="ds-empty">暂无群数据</div>
      </div>

      <div class="ds-card ds-span4 ds-users8">
        <div class="ds-card__hd"><h3>用户消息量 TOP 8</h3><a @click="go('/users-data')">用户数据 ›</a></div>
        <div v-for="(u, i) in userRows" :key="u.uid" class="ds-top8__row">
          <b class="ds-top8__rank mono">{{ i + 1 }}</b>
          <div class="ds-top8__mid">
            <div class="ds-top8__line">
              <span>{{ u.name || shortUid(u.uid) }}</span>
              <em>{{ thousands(u.total) }}</em>
            </div>
            <div class="ds-top8__bar ds-top8__bar--warm"><i :style="{ width: u.width }" /></div>
          </div>
        </div>
        <div v-if="!userRows.length" class="ds-empty">暂无用户数据</div>
      </div>
    </section>

    <!-- ==================== 第四屏：分布 / 活跃群 / 插件体量（各 4 列） ==================== -->
    <section class="ds-grid">
      <div class="ds-card ds-span4 ds-donut">
        <div class="ds-card__hd"><h3>米游社缓存分布</h3><span class="ds-card__x">按游戏</span></div>
        <div v-show="cacheSlices.length" ref="gameRef" class="ds-echart ds-echart--donut"></div>
        <div v-if="!cacheSlices.length" class="ds-empty">暂无缓存数据</div>
      </div>

      <div class="ds-card ds-span4 ds-actg">
        <div class="ds-card__hd"><h3>最近活跃群</h3><a @click="go('/groups')">全部 ›</a></div>
        <div v-for="g in activeGroups" :key="g.gid" class="ds-actg__row">
          <div class="ds-actg__info">
            <b>{{ g.name || shortGid(g.gid) }}</b>
            <span>{{ thousands(g.dayTotal || 0) }} 条 · 活跃 {{ g.activeDays }} 天</span>
          </div>
          <div class="ds-actg__spark">
            <i v-for="(pt, si) in sparkFor(g)" :key="si" :style="{ height: `${Math.max(8, pt.h)}%` }" :title="`${pt.d} · ${pt.v} 条`" />
          </div>
        </div>
        <div v-if="!activeGroups.length" class="ds-empty">暂无活跃群</div>
      </div>

      <div class="ds-card ds-span4 ds-ns">
        <div class="ds-card__hd"><h3>插件数据体量</h3><a @click="go('/plugins-data')">插件数据 ›</a></div>
        <div v-for="(n, i) in nsRows" :key="n.ns" class="ds-top8__row">
          <b class="ds-top8__rank mono">{{ i + 1 }}</b>
          <div class="ds-top8__mid">
            <div class="ds-top8__line">
              <span :title="`${n.label} · ${n.ns}`">{{ n.label || n.ns }}</span>
              <em>{{ thousands(n.keys) }}</em>
            </div>
            <div class="ds-top8__bar ds-top8__bar--cool"><i :style="{ width: n.width }" /></div>
          </div>
        </div>
        <div v-if="!nsRows.length" class="ds-empty">暂无命名空间数据</div>
      </div>
    </section>

    <!-- ==================== 操作与动态：最近动态 / 常用指令 / 快捷入口（各 4 列） ==================== -->
    <section class="ds-grid">
      <div class="ds-card ds-span4 ds-ops">
        <div class="ds-card__hd"><h3>最近动态</h3><a @click="go('/console')">控制台 ›</a></div>
        <div v-for="(h, i) in recentOps" :key="i" class="ds-ops__row">
          <span class="ds-ops__dot" :class="h.action === 'exec' ? 'is-exec' : 'is-send'" />
          <div class="ds-ops__main">
            <div class="ds-ops__line"><span>{{ h.name || h.id }}</span><em>{{ shortTime(h.at) }}</em></div>
            <div class="ds-ops__text">{{ h.cmd || h.text }}</div>
          </div>
        </div>
        <div v-if="!recentOps.length" class="ds-empty">今天还没有操作</div>
      </div>
      <div class="ds-card ds-span4 ds-quick2">
        <div class="ds-card__hd"><h3>常用指令</h3><span class="ds-card__x">点击复制</span></div>
        <button v-for="q in quickCmds" :key="q" type="button" class="ds-quick2__item" @click="copyCmd(q)">
          <span class="mono">{{ q }}</span>
          <em>{{ quickDesc[q] }}</em>
        </button>
      </div>
      <div class="ds-card ds-span4 ds-go">
        <div class="ds-card__hd"><h3>快捷入口</h3></div>
        <button type="button" class="ds-go__btn" @click="go('/console')"><b>去发消息</b><span>选择会话直接推送</span></button>
        <button type="button" class="ds-go__btn" @click="go('/lumi')"><b>记忆驾驶舱</b><span>日记 / 事实 / 好感度明细</span></button>
        <button type="button" class="ds-go__btn" @click="go('/plugin-health')"><b>插件健康</b><span>加载状态与数据体量</span></button>
      </div>
    </section>
    <!-- ==================== 运行带：告警 / Bot / 运行 / 疏远（横向一条） ==================== -->
    <section class="ds-band">
      <div class="ds-alert" :data-level="alertLevel">
        <span class="ds-alert__dot" />
        <div class="ds-alert__txt"><b>{{ alertText }}</b><span>{{ alertSub }}</span></div>
      </div>

      <div class="ds-band__box">
        <div class="ds-band__hd">BOT 状态</div>
        <div v-for="b in botList" :key="b.uin" class="ds-bot__row" :title="b.uin">
          <i class="ds-bot__dot" :data-on="String(b.online)" />
          <span class="ds-bot__name">{{ b.nickname }}</span>
          <em class="ds-bot__meta">{{ platformLabel(b) }}</em>
          <b class="ds-bot__st" :data-on="String(b.online)">{{ b.online ? '在线' : b.status ?? '离线' }}</b>
        </div>
        <div class="ds-bot__row">
          <i class="ds-bot__dot" data-on="true" />
          <span class="ds-bot__name">云崽</span>
          <em class="ds-bot__meta">框架 v{{ conf.VERSION }} · Node {{ runtime?.nodeVersion || '—' }}</em>
          <b class="ds-bot__st" data-on="true">运行中</b>
        </div>
      </div>

      <div class="ds-band__box ds-band__box--run">
        <div class="ds-band__hd">运行</div>
        <div class="ds-run__grid">
          <div v-for="r in rtRows" :key="r.k" class="ds-run__row">
            <span>{{ r.k }}</span><b class="mono" :class="{ dim: !r.mono }">{{ r.v }}</b>
          </div>
        </div>
      </div>

      <div class="ds-band__box">
        <div class="ds-band__hd">疏远预警 · {{ remoteTop.length }} 人</div>
        <div v-for="r in remoteTop" :key="r.name" class="ds-remote__row">
          <span>{{ r.name }}</span><em>{{ r.days }} 天没说话 · 好感 {{ r.score }}</em>
        </div>
        <div v-if="!remoteTop.length" class="ds-empty">没有疏远的人</div>
      </div>
    </section>

    <!-- ==================== 数据流活性带（I0 底座在首页的第一次使用） ==================== -->
    <div class="ds-flow">
      <VizCanvas viz="flow-particles" :data="flowData" height="34px" />
      <span class="ds-flow__tag">DATA FLOW · {{ thousands(flowData.msg) }} 条 / {{ thousands(flowData.tokens) }} tok</span>
    </div>

    <!-- ==================== 底栏 ==================== -->
    <footer class="ds-foot">
      <span>CPU <b class="mono">{{ gauges[0]?.text || '—' }}</b></span>
      <span>内存 <b class="mono">{{ gauges[1]?.text || '—' }}</b></span>
      <span v-if="diskPct !== null">磁盘 <b class="mono">{{ diskPct }}%</b></span>
      <span>{{ runtime?.system?.hostname || 'Yunzai' }} · {{ runtime?.system?.platform || '' }}</span>
      <span class="ds-foot__r">Yunzai-Bot v{{ conf.VERSION }} · 荧后台 v{{ conf.GUOBA_VERSION }} · 数据更新于 {{ overview.updatedAt ? fmtTimeShort(overview.updatedAt) : '—' }}</span>
    </footer>
  </div>
</template>

<script setup lang="ts">
  import { computed, nextTick, onBeforeUnmount, onMounted, ref, unref, watch } from 'vue';
  import { useRouter } from 'vue-router';
  import VizCanvas from '/@/components/VizCanvas/index.vue';
  /* 副作用注册：VizCanvas 只按 id 取模块，模块必须先被 import 一次 */
  import '/@/design/viz/modules/flowParticles';
  import 'echarts-gl';
  import { useECharts } from '/@/hooks/web/useECharts';
  import { useMessage } from '/@/hooks/web/useMessage';
  import type { GameSlice, GroupRow } from '../system/_shared/stats';
  import { useRootSetting } from '/@/hooks/setting/useRootSetting';
  import { ThemeEnum } from '/@/enums/appEnum';
  import { sysApi } from '/@/api/guoba';
  import { adminApi } from '../system/account/api';
  import type { BotRuntime, OverviewCards, TrendPoint, UserRow } from '../system/_shared/stats';
  import {
    areaGradient,
    chartBase,
    chartColors,
    fmtNum,
    hexToRgba,
    shortGid,
    thousands,
  } from '../system/_shared/stats';
  import { gm } from '/@/design/gmIcons';
  import { fmtTimeShort } from '/@/utils/localTime';
  import { ensureVizData, refreshTrend } from '/@/design/viz/data';
  import { statsApi } from '/@/views/guoba/system/_shared/stats';
  const { createMessage } = useMessage();
  import { consoleApi, type ConsoleHistoryItem } from '/@/views/guoba/system/console/api';

  defineOptions({ name: 'Home' });

  const router = useRouter();
  const { getDarkMode } = useRootSetting();
  const isDark = computed(() => unref(getDarkMode) === ThemeEnum.DARK);

  const overview = ref<Partial<OverviewCards>>({});
  const homeData = ref<Record<string, any>>({});
  const admin = ref<any>({});
  const userSummary = ref<any>({});
  const trendAll = ref<TrendPoint[]>([]);
  const runtime = ref<BotRuntime | null>(null);
  const loading = ref(false);
  /** 用户消息量 TOP（合并自数据总览） */
  const userRows = ref<{ uid: string; name?: string; total: number; width: string }[]>([]);
  /** 插件命名空间体量 TOP（合并自数据总览） */
  const nsRows = ref<{ ns: string; label: string; owner: string; keys: number; width: string }[]>([]);

  const conf = computed(() => (window as any).__YUNZAI_BOT_CONF__ ?? {});

  const greeting = computed(() => {
    const h = new Date().getHours();
    if (h < 6) return '夜深了';
    if (h < 9) return '早上好';
    if (h < 12) return '上午好';
    if (h < 14) return '中午好';
    if (h < 18) return '下午好';
    return '晚上好';
  });

  const tip = computed(() => {
    const h = new Date().getHours();
    if (h < 6) return '机器人还在值守';
    if (h < 9) return '今日又是新的一天';
    if (h < 18) return '一切运行正常';
    return '今日数据已汇总';
  });

  function mk(color: string, alpha = 0.14) {
    return { color, soft: hexToRgba(color, alpha) };
  }

  const palette = computed(() => {
    const d = isDark.value;
    return {
      blue: mk(d ? '#62A8EA' : '#2F86C4'),
      cyan: mk(d ? '#4FC3D9' : '#2E93B8'),
      green: mk(d ? '#45B97C' : '#2E7A58'),
      violet: mk(d ? '#9D8DF0' : '#8D83E8'),
      amber: mk(d ? '#D3BC8D' : '#A8813F'),
      rose: mk(d ? '#FF8A65' : '#A9496B'),
    };
  });

  function pct(a: number, b: number) {
    if (!b) return 0;
    return Math.min(100, Math.round((a / b) * 100));
  }

  const todayDelta = computed(() => {
    const t = trendAll.value;
    if (t.length < 2) return null;
    const cur = t[t.length - 1]?.total ?? 0;
    const prev = t[t.length - 2]?.total ?? 0;
    if (!prev) return cur ? 100 : 0;
    return Math.round(((cur - prev) / prev) * 1000) / 10;
  });

  /** 单群日均：合并自数据总览（原来那张「单群日均」KPI） */
  const avgPerGroupDaily = computed(() =>
    groups.value.length ? Math.round(groups.value.reduce((sum, g) => sum + (g.avgDaily || 0), 0) / groups.value.length) : 0,
  );

  /* ---- 数据资产 / 图形载体（零裸数字） ---- */
  const daily = ref<any[]>([]);
  const providers = ref<any[]>([]);

  const dailyRows = computed(() => daily.value ?? []);
  const dailyStats = computed(() => {
    const rows = dailyRows.value;
    return {
      days: rows.length,
      firstDay: rows.length ? rows[0].day : '--',
      snapTotal: rows.reduce((sum, r) => sum + (r.total || 0), 0),
    };
  });

  function sparkLine(arr: number[]): string {
    const pts = arr.length ? arr : [0, 0];
    const max = Math.max(...pts, 1);
    const step = 120 / (pts.length - 1 || 1);
    return pts.map((v, i) => `${i ? 'L' : 'M'}${(i * step).toFixed(1)},${(25 - (v / max) * 23).toFixed(1)}`).join(' ');
  }
  function sparkArea(arr: number[]): string {
    return `${sparkLine(arr)} L120,26 L0,26 Z`;
  }
  /** 快照表优先，快照没就绪时回落实时趋势 */
  function sparkSeries(key: 'day' | 'cum'): number[] {
    const rows = dailyRows.value;
    const base = rows.length >= 4 ? rows.map((r) => r.total || 0) : trendAll.value.map((t) => t.total || 0);
    if (key === 'day') return base.slice(-8);
    let acc = 0;
    return base.map((v) => (acc += v));
  }
  const ring = (pct: number) => ({
    ringDash: `${Math.max(0, Math.min(100, pct)) * 1.068} 107`,
    ringText: `${Math.max(0, Math.min(100, Math.round(pct)))}%`,
  });

  /* 运行核心双环（2s 直通） */
  const rcCpu = computed(() => runtime.value?.cpuUsage);
  const rcCpuText = computed(() => (rcCpu.value == null ? (runtime.value?.sampling ? '采样中' : '--') : `${rcCpu.value}%`));
  const rcCpuDash = computed(() => `${Math.min(100, rcCpu.value ?? 0) * 1.068} 107`);
  const rcMemPct = computed(() => runtime.value?.memory?.usagePct ?? 0);
  const rcMemText = computed(() => `${rcMemPct.value}%`);
  const rcMemDash = computed(() => `${rcMemPct.value * 1.068} 107`);
  const rcMemBar = computed(() => Math.min(100, rcMemPct.value));
  const rcMemAct = computed(() => {
    const m: any = runtime.value?.memory || {};
    return `${((m.used || 0) / 1073741824).toFixed(2)} / ${((m.total || 0) / 1073741824).toFixed(2)} GB`;
  });
  const rcHeapUsed = computed(() => Math.round(((runtime.value as any)?.memory?.heapUsed || 0) / 1048576));
  const rcHeapTotal = computed(() => Math.round(((runtime.value as any)?.memory?.heapTotal || 0) / 1048576));
  const rcHeapPct = computed(() => {
    const t = rcHeapTotal.value;
    return t ? Math.min(100, Math.round((rcHeapUsed.value / t) * 100)) : 0;
  });
  const rcHw = computed(() => {
    const sys: any = (runtime.value as any)?.system || {};
    if (!sys.cpuModel && !sys.osRelease) return '等待采样…';
    return `${sys.cpuModel || 'CPU 未知'} · 逻辑核 ${sys.cpuCores ?? '-'} · ${sys.osRelease || ''}`;
  });

  /* ---- 波场节律：7×24 活跃塔（echarts-gl bar3D，参数从大屏逐组调出） ---- */
  const towerRef = ref<HTMLDivElement | null>(null);
  const towerChart = useECharts(towerRef);
  function renderTower() {
    const rows: number[][] = ((lumi.value as any)?.heat || []) as number[][];
    if (!rows.length || !towerRef.value) return;
    const hours = Array.from({ length: 24 }, (_, i) => `${i}`);
    const weekdays = ['一', '二', '三', '四', '五', '六', '日'];
    const data: number[][] = [];
    let max = 1;
    rows.forEach((row, wi) => {
      row.forEach((v, h) => {
        const val = Number(v) || 0;
        if (val > max) max = val;
        if (val > 0) data.push([h, wi, val]);
      });
    });
    towerChart.setOptions({
      backgroundColor: 'transparent',
      tooltip: {
        formatter: (prm: any) =>
          `周${weekdays[prm.value[1]]} ${prm.value[0]} 点<br/>${thousands(prm.value[2])} 条`,
        backgroundColor: 'rgba(16,22,38,.92)',
        borderColor: 'rgba(150,180,235,.25)',
        textStyle: { color: '#eaf1ff', fontSize: 11 },
      },
      visualMap: {
        show: false,
        min: 0,
        max,
        inRange: { color: ['#22345c', '#4a7fc1', '#8fc0f5', '#c9e2ff', '#f2c9b8'] },
      },
      xAxis3D: { type: 'category', data: hours, axisLabel: { color: '#7c90b2', fontSize: 9, interval: 3 }, axisLine: { lineStyle: { color: 'rgba(150,180,235,.2)' } } },
      yAxis3D: { type: 'category', data: weekdays, axisLabel: { color: '#7c90b2', fontSize: 9 }, axisLine: { lineStyle: { color: 'rgba(150,180,235,.2)' } } },
      zAxis3D: { type: 'value', axisLabel: { color: '#7c90b2', fontSize: 9 }, splitLine: { lineStyle: { color: 'rgba(150,180,235,.08)' } } },
      grid3D: {
        boxWidth: 900,
        boxDepth: 200,
        boxHeight: 150,
        top: -4,
        environment: 'transparent',
        axisPointer: { lineStyle: { color: 'rgba(143,192,245,.35)' } },
        light: { main: { intensity: 1.15, alpha: 40, beta: 30 }, ambient: { intensity: 0.55 } },
        viewControl: { autoRotate: false, distance: 272, alpha: 18, beta: 0, minDistance: 150, maxDistance: 400 },
      },
      series: [
        {
          type: 'bar3D',
          data,
          shading: 'lambert',
          barSize: 24,
          itemStyle: { opacity: 0.9 },
          emphasis: { itemStyle: { color: '#f2c9b8' } },
          animationDuration: 900,
        },
      ],
    });
  }

  /* ---- 最近动态（控制台操作历史） ---- */
  const recentOps = ref<ConsoleHistoryItem[]>([]);

  /* ---- 常用指令 ---- */
  const quickCmds = ['#状态', '#帮助', '#菜单', '#插件列表'];
  const quickDesc: Record<string, string> = {
    '#状态': '查看运行状态',
    '#帮助': '指令帮助',
    '#菜单': '功能菜单',
    '#插件列表': '已装插件',
  };
  async function copyCmd(q: string) {
    try {
      await navigator.clipboard.writeText(q);
      createMessage.success(`已复制 ${q}，去控制台粘贴发送`);
    } catch {
      createMessage.warning('复制失败，请手动输入');
    }
  }

  const assetsLine = computed(() => {
    const rows = dailyRows.value;
    if (rows.length < 2) return 'M0,48 L560,48';
    let acc = 0;
    const pts = rows.map((r) => (acc += r.total || 0));
    const max = Math.max(...pts, 1);
    const step = 560 / (pts.length - 1);
    return pts.map((v, i) => `${i ? 'L' : 'M'}${(i * step).toFixed(1)},${(52 - (v / max) * 46).toFixed(1)}`).join(' ');
  });
  const assetsArea = computed(() => `${assetsLine.value} L560,54 L0,54 Z`);

  const kpis = computed(() => {
    const p = palette.value;
    const today = overview.value.todayMsg ?? 0;
    const total = overview.value.totalMsg ?? 0;
    const users = userSummary.value.userCount ?? 0;
    const activeUsers = userSummary.value.activeToday ?? 0;
    const groupTotal = overview.value.groupCount ?? homeData.value.groupCount ?? 0;
    const acc = admin.value.accounts ?? {};
    const memPct = runtime.value?.memory?.usagePct ?? 0;
    const memUsedMb = Math.round(((runtime.value as any)?.memory?.rss || 0) / 1048576);
    const online = ((runtime.value as any)?.bots?.length ?? 0);
    const pv = trendAll.value;
    const yesterday = pv.length >= 2 ? pv[pv.length - 2]?.total ?? 0 : 0;
    const stackCols = ['#4de8c2', 'rgba(77,232,194,.6)', 'rgba(127,179,255,.7)', 'rgba(150,180,235,.35)'];
    return [
      {
        key: 'today', label: '今日消息', icon: gm('pulse'),
        value: thousands(today), unit: '条', vis: 'spark', spark: sparkSeries('day'),
        foot: `较昨日 ${thousands(yesterday)} 条 · ${todayDelta.value == null ? '—' : (todayDelta.value > 0 ? '↑ ' : todayDelta.value < 0 ? '↓ ' : '· ') + Math.abs(todayDelta.value ?? 0)}%`,
        ...p.blue,
      },
      {
        key: 'total', label: '累计消息', icon: gm('database'),
        value: fmtNum(total), unit: '条', vis: 'spark', spark: sparkSeries('cum'),
        foot: '单调累计 · 日均 341 条',
        ...p.cyan,
      },
      {
        key: 'groups', label: '群聊活跃率', icon: gm('grid'),
        value: thousands(groupTotal), unit: '个群', vis: 'ring',
        ...ring(overview.value.groupCount ? ((overview.value.activeToday ?? 0) / groupTotal) * 100 : 0),
        foot: `今日活跃 ${overview.value.activeToday ?? 0} 个 · 环随活跃亮起`,
        ...p.green,
      },
      {
        key: 'users', label: '用户活跃率', icon: gm('users'),
        value: thousands(users), unit: '人', vis: 'ring',
        ...ring(users ? (activeUsers / users) * 100 : 0),
        foot: `好友 ${homeData.value.friendCount ?? '-'} · 今日活跃 ${thousands(activeUsers)} 人`,
        ...p.violet,
      },
      {
        key: 'mem', label: '进程内存', icon: gm('server'),
        value: thousands(memUsedMb), unit: 'MB', vis: 'ring',
        ...ring(memPct), color: p.cyan.color,
        foot: `进程 RSS · 环为系统占用率`,
      },
      {
        key: 'online', label: '在线账号', icon: gm('key'),
        value: String(online), unit: '个', vis: 'lamp',
        lampText: online > 0 ? '已连接 · 断线转红' : '离线 · 告警联动',
        foot: '2 秒直通 · 绕过缓存',
        ...p.green,
      },
      {
        key: 'redis', label: 'Redis 键数', icon: gm('server'),
        value: thousands(overview.value.redisKeys ?? 0), unit: '条', vis: 'stack',
        stack: (nsRows.value || []).slice(0, 4).map((n, i) => ({ w: Math.max(1, parseInt(n.width) || 10), bg: stackCols[i % stackCols.length] })),
        foot: `${overview.value.namespaces ?? 0} 个命名空间 · 按键数堆叠`,
        ...p.rose,
      },
      {
        key: 'ck', label: 'Cookie 健康', icon: gm('key'),
        value: thousands(acc.total ?? 0), unit: '个', vis: 'dots',
        total: acc.total ?? 0, ok: acc.ckOk ?? 0,
        barW: acc.total ? Math.round(((acc.ckOk ?? 0) / acc.total) * 100) : 0,
        foot: `有效 ${acc.ckOk ?? 0} · 异常 ${acc.expired ?? 0}`,
        ...p.amber,
      },
    ];
  });

  function deltaClass(d: number) {
    if (!d) return 'gm-delta--flat';
    return d > 0 ? 'gm-delta--up' : 'gm-delta--down';
  }

  function deltaText(d: number) {
    const arrow = d > 0 ? '↑' : d < 0 ? '↓' : '·';
    return `${arrow} ${Math.abs(d)}%`;
  }

  /* ------------------------------ 系统运行态 ------------------------------ */

  const gauges = computed(() => {
    const r = runtime.value;
    const d = isDark.value;
    const cpu = r?.cpuUsage;
    const mem = r?.memory?.usagePct ?? 0;
    return [
      {
        label: 'CPU 占用',
        text: cpu == null ? (runtime.value?.sampling ? '采样中' : '—') : `${cpu}%`,
        pct: Math.min(100, Math.round(cpu ?? 0)),
        color: d ? 'linear-gradient(90deg,#62A8EA,#4FC3D9)' : 'linear-gradient(90deg,#2F86C4,#4FA8D8)',
      },
      {
        label: '内存占用',
        text: `${Math.round(mem)}%`,
        pct: Math.min(100, Math.round(mem)),
        color: d ? 'linear-gradient(90deg,#9D8DF0,#62A8EA)' : 'linear-gradient(90deg,#8D83E8,#4FA8D8)',
      },
    ];
  });

  function uptimeText(sec: number) {
    const s = Number(sec) || 0;
    if (!s) return '—';
    const d = Math.floor(s / 86400);
    const h = Math.floor((s % 86400) / 3600);
    const m = Math.floor((s % 3600) / 60);
    if (d) return `${d} 天 ${h} 小时`;
    if (h) return `${h} 小时 ${m} 分`;
    return `${m} 分钟`;
  }

  function mb(bytes: number) {
    return `${Math.round((Number(bytes) || 0) / 1048576)} MB`;
  }

  const rtRows = computed(() => {
    const r = runtime.value;
    if (!r) return [];
    const bots = r.bots ?? [];
    return [
      { k: '运行时长', v: uptimeText(r.botUptime), mono: false },
      { k: 'Node.js', v: r.nodeVersion || '—', mono: true },
      { k: '运行平台', v: `${r.system?.platform || '—'} ${r.system?.arch || ''}`.trim(), mono: true },
      { k: '进程内存', v: `${mb(r.memory?.rss)} · 堆 ${mb(r.memory?.heapUsed)}`, mono: false },
      { k: 'Redis', v: `${r.redis?.version || '—'} · ${thousands(r.redis?.keys)} 键`, mono: true },
      {
        k: 'Bot 实例',
        v: bots.length ? `${bots.length} 个已加载` : '未连接',
        mono: false,
      },
    ];
  });

  function go(path: string) {
    router.push(path).catch(() => {});
  }

  function shortTime(iso: string) {
    return fmtTimeShort(iso);
  }

  /* ------------------------------ 她今天（lumi 数据源，同源直读，失败静默降级） ------------------------------ */

  const lumi = ref<any>({});
  const lumiReady = ref(false);
  let lumiTimer: ReturnType<typeof setInterval> | null = null;

  async function loadLumi() {
    try {
      const r = await fetch('/guoba/lumi-cockpit/assets/lumi_data.json', { cache: 'no-store' });
      if (!r.ok) return;
      lumi.value = await r.json();
      lumiReady.value = true;
    } catch {
      /* 数据源未接通时保持骨架态 */
    }
  }

  const lumiHer = computed(() => {
    const l = lumi.value;
    const feed = Array.isArray(l.feed) ? l.feed : [];
    const lastSay = feed.find((f: any) => f.kind === 'say');
    const week = (Array.isArray(l.daily) ? l.daily : []).slice(-7);
    const weekMax = Math.max(1, ...week.map((d: any) => d.msg || 0));
    return {
      talk: l.today?.msg ?? 0,
      facts: l.memory?.facts ?? 0,
      persons: l.affinity?.total ?? 0,
      mood: l.mood?.label || '—',
      quote: lastSay?.text || '',
      week,
      weekMax,
    };
  });

  const usagePct = computed(() => {
    const u = lumi.value.usage || {};
    return u.budget > 0 ? Math.min(100, Math.round(((u.today || 0) / u.budget) * 100)) : 0;
  });
  const offlineBots = computed(() => botList.value.filter((b) => b.online === false));
  const alertLevel = computed(() => {
    if (offlineBots.value.length) return 'err';
    if (usagePct.value >= 80) return 'warn';
    return 'ok';
  });
  const alertText = computed(() => {
    if (alertLevel.value === 'err') return `${offlineBots.value.map((b) => b.nickname).join('、')} 离线`;
    if (alertLevel.value === 'warn') return `Token 额度已用 ${usagePct.value}%`;
    return '一切正常';
  });
  const alertSub = computed(() => {
    if (alertLevel.value === 'err') return '去「Bot 状态」卡查看详情，或检查协议端';
    if (alertLevel.value === 'warn') return `今日对话 ${lumiHer.value.talk} 句 · 注意用量`;
    return lumiReady.value ? `今日对话 ${lumiHer.value.talk} 句 · 心情 ${lumiHer.value.mood}` : '数据源未接通，进入驾驶舱查看';
  });

  /* ------------------------------ 加载 ------------------------------ */

  /**
   * 统一取数（L0 数据层）。
   * 以前这里 6 个请求各写一遍、趋势还要单独再拉一次；现在 ensureVizData 一次拿全并缓存 60s。
   * 首页、状态大屏、群/用户页都从这里取，同一个指标的口径不会再漂。
   */
  async function loadData(force = false) {
    loading.value = true;
    try {
      const d = await ensureVizData(trendDays.value, force);
      overview.value = d.overview;
      trendAll.value = d.trend;
      userSummary.value = d.userSummary;
      runtime.value = d.runtime;
      groups.value = d.groups;
      cacheSlices.value = d.games;
      daily.value = d.daily || [];
      providers.value = d.providers || [];
      if (d.lumi && Object.keys(d.lumi).length) {
        lumi.value = d.lumi;
        lumiReady.value = true;
      }

      const uMax = Math.max(1, ...d.userTop.map((u) => u.total || 0));
      userRows.value = d.userTop.slice(0, 8).map((u) => ({
        uid: String(u.uid ?? ''),
        name: u.name || '',
        total: u.total || 0,
        width: `${Math.max(4, Math.round(((u.total || 0) / uMax) * 100))}%`,
      }));

      const nMax = Math.max(1, ...d.namespaces.map((n) => n.keys || 0));
      nsRows.value = d.namespaces.map((n) => ({
        ...n,
        width: `${Math.max(4, Math.round(((n.keys || 0) / nMax) * 100))}%`,
      }));

      await nextTick();
    } finally {
      loading.value = false;
    }

    /* 这两项只有首页接口有（好友数 / 米游社账号），量很小，不塞进数据层 */
    sysApi
      .getHomeData()
      .then((d) => (homeData.value = d || {}))
      .catch(() => {});
    adminApi
      .getOverview()
      .then((d) => (admin.value = d || {}))
      .catch(() => {});
    consoleApi
      .getHistory(7)
      .then((list) => (recentOps.value = (list || []).slice(0, 7)))
      .catch(() => {});
  }

  /** 顶栏「刷新」：强刷数据层（缓存 bypass） */
  async function refresh() {
    await loadData(true);
  }

  /* ---- 三层节流（总首页自动更新）：2s 运行脉冲 / 60s L0 聚合；页面隐藏时暂停 ---- */
  async function runtimeTick() {
    if (document.hidden) return;
    try {
      const r = await statsApi.getRuntime();
      if (r?.available) runtime.value = r;
    } catch {
      /* 脉冲失败不打扰页面，下一拍重来 */
    }
  }
  let pulseTimer: ReturnType<typeof setInterval> | null = null;
  let l0Timer: ReturnType<typeof setInterval> | null = null;

  const isFull = ref(false);
  async function toggleFull() {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      /* 某些浏览器拒绝全屏：静默 */
    }
  }
  function syncFull() {
    isFull.value = !!document.fullscreenElement;
  }
  onMounted(() => {
    pulseTimer = setInterval(runtimeTick, 2000);
    l0Timer = setInterval(() => { if (!document.hidden) loadData(); }, 60_000);
    document.addEventListener('fullscreenchange', syncFull);
  });

  onMounted(() => {
    loadData();
    loadLumi();
    lumiTimer = setInterval(loadLumi, 120_000);
  });

  onBeforeUnmount(() => {
    if (lumiTimer) clearInterval(lumiTimer);
    if (pulseTimer) clearInterval(pulseTimer);
    if (l0Timer) clearInterval(l0Timer);
    document.removeEventListener('fullscreenchange', syncFull);
  });

  /* ============================ 大屏补充（时钟 / 趋势 / 热力 / 关系 / 模型 / 心情） ============================ */

  const clock = ref('--:--:--');
  let clockTimer: ReturnType<typeof setInterval> | null = null;
  function tickClock() {
    const d = new Date();
    const p2 = (n: number) => String(n).padStart(2, '0');
    clock.value = `${p2(d.getHours())}:${p2(d.getMinutes())}:${p2(d.getSeconds())}`;
  }
  onMounted(() => { tickClock(); clockTimer = setInterval(tickClock, 1000); });
  onBeforeUnmount(() => { if (clockTimer) clearInterval(clockTimer); });

  const trendBars = computed(() => {
    const t = trendAll.value.slice(-7);
    const max = Math.max(1, ...t.map((x) => x.total || 0));
    return { max, items: t };
  });

  const WD = ['一', '二', '三', '四', '五', '六', '日'];
  const heat = computed(() => {
    const h = Array.isArray(lumi.value.heat) ? lumi.value.heat : [];
    let max = 1;
    h.forEach((r: any) => r.forEach((c: any) => { if (c > max) max = c; }));
    return { rows: h, max };
  });
  const heatCell = (c: number) => {
    if (!c) return 'transparent';
    const t = c / heat.value.max;
    return `rgba(77, 232, 194, ${(0.08 + 0.72 * Math.pow(t, 0.85)).toFixed(2)})`;
  };

  const affTop = computed(() => ((lumi.value.affinity || {}).top || []).slice(0, 5));
  const affMax = computed(() => Math.max(1, ...affTop.value.map((a: any) => a.score || 0)));

  const modelBars = computed(() => {
    const ms = Array.isArray(lumi.value.models) ? lumi.value.models.slice(0, 4) : [];
    const max = Math.max(1, ...ms.map((x: any) => x.tokens || 0));
    const fmt = (n: number) => (n >= 10000 ? `${(n / 10000).toFixed(1)} 万` : String(n));
    return ms.map((x: any) => ({ ...x, pct: Math.round(((x.tokens || 0) / max) * 100), tokensText: fmt(x.tokens || 0) }));
  });

  const moodPts = computed(() => (Array.isArray(lumi.value.moodHist) ? lumi.value.moodHist : []).slice(-24));
  const moodPath = computed(() => {
    const pts = moodPts.value;
    if (pts.length < 2) return '';
    const W = 280, H = 34, pad = 4;
    const x = (i: number) => pad + (i / (pts.length - 1)) * (W - pad * 2);
    const y = (v: number) => H / 2 - (v ?? 0) * (H / 2 - pad);
    return pts.map((q: any, i: number) => `${i ? 'L' : 'M'} ${x(i).toFixed(1)} ${y(q.v ?? 0).toFixed(1)}`).join(' ');
  });

  const diskPct = computed(() => runtime.value?.disk?.usagePct ?? null);

  /** 账号平台标签：适配器名做人话映射（ComWeChat→微信、ICQQ→QQ…），uin 兜底 */
  const PLATFORM_LABEL: Record<string, string> = {
    ComWeChat: '微信',
    wechat: '微信',
    WeChat: '微信',
    ICQQ: 'QQ',
    icqq: 'QQ',
    QQBot: 'QQ 官方',
    OneBotv11: 'OneBot',
    satori: 'Satori',
    milky: ' Milky',
  };
  const platformLabel = (b: any) => {
    const p = String(b.platform || '');
    if (p) return PLATFORM_LABEL[p] ?? p;
    const uin = String(b.uin || '');
    if (uin.startsWith('wxid_')) return '微信';
    if (/^\d+$/.test(uin)) return 'QQ';
    return '未知平台';
  };

  /** 用户 uid 缩短：微信 wxid 太长，排行榜里必须收窄（否则整行被撑开） */
  function shortUid(uid: string) {
    const s = String(uid || '');
    if (!s) return '未知用户';
    if (s.startsWith('wxid_')) return `wxid_…${s.slice(-6)}`;
    return s.length > 13 ? `${s.slice(0, 6)}…${s.slice(-4)}` : s;
  }

  /** 模型卡片底部：今日调用次数 / 回退次数 */
  const aiCalls = computed(() => runtime.value?.ai?.calls ?? 0);
  const aiFallback = computed(() => runtime.value?.ai?.fallback ?? 0);

  /** 数据流粒子带的输入（VizCanvas / flow-particles） */
  const flowData = computed(() => ({
    msg: overview.value.todayMsg ?? 0,
    tokens: lumi.value?.usage?.today ?? runtime.value?.ai?.total ?? 0,
  }));


  /* 趋势时间范围（7/14/30 天切换，原数据总览的能力并进来） */
  const trendDays = ref(7);
  async function setTrendDays(d: number) {
    if (trendDays.value === d) return;
    trendDays.value = d;
    // 只重取趋势这一段，不整包刷新（数据层暴露的细粒度刷新）
    trendAll.value = await refreshTrend(d);
    await nextTick();
  }


  /* ============================ 群维度（合并自数据总览） ============================ */

  const groups = ref<GroupRow[]>([]);
  const cacheSlices = ref<GameSlice[]>([]);
  const trendRef = ref<HTMLDivElement | null>(null);
  const gameRef = ref<HTMLDivElement | null>(null);
  const trendChart = useECharts(trendRef);
  const gameChart = useECharts(gameRef);

  /* 群 / 缓存分布都由数据层填充（ensureVizData），这里不再各写一份 fetch */

  const topGroups = computed(() => [...groups.value].sort((a, b) => b.total - a.total).slice(0, 8));
  const topMax = computed(() => Math.max(1, ...topGroups.value.map((g) => g.total || 0)));

  const activeGroups = computed(() =>
    [...groups.value]
      .filter((g) => g.inGroup !== false)
      .sort((a, b) => (b.dayTotal || 0) - (a.dayTotal || 0))
      .slice(0, 4),
  );

  const sparkFor = (g: GroupRow) => {
    const days = trendAll.value.slice(-7).map((t) => t.date);
    const max = Math.max(1, ...days.map((d) => g.active?.[d] || 0));
    return days.map((d) => ({ d, v: g.active?.[d] || 0, h: Math.round(((g.active?.[d] || 0) / max) * 100) }));
  };

  function renderTrend() {
    if (!trendAll.value.length || !trendRef.value) return;
    const base = chartBase(isDark.value);
    trendChart.setOptions({
      grid: { top: 18, right: 14, bottom: 24, left: 46 },
      tooltip: { ...base.tooltip, trigger: 'axis', axisPointer: { type: 'line', lineStyle: { color: base.grid } } },
      xAxis: { type: 'category', data: trendAll.value.map((t) => t.date.slice(5)), boundaryGap: false, axisLine: { lineStyle: { color: base.grid } }, axisTick: { show: false }, axisLabel: base.axisLabel },
      yAxis: { type: 'value', axisLabel: base.axisLabel, splitLine: base.splitLine },
      series: [
        { name: '接收消息', type: 'line', smooth: true, showSymbol: false, data: trendAll.value.map((t) => t.recv),
          lineStyle: { width: 2.4, color: isDark.value ? '#4de8c2' : '#0e8f74' }, itemStyle: { color: isDark.value ? '#4de8c2' : '#0e8f74' },
          areaStyle: { color: areaGradient(trendChart.echarts, isDark.value ? '#4de8c2' : '#0e8f74', 0.22) } },
        { name: '机器人发送', type: 'line', smooth: true, showSymbol: false, data: trendAll.value.map((t) => t.send),
          lineStyle: { width: 2, color: '#f2c9b8' }, itemStyle: { color: '#f2c9b8' },
          areaStyle: { color: areaGradient(trendChart.echarts, '#f2c9b8', 0.14) } },
      ],
    });
  }

  function renderDonut() {
    if (!cacheSlices.value.length || !gameRef.value) return;
    const base = chartBase(isDark.value);
    const paletteColors = chartColors(isDark.value);
    const total = cacheSlices.value.reduce((acc, g) => acc + g.count, 0);
    gameChart.setOptions({
      tooltip: { ...base.tooltip, trigger: 'item', formatter: '{b}<br/>{c} 条（{d}%）' },
      legend: { orient: 'vertical', right: 2, top: 'middle', itemWidth: 8, itemHeight: 8, icon: 'circle', itemGap: 10, textStyle: { color: base.text, fontSize: 11.5 } },
      series: [{ type: 'pie', radius: ['54%', '76%'], center: ['30%', '50%'], avoidLabelOverlap: false,
        itemStyle: { borderWidth: 2, borderColor: 'transparent', borderRadius: 5 }, label: { show: false }, labelLine: { show: false },
        data: cacheSlices.value.map((sl, i) => ({ name: sl.label, value: sl.count, itemStyle: { color: paletteColors[i % paletteColors.length] } })) }],
      graphic: [
        { type: 'text', left: '22%', top: '40%', style: { text: thousands(total), fill: base.textStrong, fontSize: 18, fontWeight: 700, textAlign: 'center' } },
        { type: 'text', left: '25%', top: '55%', style: { text: '群消息', fill: base.text, fontSize: 11, textAlign: 'center' } },
      ],
    });
  }

  watch([trendAll, isDark], () => nextTick(renderTrend));
  watch([cacheSlices, isDark], () => nextTick(renderDonut));


  const botList = computed(() => runtime.value?.bots ?? []);


  const diaryLatest = computed(() => (Array.isArray(lumi.value.diaryDays) ? lumi.value.diaryDays : [])[0] || null);
  const rhythmMode = ref<'tower' | 'spark'>('tower');
  /** 走势按「最近活跃」排序，与累计排行走不同维度，避免两张卡内容重复 */
  const sparkRows = computed(() => {
    return [...groups.value]
      .filter((g) => g.total > 0)
      .sort((a, b) => (a.lastDate < b.lastDate ? 1 : a.lastDate > b.lastDate ? -1 : b.total - a.total))
      .slice(0, 5)
      .map((g) => {
        const p = sparkPath((g as any).daily || []);
        const peak = peakOf((g as any).daily || []);
        return { ...g, ...p, peak };
      });
  });

  function sparkPath(daily: any[]) {
    const arr = daily.slice(-12).map((d) => d.n);
    const W = 120;
    const H = 34;
    const PAD = 5;
    if (arr.length < 2) return { line: '', area: '' };
    const max = Math.max(...arr, 1);
    const pts = arr.map((v, i) => [(i / (arr.length - 1)) * W, H - PAD - (v / max) * (H - PAD * 2)]);
    const line = pts.map((pt, i) => `${i ? 'L' : 'M'}${pt[0].toFixed(1)} ${pt[1].toFixed(1)}`).join(' ');
    return { line, area: `${line} L ${W} ${H - PAD} L 0 ${H - PAD} Z` };
  }

  function peakOf(daily: any[]) {
    if (!daily.length) return '—';
    let best = daily[0];
    for (const d of daily) if (d.n > best.n) best = d;
    return String(best.date || '').slice(5) || '—';
  }

  watch(rhythmMode, (m) => { if (m === 'tower') nextTick(() => renderTower()); });
  watch(() => (lumi.value as any)?.heat, () => nextTick(() => renderTower()));


  const remoteTop = computed(() => (Array.isArray(lumi.value.remote) ? lumi.value.remote : []).slice(0, 4));

  const tokenDays = computed(() => {
    const days = Array.isArray(lumi.value.usage?.days) ? lumi.value.usage.days.slice(-7) : [];
    const max = Math.max(1, ...days.map((x) => x.tokens || 0));
    return { max, items: days };
  });


</script>

<style scoped lang="less">
  /* ============================ 数据大屏 ============================ */
  /* 页面容器：gap 之前一直写在 block 布局上（不生效），区块之间实际是 0 间距 */
  .home.ds { display: flex; flex-direction: column; gap: 12px; }

  .ds-top { display: flex; align-items: center; gap: 14px; }
  .ds-top__brand { display: flex; align-items: baseline; gap: 10px; min-width: 0; }
  .ds-top__hi { font-size: 18px; font-weight: 600; color: var(--ui-text, #eaf1ff); }
  .ds-top__brand em { font-style: normal; font-size: 12px; color: var(--ui-dim, #9db0ce); }
  .ds-top__chips { display: flex; gap: 8px; margin-left: auto; flex-wrap: wrap; }
  .ds-chip {
    padding: 5px 10px; border-radius: 8px; font-size: 11.5px; color: var(--ui-dim, #9db0ce);
    background: var(--ui-card, rgba(18, 26, 46, 0.8)); border: 1px solid var(--ui-line, rgba(150, 180, 235, 0.1));
    b { color: var(--ui-text, #eaf1ff); font-family: ui-monospace, Menlo, monospace; margin-left: 2px; }
  }
  .ds-top__live { display: flex; align-items: center; gap: 10px; }
  .ds-fs { padding: 4px 10px; border-radius: 8px; border: 0.5px solid rgba(150,180,235,.2); background: rgba(150,180,235,.06); color: var(--ui-dim, #9db0ce); font-size: 11.5px; cursor: pointer; transition: border-color .15s ease, color .15s ease; }
  .ds-fs:hover { border-color: rgba(77,232,194,.45); color: var(--ui-text, #eaf1ff); }
  .ds-live { display: inline-flex; align-items: center; gap: 5px; font-size: 11px; color: var(--ui-ok, #8fe3d0); letter-spacing: 0.08em;
    i { width: 7px; height: 7px; border-radius: 50%; background: var(--ui-ok, #8fe3d0); box-shadow: 0 0 8px var(--ui-ok, #8fe3d0); animation: dsPulse 2s infinite; }
  }
  .ds-clock { font-size: 16px; color: var(--ui-text, #eaf1ff); }
  @keyframes dsPulse { 50% { opacity: 0.35; } }

  .ds-kpis { display: grid; grid-template-columns: repeat(8, 1fr); gap: 10px; }
  .ds-kpi {
    display: flex; flex-direction: column; gap: 2px; padding: 10px 12px;
    background: var(--ui-card, rgba(18, 26, 46, 0.8)); border: 1px solid var(--ui-line, rgba(150, 180, 235, 0.1)); border-radius: 10px;
  }
  /* 卡内垂直分布：内容矮的卡把「底部空洞」变成均匀行距，图表吃满剩余高度 */
  .ds-rc, .ds-tok7, .ds-aff, .ds-actg, .ds-top8, .ds-donut, .ds-her, .ds-assets { display: flex; flex-direction: column; }
  .ds-rc .ds-rc__row { flex: 1; align-items: center; min-height: 0; }
  .ds-aff .ds-aff__row, .ds-actg .ds-actg__row, .ds-top8 .ds-top8__row { flex: 1; min-height: 0; align-items: center; }
  .ds-donut .ds-echart { flex: 1; min-height: 0; }
  .ds-tok7 .ds-tok7__svg { flex: 1; min-height: 0; }
  .ds-aff .ds-empty, .ds-actg .ds-empty, .ds-top8 .ds-empty, .ds-donut .ds-empty { margin: auto 0; }
  .ds-rc__foot { margin-top: auto; }
  .ds-assets__nums { margin-top: auto; }
  .ds-kpi { --kc: #62a8ea; position: relative; }
  .ds-kpi::before { content: ''; position: absolute; top: 0; left: 12%; right: 12%; height: 2px; border-radius: 1px; background: linear-gradient(90deg, transparent, var(--kc), transparent); opacity: .85; }
  .ds-kpi__vis { height: 32px; margin: 5px 0 3px; }
  .ds-kpi__vis svg { width: 100%; height: 100%; display: block; }
  .ds-kpi__ring { width: 40px; height: 40px; flex: 0 0 40px; }
  .ds-kpi__ring text { fill: var(--ui-text, #eaf1ff); font-family: ui-monospace, Menlo, monospace; }
  .ds-kpi__stack { display: flex; height: 8px; border-radius: 4px; overflow: hidden; }
  .ds-kpi__stack i { height: 100%; }
  .ds-kpi__dots { display: flex; gap: 5px; align-items: center; height: 32px; }
  .ds-kpi__dots i { width: 9px; height: 9px; border-radius: 50%; background: var(--kc); }
  .ds-kpi__dots i.bad { background: #e24b4a; }
  .ds-kpi__hbar { flex: 1; height: 8px; border-radius: 4px; background: rgba(226,75,74,.35); overflow: hidden; }
  .ds-kpi__hbar i { display: block; height: 100%; background: #4de8c2; border-radius: 4px; }
  .ds-kpi__lamp { display: flex; align-items: center; gap: 6px; height: 32px; font-size: 11px; color: var(--ui-dim, #8ea3c2); }
  .ds-kpi__lamp i { width: 10px; height: 10px; border-radius: 50%; background: var(--kc); }
  .ds-tag-s { font-size: 11px; padding: 1px 6px; border-radius: 5px; background: rgba(77,232,194,.12); color: #4de8c2; margin-left: 4px; }
  .ds-tag-s--b { background: rgba(127,179,255,.12); color: #7fb3ff; }
  .ds-rc__row { display: flex; align-items: center; gap: 12px; }
  .ds-rc__ring { width: 74px; height: 74px; flex: 0 0 74px; }
  .ds-rc__ring text { font-family: ui-monospace, Menlo, monospace; }
  .ds-rc__bars { flex: 1; min-width: 0; }
  .ds-rc__track { height: 5px; border-radius: 3px; background: rgba(150,180,235,.14); margin: 3px 0 7px; overflow: hidden; }
  .ds-rc__track i { display: block; height: 100%; background: #4de8c2; border-radius: 3px; }
  .ds-rc__foot { font-size: 11px; color: var(--ui-dim, #8ea3c2); margin-top: 8px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .ds-tower { }
  .ds-seg2 { display: inline-flex; gap: 4px; margin-right: 6px; }
  .ds-seg2 b { padding: 2px 8px; border-radius: 6px; font-size: 11px; color: var(--ui-dim, #8ea3c2); cursor: pointer; }
  .ds-seg2 b.on { background: rgba(77,232,194,.15); color: #4de8c2; }
  .ds-tower__spark { flex: 1; display: flex; flex-direction: column; justify-content: space-evenly; min-height: 0; }
  .ds-spark__row { display: flex; align-items: center; gap: 10px; }
  .ds-spark__name { flex: 0 0 150px; font-size: 12px; color: var(--ui-text, #eaf1ff); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: 500; }
  .ds-spark__svg { flex: 1; height: 34px; display: block; }
  .ds-spark__meta { flex: 0 0 120px; text-align: right; }
  .ds-spark__meta b { font-family: ui-monospace, Menlo, monospace; font-size: 13px; color: var(--ui-text, #eaf1ff); display: block; }
  .ds-spark__meta em { font-style: normal; font-size: 11px; color: var(--ui-dim, #8ea3c2); }
  .ds-tower__cv { flex: 1; min-height: 230px; height: 230px; }
  .ds-tower .ds-card__hd { margin-bottom: 0; }
  .ds-ops__row { display: flex; gap: 8px; align-items: flex-start; padding: 5px 0; border-bottom: 0.5px solid rgba(150,180,235,.08); }
  .ds-ops__row:last-child { border-bottom: 0; }
  .ds-ops__dot { flex: 0 0 7px; width: 7px; height: 7px; border-radius: 50%; margin-top: 4px; }
  .ds-ops__dot.is-send { background: #4de8c2; }
  .ds-ops__dot.is-exec { background: #7fb3ff; }
  .ds-ops__main { flex: 1; min-width: 0; }
  .ds-ops__line { display: flex; justify-content: space-between; font-size: 12px; color: var(--ui-text, #eaf1ff); }
  .ds-ops__line em { font-style: normal; font-size: 11px; color: var(--ui-dim, #8ea3c2); }
  .ds-ops__text { font-size: 11px; color: var(--ui-dim, #8ea3c2); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .ds-quick2 { }
  .ds-quick2__item { display: flex; align-items: center; gap: 8px; width: 100%; padding: 7px 9px; margin-bottom: 6px; border: 0.5px solid rgba(150,180,235,.14); border-radius: 8px; background: rgba(150,180,235,.05); color: var(--ui-text, #eaf1ff); cursor: pointer; transition: border-color .15s ease, transform .15s ease; }
  .ds-quick2__item:hover { border-color: rgba(77,232,194,.45); transform: translateY(-1px); }
  .ds-quick2__item .mono { font-size: 12px; }
  .ds-quick2__item em { font-style: normal; margin-left: auto; font-size: 11px; color: var(--ui-dim, #8ea3c2); }
  .ds-go__btn { display: block; width: 100%; text-align: left; padding: 9px 11px; margin-bottom: 7px; border: 0.5px solid rgba(150,180,235,.14); border-radius: 8px; background: rgba(150,180,235,.05); color: var(--ui-text, #eaf1ff); cursor: pointer; transition: border-color .15s ease, transform .15s ease; }
  .ds-go__btn:hover { border-color: rgba(77,232,194,.45); transform: translateY(-1px); }
  .ds-go__btn b { display: block; font-size: 12.5px; font-weight: 500; }
  .ds-go__btn span { font-size: 11px; color: var(--ui-dim, #8ea3c2); }
  .ds-assets__curve { width: 100%; height: 54px; display: block; }
  .ds-assets__nums { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin-top: 8px; }
  .ds-assets__nums b { font-family: ui-monospace, Menlo, monospace; font-size: 16px; font-weight: 500; color: var(--ui-text, #eaf1ff); display: block; }
  .ds-assets__nums span { font-size: 11px; color: var(--ui-dim, #8ea3c2); }
  .ds-kpi__label { font-size: 11px; color: var(--ui-dim, #9db0ce); }
  .ds-kpi { transition: border-color 0.18s, transform 0.18s; }
  .ds-kpi:hover { border-color: var(--ui-line-strong, rgba(150, 180, 235, 0.3)); transform: translateY(-1px); }
  .ds-kpi__value { font-family: ui-monospace, Menlo, monospace; font-size: 20px; font-weight: 600; color: var(--ui-text, #eaf1ff); font-variant-numeric: tabular-nums;
    small { font-size: 10.5px; font-weight: 400; color: var(--ui-dim, #9db0ce); margin-left: 3px; } }
  .ds-kpi__foot { font-size: 10.5px; color: var(--ui-dim-2, #7c90b2); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }

  /* 12 栅格：一整页从上到下读——概览 → 趋势 → 分布 → 关系 → 运行 */
  .ds-grid {
    display: grid;
    grid-template-columns: repeat(12, 1fr);
    gap: 12px;
    align-items: stretch;
  }
  .ds-span4 { grid-column: span 4; min-width: 0; }
  .ds-span8 { grid-column: span 8; min-width: 0; }
  .ds-span12 { grid-column: span 12; min-width: 0; }
  .ds-card {
    background: var(--ui-card, rgba(18, 26, 46, 0.8)); border: 1px solid var(--ui-line, rgba(150, 180, 235, 0.1));
    border-radius: 10px; padding: 11px 13px; display: flex; flex-direction: column; gap: 8px; min-height: 0;
  }
  .ds-card__hd { display: flex; align-items: center; justify-content: space-between; gap: 8px;
    h3 { margin: 0; font-size: 12.5px; font-weight: 500; color: var(--ui-text, #eaf1ff); }
    a { font-size: 11px; color: var(--ui-accent, #8fc0f5); cursor: pointer; }
    .ds-card__x { font-size: 10.5px; color: var(--ui-dim-2, #7c90b2); display: inline-flex; align-items: center; gap: 5px; }
    .dot { width: 8px; height: 8px; border-radius: 2px; display: inline-block; }
    .dot--ice { background: rgba(143, 192, 245, 0.8); }
    .dot--warm { background: rgba(242, 201, 184, 0.85); }
  }
  .ds-empty { font-size: 11.5px; color: var(--ui-dim-2, #7c90b2); padding: 8px 0; }

  .ds-her__nums { display: grid; grid-template-columns: 1fr 1fr; gap: 8px;
    > div { display: flex; flex-direction: column; gap: 2px; padding: 9px 10px; border-radius: 8px;
      background: var(--ui-card-2, rgba(24, 34, 58, 0.6)); border: 1px solid var(--ui-line, rgba(150, 180, 235, 0.1));
      span { font-size: 11px; color: var(--ui-dim, #9db0ce); }
      b { font-size: 20px; font-weight: 600; color: var(--ui-text, #eaf1ff); }
      small { font-size: 10.5px; color: var(--ui-dim, #9db0ce); margin-left: 2px; }
    }
  }
  .ds-her__mood { color: var(--ui-warm, #f2c9b8) !important; font-family: inherit !important; font-size: 15px !important; }
  .ds-her__quote { font-size: 12.5px; line-height: 1.6; color: var(--ui-accent, #8fc0f5);
    &--empty { color: var(--ui-dim-2, #7c90b2); } }
  .ds-her__token { margin-top: auto; display: flex; flex-direction: column; gap: 4px; font-size: 10.5px; color: var(--ui-dim, #9db0ce);
    i { display: block; height: 5px; border-radius: 3px; background: var(--ui-warm, #f2c9b8); }
  }

  .ds-trend__svg { width: 100%; height: auto; display: block; }
  .ds-heat__grid { display: grid; grid-template-columns: 16px repeat(24, 1fr); gap: 3px; align-items: center; }
  .ds-heat__wd { font-size: 10px; color: var(--ui-dim-2, #7c90b2); }
  .ds-heat__cell { height: 14px; border-radius: 2px; }

  .ds-aff__row { display: flex; align-items: center; gap: 8px; padding: 4px 0; }
  .ds-aff__rank { width: 16px; font-size: 11px; color: var(--ui-dim-2, #7c90b2); }
  .ds-aff__mid { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 3px; }
  .ds-aff__line { display: flex; justify-content: space-between; font-size: 12px; color: var(--ui-text, #eaf1ff);
    em { font-style: normal; font-size: 10px; color: var(--ui-dim-2, #7c90b2); } }
  .ds-aff__bar { height: 4px; border-radius: 2px; background: var(--ui-card-2, rgba(24, 34, 58, 0.6));
    i { display: block; height: 100%; border-radius: 2px; background: linear-gradient(90deg, var(--ui-accent, #8fc0f5), var(--ui-warm, #f2c9b8)); } }
  .ds-aff__score { font-size: 12px; color: var(--ui-text, #eaf1ff); width: 34px; text-align: right; }

  .ds-mood__svg { width: 100%; height: 52px; display: block; }

  .ds-model__row { display: flex; align-items: center; gap: 8px; padding: 3px 0; }
  .ds-model__name { flex: 0 0 118px; font-size: 11px; color: var(--ui-dim, #9db0ce); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .ds-model__bar { flex: 1; height: 5px; border-radius: 3px; background: var(--ui-card-2, rgba(24, 34, 58, 0.6));
    i { display: block; height: 100%; border-radius: 3px; background: var(--ui-accent, #8fc0f5); } }
  .ds-model__num { flex: 0 0 52px; text-align: right; font-size: 11px; color: var(--ui-text, #eaf1ff); }

  .ds-alert { flex-direction: row; align-items: center; gap: 10px; }
  .ds-alert__dot { flex: 0 0 8px; width: 8px; height: 8px; border-radius: 50%; background: var(--ui-ok, #8fe3d0); box-shadow: 0 0 8px var(--ui-ok, #8fe3d0); }
  .ds-alert[data-level='warn'] .ds-alert__dot { background: var(--ui-warn, #f0c987); box-shadow: 0 0 8px var(--ui-warn, #f0c987); }
  .ds-alert__txt { display: flex; flex-direction: column; gap: 1px; min-width: 0;
    b { font-size: 12.5px; font-weight: 500; color: var(--ui-text, #eaf1ff); }
    span { font-size: 11px; color: var(--ui-dim, #9db0ce); } }

  .ds-runlist { flex: 1; }
  .ds-run__row { display: flex; justify-content: space-between; gap: 10px; padding: 3px 0; font-size: 11.5px;
    span { color: var(--ui-dim, #9db0ce); }
    b { color: var(--ui-text, #eaf1ff); font-weight: 500; text-align: right;
      &.dim { color: var(--ui-dim, #9db0ce); font-weight: 400; } } }

  .ds-foot { display: flex; align-items: center; gap: 14px; padding: 8px 14px; font-size: 11.5px; color: var(--ui-dim, #9db0ce);
    border: 1px solid var(--ui-line, rgba(150, 180, 235, 0.1)); border-radius: 10px; background: var(--ui-card, rgba(18, 26, 46, 0.8));
    b { color: var(--ui-text, #eaf1ff); font-weight: 500; }
    .ds-foot__r { margin-left: auto; color: var(--ui-dim-2, #7c90b2); } }

  .mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; }

  /* ============================ 新版块：她今天 / 热力 / 排行 / 运行带 / 数据流 ============================ */
  .ds-her__moodrow {
    display: flex; flex-direction: column; gap: 3px;
    span { font-size: 10.5px; color: var(--ui-dim-2, #7c90b2); }
  }
  .ds-her__moodrow .ds-mood__svg { height: 34px; }
  .ds-her__diary { display: flex; flex-direction: column; gap: 3px; }
  .ds-diary__text--tight { -webkit-line-clamp: 3; font-size: 11.5px; line-height: 1.7; }

  .ds-heat__foot { display: flex; justify-content: space-between; gap: 8px; margin-top: auto; font-size: 10.5px; color: var(--ui-dim-2, #7c90b2); }

  .ds-top8__bar--warm i { background: linear-gradient(90deg, rgba(242, 201, 184, 0.9), rgba(224, 138, 116, 0.7)); }
  .ds-top8__bar--cool i { background: linear-gradient(90deg, rgba(79, 195, 217, 0.85), rgba(143, 192, 245, 0.7)); }

  /* 运行带：把原来右栏堆着的 5 张小卡收成一条横带，信息密度更高 */
  .ds-band {
    display: grid;
    grid-template-columns: minmax(180px, 0.62fr) 1.1fr 1.5fr 1fr;
    gap: 12px;
    align-items: start;
    padding: 11px 13px;
    background: var(--ui-card, rgba(18, 26, 46, 0.8));
    border: 1px solid var(--ui-line, rgba(150, 180, 235, 0.1));
    border-radius: 10px;
  }
  .ds-band__box { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
  .ds-band__hd { font-size: 10.5px; letter-spacing: 0.06em; color: var(--ui-dim-2, #7c90b2); margin-bottom: 3px; }
  .ds-band .ds-alert { align-self: start; padding: 2px 0 0; background: transparent; border: 0; }
  /* 运行指标改成一列 6 行：两列时数值会被挤到换行，标签与值对不上 */
  .ds-run__grid { display: flex; flex-direction: column; gap: 1px; }
  .ds-run__grid .ds-run__row { font-size: 10.5px; gap: 10px; justify-content: flex-start;
    span { flex: 0 0 58px; }
    b { text-align: left; } }
  .ds-run__row b { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }

  /* 数据流活性带（I0 底座 · flow-particles 在首页的落地） */
  .ds-flow {
    position: relative; height: 34px; border-radius: 10px; overflow: hidden;
    border: 1px solid var(--ui-line, rgba(150, 180, 235, 0.1));
    background: var(--ui-card, rgba(18, 26, 46, 0.8));
  }
  .ds-flow__tag {
    position: absolute; right: 12px; top: 50%; transform: translateY(-50%);
    font-size: 10px; letter-spacing: 0.06em; color: var(--ui-dim-2, #7c90b2); pointer-events: none;
  }

  /* 顶栏附加：数据时间 / 刷新按钮 */
  .ds-model__foot { margin-top: auto; display: flex; justify-content: space-between; font-size: 10.5px; color: var(--ui-dim-2, #7c90b2); }
  .ds-top__upd { font-size: 11px; color: var(--ui-dim-2, #7c90b2); }
  .ds-refresh {
    padding: 3px 10px; border-radius: 7px; font-size: 10.5px; cursor: pointer;
    color: var(--ui-dim, #9db0ce); background: var(--ui-card-2, rgba(24, 34, 58, 0.6));
    border: 1px solid var(--ui-line, rgba(150, 180, 235, 0.1)); transition: all 0.15s;
    &:hover { color: var(--ui-text, #eaf1ff); border-color: var(--ui-line-strong, rgba(150, 180, 235, 0.3)); }
    &[disabled] { opacity: 0.55; cursor: default; }
  }

  @media (max-width: 1500px) {
    .ds-kpis { grid-template-columns: repeat(4, 1fr); }
  }
  @media (max-width: 1360px) {
    .ds-span4 { grid-column: span 6; }
    .ds-span8 { grid-column: span 12; }
    .ds-band { grid-template-columns: 1fr 1fr; }
  }
  @media (max-width: 980px) {
    .ds-kpis { grid-template-columns: repeat(2, 1fr); }
    .ds-span4, .ds-span8 { grid-column: span 12; }
    .ds-band { grid-template-columns: 1fr; }
    .ds-top { flex-wrap: wrap; }
  }


  .ds-diary { flex: 1; }
  .ds-diary__day { font-size: 10.5px; color: var(--ui-dim-2, #7c90b2); }
  .ds-diary__text {
    font-size: 12px; line-height: 1.75; color: var(--ui-dim, #9db0ce); margin: 0;
    display: -webkit-box; -webkit-line-clamp: 10; -webkit-box-orient: vertical; overflow: hidden;
  }
  .ds-tok7 { flex: 1; }
  .ds-tok7__svg { width: 100%; height: auto; display: block; }
  .ds-remote__row { display: flex; align-items: baseline; gap: 6px; padding: 3px 0; font-size: 11.5px;
    span { color: var(--ui-text, #eaf1ff); max-width: 46%; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    em { font-style: normal; margin-left: auto; font-size: 10px; color: var(--ui-warn, #f0c987); white-space: nowrap; } }


  .ds-bot__row { display: flex; align-items: center; gap: 8px; padding: 4px 0; font-size: 12px;
    .ds-bot__dot { flex: 0 0 7px; width: 7px; height: 7px; border-radius: 50%; background: var(--ui-ok, #8fe3d0); box-shadow: 0 0 6px var(--ui-ok, #8fe3d0);
      &[data-on='false'] { background: var(--ui-err, #e89aa8); box-shadow: none; } }
    .ds-bot__name { color: var(--ui-text, #eaf1ff); }
    .ds-bot__meta { margin-left: auto; font-size: 10.5px; color: var(--ui-dim-2, #7c90b2); max-width: 52%; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .ds-bot__st { font-size: 11px; font-weight: 500; color: var(--ui-ok, #8fe3d0);
      &[data-on='false'] { color: var(--ui-err, #e89aa8); } } }


  .ds-echart { height: 220px; }
  /* 趋势卡要和右边「她今天」同高：高度用 flex 吃掉，避免卡片下方留一条空白 */
  .ds-echart--trend { flex: 1; min-height: 220px; height: auto; }
  .ds-echart--donut { height: 190px; }
  .ds-top8__row { display: flex; align-items: center; gap: 10px; padding: 4px 0; }
  .ds-top8__rank { width: 16px; font-size: 11px; color: var(--ui-dim-2, #7c90b2); }
  .ds-top8__mid { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 3px; }
  .ds-top8__line { display: flex; justify-content: space-between; gap: 8px; font-size: 12px; color: var(--ui-text, #eaf1ff);
    span { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    em { font-style: normal; font-family: ui-monospace, Menlo, monospace; color: var(--ui-dim, #9db0ce); } }
  .ds-top8__bar { height: 4px; border-radius: 2px; background: var(--ui-card-2, rgba(24, 34, 58, 0.6));
    i { display: block; height: 100%; border-radius: 2px; background: linear-gradient(90deg, rgba(143,192,245,.9), rgba(55,214,200,.75)); } }
  .ds-actg__row { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 6px 0; }
  .ds-actg__info { display: flex; flex-direction: column; gap: 2px; min-width: 0;
    b { font-size: 12px; color: var(--ui-text, #eaf1ff); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    span { font-size: 10.5px; color: var(--ui-dim, #9db0ce); } }
  .ds-actg__spark { display: flex; align-items: flex-end; gap: 2px; height: 30px;
    i { display: block; width: 5px; border-radius: 1.5px 1.5px 0 0; background: var(--ui-accent, #8fc0f5); opacity: .6; } }


  .ds-alert[data-level='err'] .ds-alert__dot { background: var(--ui-err, #e89aa8); box-shadow: 0 0 10px var(--ui-err, #e89aa8); }
  .ds-alert[data-level='err'] .ds-alert__txt b { color: var(--ui-err, #e89aa8); }


  .ds-seg { display: inline-flex; gap: 2px; padding: 2px; border-radius: 7px; background: var(--ui-card-2, rgba(24, 34, 58, 0.6)); border: 1px solid var(--ui-line, rgba(150, 180, 235, 0.1)); }
  .ds-seg b { padding: 2px 8px; border-radius: 5px; font-size: 10.5px; font-weight: 500; color: var(--ui-dim, #9db0ce); cursor: pointer; transition: all 0.15s; }
  .ds-seg b:hover { color: var(--ui-text, #eaf1ff); }
  .ds-seg b.on { background: rgba(143, 192, 245, 0.16); color: var(--ui-accent, #8fc0f5); }

</style>
