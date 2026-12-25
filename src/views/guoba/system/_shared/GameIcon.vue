<template>
  <span
    class="game-icon"
    :style="{
      width: `${size}px`,
      height: `${size}px`,
      borderRadius: `${Math.round(size * 0.3)}px`,
      fontSize: `${Math.max(10, Math.round(size * 0.52))}px`,
      background: meta.bg,
      color: meta.fg,
    }"
    :title="meta.label"
  >
    <svg
      v-if="meta.icon"
      class="game-icon-svg"
      :style="{ width: `${Math.round(size * 0.64)}px`, height: `${Math.round(size * 0.64)}px` }"
      viewBox="0 0 24 24"
      v-html="meta.icon"
    ></svg>
    <template v-else>{{ meta.char }}</template>
  </span>
</template>

<script setup lang="ts">
  import { computed } from 'vue';

  defineOptions({ name: 'GameIcon' });

  /** 游戏徽标：主题色渐变 + 单字，深浅色下都清晰，无需外部图标资源 */
  const GAMES: Record<string, { char: string; label: string; bg: string; fg: string; icon?: string }> = {
    gs: { char: '原', label: '原神', bg: 'linear-gradient(135deg, #D9B443, #B5881C)', fg: '#2A1E00', icon: `<path d='M12 3.4 20 12l-8 8.6L4 12z' stroke='currentColor' stroke-width='1.7' fill='none' stroke-linejoin='round'/><path d='M12 8.6 15.4 12l-3.4 3.4L8.6 12z' fill='currentColor' fill-opacity='.35'/>` },
    sr: { char: '星', label: '崩坏：星穹铁道', bg: 'linear-gradient(135deg, #717DFF, #4A55D8)', fg: '#FFFFFF', icon: `<path d='M12 3.4c.8 4.6 2.6 6.4 7.2 7.2-4.6.8-6.4 2.6-7.2 7.2-.8-4.6-2.6-6.4-7.2-7.2 4.6-.8 6.4-2.6 7.2-7.2z' stroke='currentColor' stroke-width='1.6' fill='none' stroke-linejoin='round'/><circle cx='12' cy='12' r='1.4' fill='currentColor' fill-opacity='.4'/>` },
    zzz: { char: '绝', label: '绝区零', bg: 'linear-gradient(135deg, #F3D451, #D8A62B)', fg: '#231C00', icon: `<path d='M13.2 3.2 6 13.4h4.6l-1.8 7.4 8.4-10.6h-4.8z' stroke='currentColor' stroke-width='1.7' fill='currentColor' fill-opacity='.22' stroke-linejoin='round'/>` },
    waves: { char: '潮', label: '鸣潮', bg: 'linear-gradient(135deg, #4FC3D9, #2E86C6)', fg: '#04222B', icon: `<path d='M3 13.5c2-2.1 3.4-2.1 5.4 0s3.4 2.1 5.4 0 3.4-2.1 5.4 0' stroke='currentColor' stroke-width='1.7' fill='none' stroke-linecap='round' stroke-linejoin='round'/><path d='M3 17c2-2.1 3.4-2.1 5.4 0s3.4 2.1 5.4 0 3.4-2.1 5.4 0' stroke='currentColor' stroke-width='1.7' fill='none' stroke-linecap='round' stroke-linejoin='round' stroke-opacity='.5'/>` },
    end: { char: '终', label: '明日方舟：终末地', bg: 'linear-gradient(135deg, #E3E8EF, #A6B0BE)', fg: '#1B1F26', icon: `<path d="M12 3.6 19.4 7.8v8.4L12 20.4 4.6 16.2V7.8z" stroke="currentColor" stroke-width="1.7" fill="none" stroke-linejoin="round"/><path d="M9.4 14.6 12 10.4l2.6 4.2" stroke="currentColor" stroke-width="1.7" fill="none" stroke-linecap="round" stroke-linejoin="round"/><circle cx="12" cy="16" r="1.3" fill="currentColor" fill-opacity=".4"/>` },
    nte: { char: '环', label: '异环', bg: 'linear-gradient(135deg, #8E6BF0, #5B3FC8)', fg: '#FFFFFF', icon: `<circle cx="12" cy="12" r="7.3" stroke="currentColor" stroke-width="1.7" fill="none" stroke-linecap="round" stroke-linejoin="round"/><path d="M6.4 17.2a7.3 7.3 0 0 0 9.2 1.6" stroke="currentColor" stroke-width="1.7" fill="none" stroke-linecap="round" stroke-linejoin="round" stroke-opacity=".5"/><circle cx="17.4" cy="7.2" r="2.2" fill="currentColor" fill-opacity=".4"/>` },
    bh3: { char: '崩', label: '崩坏3', bg: 'linear-gradient(135deg, #52C5F7, #2E86C6)', fg: '#04202E', icon: `<path d='M12 3 9.4 6.4v9.2l2.6 2.6 2.6-2.6V6.4z' stroke='currentColor' stroke-width='1.7' fill='none' stroke-linejoin='round'/><path d='M8.2 16.2h7.6' stroke='currentColor' stroke-width='1.7' fill='none' stroke-linecap='round'/><path d='M12 18.8v2.4' stroke='currentColor' stroke-width='1.7' fill='none' stroke-linecap='round'/>` },
    bh2: { char: '学', label: '崩坏学园2', bg: 'linear-gradient(135deg, #6CCB8E, #3D9961)', fg: '#04210F', icon: `<path d='M12 7 20.5 11l-8.5 4-8.5-4z' stroke='currentColor' stroke-width='1.7' fill='none' stroke-linejoin='round'/><path d='M4 11v4.4c0 1.3 3.4 2.4 8 2.4s8-1.1 8-2.4V11' stroke='currentColor' stroke-width='1.7' fill='none' stroke-linecap='round' stroke-linejoin='round'/><path d='M20.5 11.2v3.8' stroke='currentColor' stroke-width='1.5' fill='none' stroke-linecap='round'/><circle cx='20.5' cy='16.2' r='1.1' fill='currentColor' fill-opacity='.4'/>` },
    wd: { char: '未', label: '未定事件簿', bg: 'linear-gradient(135deg, #F093BA, #D06290)', fg: '#2B0716', icon: `<path d='M18.8 5.2c-7 1-12 5-13.6 12.4-.2.8 0 1.3.6 1.6 7.4-1 11.8-5.4 13-12.4z' stroke='currentColor' stroke-width='1.6' fill='none' stroke-linejoin='round'/><path d='M5.8 18.2 18.8 5.2' stroke='currentColor' stroke-width='1.5' fill='none' stroke-linecap='round'/><path d='M5.8 18.2c1 .6 2 .8 3 .6' stroke='currentColor' stroke-width='1.4' fill='none' stroke-linecap='round'/>` },
    ark: { char: '舟', label: '明日方舟', bg: 'linear-gradient(135deg, #FFB23E, #E08A1E)', fg: '#1B1200', icon: `<path d="M4.6 13.6h14.8l-2.1 4.1a1.6 1.6 0 0 1-1.4.8H8.1a1.6 1.6 0 0 1-1.4-.8z" stroke="currentColor" stroke-width="1.7" fill="none" stroke-linejoin="round"/><path d="M12 13.4V5.8" stroke="currentColor" stroke-width="1.7" fill="none" stroke-linecap="round"/><path d="M12 6.2 16.2 11.2H7.8z" fill="currentColor" fill-opacity=".3" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/><path d="M3.6 18.4c1.5-1.1 2.5-1.1 4 0s2.5 1.1 4 0 2.5-1.1 4 0 2.5 1.1 4 0" stroke="currentColor" stroke-width="1.7" fill="none" stroke-linecap="round" stroke-opacity=".5"/>` },
    mys: { char: '米', label: '米游社', bg: 'linear-gradient(135deg, #93ABFF, #5B6ED6)', fg: '#FFFFFF' },
    ai: { char: 'AI', label: 'AI 助手', bg: 'linear-gradient(135deg, #9D8DF0, #6A5BD6)', fg: '#FFFFFF' },
    common: { char: '通', label: '通用 / 系统', bg: 'linear-gradient(135deg, #7FA6C9, #4E7A9E)', fg: '#FFFFFF' },
  };

  const props = withDefaults(defineProps<{ game?: string; size?: number }>(), {
    game: 'gs',
    size: 20,
  });

  const meta = computed(
    () =>
      GAMES[props.game] || {
        char: '?',
        label: props.game || '未知游戏',
        bg: 'linear-gradient(135deg, #9AA5B1, #6B7683)',
        fg: '#FFFFFF',
        icon: '',
      },
  );
</script>

<style scoped lang="less">
  .game-icon {
    display: inline-flex;
    flex: 0 0 auto;
    align-items: center;
    justify-content: center;
    font-weight: 700;
    line-height: 1;
    user-select: none;
    box-shadow: inset 0 0 0 1px rgb(255 255 255 / 20%);
  }

  .game-icon-svg {
    display: block;
    overflow: visible;
  }
</style>
