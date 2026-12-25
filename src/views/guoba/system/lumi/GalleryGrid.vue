<!--
  她的图库。立绘 + 表情包网格 + 设定图 + 大图预览 + 管理动作。
  管理动作（换立绘/传表情/改标注/删）直接调 api，完成后 emit('refresh')
  让父级重拉清单——图片本体有浏览器缓存，重拉只换清单不重下旧图。
  删除用两次点击确认（第一次变红「确认删除」），不用弹窗。
-->
<template>
  <section class="mt-card">
    <div class="mt-card__hd">
      <b><i class="mt-no">03</i>她的表情包与立绘</b>
      <span>{{ gallery?.count ?? 0 }} 张 · 点开看大图 · 悬停可管理</span>
    </div>
    <div v-if="gallery" class="mt-gal">
      <div v-if="gallery.portrait" class="mt-gal__portrait">
        <div @click="openPreview('portrait', gallery.portrait.file)">
          <img :src="memoryMediaUrl('portrait', gallery.portrait.file)" loading="lazy" alt="立绘" />
          <span>立绘 · 被问长相时发这张</span>
        </div>
        <button type="button" class="mt-gal__btn" @click="pickFile('portrait')">换立绘</button>
      </div>
      <div>
        <div class="mt-gal__grid">
          <div v-for="st in gallery.stickers" :key="st.file" class="mt-gal__cell">
            <img :src="memoryMediaUrl('sticker', st.file)" :title="st.caption || st.file"
                 loading="lazy" @click="openPreview('sticker', st.file)" />
            <div class="mt-gal__ops">
              <button type="button" title="改标注" @click.stop="startCaption(st)">标注</button>
              <button type="button" :class="{ 'is-arm': delArm === st.file }"
                      @click.stop="onDelete(st)">{{ delArm === st.file ? '确认' : '删' }}</button>
            </div>
            <em v-if="st.caption" class="mt-gal__cap">{{ st.caption }}</em>
          </div>
        </div>
        <div class="mt-gal__upload">
          <button type="button" class="mt-gal__btn" @click="pickFile('sticker')">上传表情</button>
          <input v-if="uploadKind === 'sticker'" v-model="uploadCap" class="mt-gal__cap-input"
                 maxlength="12" placeholder="标注（她的自挑靠它，≤12字）" />
          <span v-if="uploadKind" class="mt-gal__hint">
            {{ uploadCap || uploadKind === 'portrait' ? '选好图点右边的确认' : '先填标注再确认' }}
            <button type="button" class="mt-gal__btn" :disabled="busy" @click="confirmUpload">确认上传</button>
          </span>
          <span v-if="msg" class="mt-gal__msg">{{ msg }}</span>
        </div>
        <div v-if="gallery.reference" class="mt-gal__ref">
          <img :src="memoryMediaUrl('reference', gallery.reference.file)" loading="lazy"
               title="设定图" @click="openPreview('reference', gallery.reference.file)" />
          <div>
            <b>设定图</b>
            <p>三视图/参考图存档，只在这里展示；她被问长相发的仍是立绘。</p>
            <button type="button" class="mt-gal__btn" @click="pickFile('reference')">更换</button>
          </div>
        </div>
        <div v-else class="mt-gal__ref mt-gal__ref--empty">
          <button type="button" class="mt-gal__btn" @click="pickFile('reference')">上传设定图（三视图）</button>
        </div>
      </div>
    </div>

    <div v-else class="mt-dim mt-gal__loading">读取中…</div>
    <div v-if="preview" class="mt-preview" @click="preview = null">
      <img :src="preview" />
      <span>点击任意处关闭</span>
    </div>

    <!-- 标注编辑条 + 隐藏文件选择（放在 v-if/v-else 链之外，模板才合法） -->
    <div v-if="capEdit.on" class="mt-gal__capedit">
      <span>{{ capEdit.file }}</span>
      <input v-model="capEdit.text" maxlength="12" placeholder="标注 ≤12 字（空=清除）" />
      <button type="button" class="mt-gal__btn" :disabled="busy" @click="saveCaption">保存</button>
      <button type="button" class="mt-gal__btn" @click="capEdit.on = false">取消</button>
    </div>
    <input ref="fileRef" type="file" accept="image/png,image/jpeg,image/webp,image/gif"
           style="display:none" @change="onFilePicked" />
  </section>
</template>

<script setup lang="ts">
import { ref } from 'vue';
import { memoryMediaUrl, lumiApi } from './api';

const props = defineProps<{
  gallery: any;
}>();

const emit = defineEmits<{ (e: 'refresh'): void }>();

const preview = ref('');
const openPreview = (kind: 'sticker' | 'portrait' | 'reference', file: string) => {
  preview.value = memoryMediaUrl(kind, file);
};

/* ---------- 管理：文件挑选 → dataURL → 上传 ---------- */
const fileRef = ref<HTMLInputElement>();
const uploadKind = ref<'' | 'portrait' | 'sticker' | 'reference'>('');
const uploadCap = ref('');
const busy = ref(false);
const msg = ref('');
const delArm = ref('');
const capEdit = ref({ on: false, file: '', text: '' });

function pickFile(kind: 'portrait' | 'sticker' | 'reference') {
  uploadKind.value = kind;
  uploadCap.value = '';
  fileRef.value?.click();
}

function onFilePicked(ev: Event) {
  const input = ev.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = '';
  if (!file) return;
  if (file.size > 6 * 1024 * 1024) {
    msg.value = '图太大（>6MB），先压一压再传';
    return;
  }
  const reader = new FileReader();
  reader.onload = () => {
    pending.value = String(reader.result || '');
    if (uploadKind.value === 'sticker' && !uploadCap.value) {
      msg.value = '填个标注再确认——她的自挑靠标注才准';
    } else {
      void confirmUpload();
    }
  };
  reader.readAsDataURL(file);
}

const pending = ref('');

async function confirmUpload() {
  if (!pending.value || !uploadKind.value) return;
  busy.value = true;
  msg.value = '';
  try {
    let r: any;
    if (uploadKind.value === 'portrait') r = await lumiApi.savePortrait(pending.value);
    else if (uploadKind.value === 'reference') r = await lumiApi.saveReference(pending.value);
    else r = await lumiApi.uploadSticker(pending.value, uploadCap.value);
    if (r && r.ok === false) {
      msg.value = r.message || '保存失败';
    } else {
      msg.value = '已上传';
      pending.value = '';
      uploadKind.value = '';
      uploadCap.value = '';
      emit('refresh');
    }
  } catch (e: any) {
    msg.value = `上传失败：${e?.message || e}`;
  } finally {
    busy.value = false;
  }
}

function startCaption(st: any) {
  capEdit.value = { on: true, file: st.file, text: st.caption || '' };
}

async function saveCaption() {
  busy.value = true;
  try {
    const r: any = await lumiApi.setStickerCaption(capEdit.value.file, capEdit.value.text);
    if (r && r.ok === false) msg.value = r.message || '保存失败';
    else { capEdit.value.on = false; emit('refresh'); }
  } catch (e: any) {
    msg.value = `保存失败：${e?.message || e}`;
  } finally { busy.value = false; }
}

async function onDelete(st: any) {
  if (delArm.value !== st.file) { delArm.value = st.file; return; }
  delArm.value = '';
  busy.value = true;
  try {
    const r: any = await lumiApi.deleteSticker(st.file);
    if (r && r.ok === false) msg.value = r.message || '删除失败';
    else emit('refresh');
  } catch (e: any) {
    msg.value = `删除失败：${e?.message || e}`;
  } finally { busy.value = false; }
}
</script>

<style scoped>
  /* ---------- 图库 ---------- */
  .mt-gal {
    display: grid;
    grid-template-columns: 168px minmax(0, 1fr);
    gap: 14px;
  }
  .mt-gal__portrait {
    display: flex;
    flex-direction: column;
    gap: 4px;
    cursor: zoom-in;
  }
  .mt-gal__portrait img {
    width: 100%;
    height: 210px;
    object-fit: contain;
    object-position: center bottom;
    border-radius: var(--ui-r-s);
    border: 1px solid rgb(0 0 0 / 6%);
  }
  .mt-gal__portrait span,
  .mt-preview span {
    font-size: var(--ui-fs-1);
    color: var(--g-text-mute, var(--ui-dim-2));
  }
  .mt-gal__grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(96px, 1fr));
    gap: 8px;
  }
  .mt-gal__grid img {
    width: 100%;
    border-radius: var(--ui-r-s);
    border: 1px solid rgb(0 0 0 / 5%);
    cursor: zoom-in;
    transition: transform 0.15s;
  }
  .mt-gal__grid img:hover {
    transform: translateY(-2px);
  }
  .mt-gal__loading {
    padding: 12px 0;
    font-size: var(--ui-fs-2);
  }
  .mt-gal__cell {
    position: relative;
  }
  .mt-gal__cell img {
    display: block;
  }
  .mt-gal__ops {
    position: absolute;
    top: 4px;
    right: 4px;
    display: none;
    gap: 4px;
  }
  .mt-gal__cell:hover .mt-gal__ops {
    display: flex;
  }
  .mt-gal__ops button {
    border: 0;
    border-radius: 4px;
    background: rgb(9 20 32 / 72%);
    color: #cfe4f5;
    font-size: var(--ui-fs-1);
    padding: 2px 5px;
    cursor: pointer;
  }
  .mt-gal__ops button.is-arm {
    background: #a33;
    color: #fff;
  }
  .mt-gal__cap {
    display: block;
    margin-top: 3px;
    font-size: var(--ui-fs-1);
    font-style: normal;
    color: var(--g-text-mute, var(--ui-dim-2));
    text-align: center;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .mt-gal__btn {
    border: 1px solid #24435c;
    border-radius: var(--ui-r-s);
    background: #10202e;
    color: #9fc4e0;
    font-size: var(--ui-fs-1);
    padding: 3px 8px;
    cursor: pointer;
  }
  .mt-gal__btn:hover { color: #e2eef7; border-color: #3d6a8c; }
  .mt-gal__btn:disabled { opacity: 0.5; cursor: default; }
  .mt-gal__upload {
    display: flex;
    align-items: center;
    gap: 8px;
    margin-top: 10px;
    flex-wrap: wrap;
  }
  .mt-gal__cap-input {
    width: 220px;
    padding: 3px 8px;
    border-radius: var(--ui-r-s);
    border: 1px solid #24435c;
    background: #0d1a26;
    color: #cfe4f5;
    font-size: var(--ui-fs-1);
  }
  .mt-gal__hint {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    font-size: var(--ui-fs-1);
    color: var(--g-text-mute, var(--ui-dim-2));
  }
  .mt-gal__msg {
    font-size: var(--ui-fs-1);
    color: #ffd28f;
  }
  .mt-gal__capedit {
    display: flex;
    align-items: center;
    gap: 8px;
    margin-top: 12px;
    font-size: var(--ui-fs-1);
    color: var(--g-text-mute, var(--ui-dim-2));
  }
  .mt-gal__capedit input {
    width: 240px;
    padding: 3px 8px;
    border-radius: var(--ui-r-s);
    border: 1px solid #24435c;
    background: #0d1a26;
    color: #cfe4f5;
    font-size: var(--ui-fs-1);
  }
  .mt-gal__ref {
    display: flex;
    gap: 10px;
    margin-top: 14px;
    align-items: flex-start;
  }
  .mt-gal__ref img {
    width: 180px;
    border-radius: var(--ui-r-s);
    border: 1px solid rgb(0 0 0 / 5%);
    cursor: zoom-in;
  }
  .mt-gal__ref b { font-size: var(--ui-fs-2); }
  .mt-gal__ref p {
    margin: 4px 0 8px;
    font-size: var(--ui-fs-1);
    color: var(--g-text-mute, var(--ui-dim-2));
    max-width: 420px;
  }
  .mt-gal__ref--empty { margin-top: 14px; }
  .mt-preview {
    position: fixed;
    inset: 0;
    z-index: 1100;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 10px;
    background: rgb(9 20 32 / 62%);
    cursor: zoom-out;
  }
  .mt-preview img {
    max-width: min(560px, 86vw);
    max-height: 80vh;
    border-radius: var(--ui-r-m);
    box-shadow: 0 24px 60px rgb(8 24 40 / 40%);
  }
</style>
