<template>
  <BasicModal @register="registerModal" :title="title" :width="500" @ok="onSubmit" @cancel="onCancel">
    <a-spin :spinning="loading">
      <a-empty v-if="loadError" description="目录加载失败">
        <a-button size="small" @click="loadRoot">重试</a-button>
      </a-empty>
      <div v-else class="ps-tree-scroll">
        <DirectoryTree :treeData="treeData" :loadData="onLoadData" expandAction="dblclick" @select="onSelect">
          <template #title="{ title, key }">
            <span>{{ title }}</span>
          </template>
        </DirectoryTree>
      </div>
    </a-spin>
    <template #footer>
      <a-row type="flex" justify="space-between">
        <a-col>
          <a-tooltip title="请先选择一个目录" :disabled="!!currentNode">
            <span class="ps-btn-wrap">
              <a-button type="primary" :disabled="!currentNode" @click="onCreate">创建新目录</a-button>
            </span>
          </a-tooltip>
        </a-col>
        <a-col>
          <a-button @click="onCancel">取消</a-button>
          <a-tooltip title="请先选择一个目录" :disabled="!!currentNode">
            <span class="ps-btn-wrap">
              <a-button type="primary" :disabled="!currentNode" @click="onSubmit">确定</a-button>
            </span>
          </a-tooltip>
        </a-col>
      </a-row>
    </template>
  </BasicModal>
</template>

<script lang="ts" setup>
  import { ref } from 'vue';
  import { Tree } from 'ant-design-vue';
  import { defHttp } from '/@/utils/http/axios';
  import { BasicModal, useModalInner } from '/@/components/Modal';
  import { usePrompt } from '/@/components/Guoba';

  enum Api {
    createDir = '/sys/fs/create-dir',
    treeRoot = '/sys/fs/tree/root',
    treeChildren = '/sys/fs/tree/children',
  }

  const DirectoryTree = Tree.DirectoryTree;
  const emit = defineEmits(['select', 'register']);
  const { createPrompt } = usePrompt();

  const loading = ref(true);
  const loadError = ref(false);
  const treeData = ref<any[]>([]);
  const selectedKey = ref('');
  const currentNode = ref();

  const title = ref('');

  const [registerModal, { closeModal }] = useModalInner(async (props) => {
    title.value = props.title;
    if (treeData.value.length === 0) {
      loadRoot();
    }
  });

  function onSubmit() {
    if (currentNode.value) {
      emit('select', currentNode.value.dataRef.path);
    }
    closeModal();
  }

  function onCancel() {
    closeModal();
  }

  async function loadRoot() {
    try {
      loading.value = true;
      loadError.value = false;
      treeData.value = await defHttp.get({ url: Api.treeRoot });
    } catch (e) {
      loadError.value = true;
    } finally {
      loading.value = false;
    }
  }

  async function onLoadData(treeNode) {
    if (treeNode.dataRef.children) {
      return;
    }
    loadChildren(treeNode.dataRef.path, treeNode);
  }

  function onSelect(selectedKeys, { node }) {
    selectedKey.value = selectedKeys[0];
    currentNode.value = node;
  }

  function onCreate() {
    if (currentNode.value) {
      let path = currentNode.value.dataRef.path;
      createPrompt({
        title: '请输入新目录名称',
        required: true,
        async onOk(value) {
          loading.value = true;
          try {
            await defHttp.put({ url: Api.createDir, params: { path, name: value } });
            await loadChildren(path, currentNode.value);
          } finally {
            loading.value = false;
          }
        },
      });
    }
  }

  async function loadChildren(path, node) {
    let params = { path };
    node.dataRef.children = await defHttp.get({ url: Api.treeChildren, params });
    treeData.value = [...treeData.value];
  }
</script>

<style scoped>
  /* 目录树：限高滚动 + 细滚动条（复用 guoba-dialog.less 的 thin / --g-track 方案） */
  .ps-tree-scroll {
    max-height: 360px;
    overflow: auto;
    scrollbar-width: thin;
    scrollbar-color: var(--g-track) transparent;
  }

  .ps-tree-scroll::-webkit-scrollbar {
    width: 8px;
    height: 8px;
  }

  .ps-tree-scroll::-webkit-scrollbar-thumb {
    background: var(--g-track);
    background-clip: padding-box;
    border: 2px solid transparent;
    border-radius: 8px;
  }

  /* tooltip 包 disabled 按钮时，用 span 兜住 hover 命中区 */
  .ps-btn-wrap {
    display: inline-block;
  }
</style>
