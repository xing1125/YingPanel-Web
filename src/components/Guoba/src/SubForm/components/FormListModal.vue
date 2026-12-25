<template>
  <BasicModal v-bind="getListModalProps" @register="registerListModal">
    <a-spin :spinning="loading" class="flm-spin">
      <GEmpty
        v-if="modelList.length === 0"
        title="暂无数据"
        desc="请点击下方的“新增”按钮添加"
      />

      <template v-for="(models, idx) of modelList">
        <SettingCard :models="models" allowRemove @click="onEdit(models, idx)" @remove="onRemove(models, idx)" />
      </template>
    </a-spin>
    <template #footer>
      <a-row type="flex" justify="space-between">
        <a-col>
          <a-button :pre-icon="$gm('plus')" :loading="loading" @click="onAdd">新增</a-button>
        </a-col>
        <a-col>
          <a-button :loading="loading" @click="onCancel">关闭</a-button>
          <a-button type="primary" :pre-icon="$gm('save')" :loading="loading" @click="onSave">保存</a-button>
        </a-col>
      </a-row>
    </template>
  </BasicModal>
  <SubFormModal :modalProps="modalProps" @register="registerFormModal" @ok="onFormModalOk" />
</template>

<script lang="ts" setup>
  import { computed, ref, PropType } from 'vue';
  import { BasicModal, useModalInner, useModal } from '/@/components/Modal';
  import SettingCard from './SettingCard.vue';
  import SubFormModal from './SubFormModal.vue';
  import GEmpty from '/@/views/guoba/system/_shared/GEmpty.vue';

  const props = defineProps({
    loading: {
      type: Boolean,
      default: false,
    },
    // formModalProps
    modalProps: {
      type: Object as PropType<Recordable>,
      default: () => ({}),
    },
    // listModalProps
    listModalProps: {
      type: Object as PropType<Recordable>,
      default: () => ({}),
    },
  });
  const emit = defineEmits(['register', 'ok', 'save']);

  const modelList = ref<Recordable[]>([]);

  const [registerListModal, listModal] = useModalInner(open);
  const [registerFormModal, formModal] = useModal();

  const getListModalProps = computed(() => {
    return {
      title: `填写列表`,
      width: 800,
      minHeight: 400,
      ...props.listModalProps,
      onOk: onOk,
    };
  });

  async function open(data) {
    modelList.value = data.list;
  }

  function onAdd() {
    onOpenSingleForm({});
  }

  function onEdit(models, modelIndex: number) {
    onOpenSingleForm(models, {
      modelIndex,
      isUpdate: true,
    });
  }

  function onRemove(models, modelIndex: number) {
    modelList.value.splice(modelIndex, 1);
    emit('ok', modelList.value);
  }

  async function onOk() {
    emit('ok', modelList.value);
    listModal.closeModal();
  }

  function onSave() {
    emit('save', modelList.value);
  }

  function onCancel() {
    listModal.closeModal();
  }

  function onOpenSingleForm(models: Recordable, payload?) {
    payload = !payload ? { isUpdate: false } : payload;
    formModal.openModal(true, { models, payload });
  }

  function onFormModalOk({ values, payload: { isUpdate, modelIndex } }) {
    if (isUpdate) {
      modelList.value[modelIndex] = values;
    } else {
      modelList.value.push(values);
    }
    emit('ok', modelList.value);
  }
</script>

<style scoped lang="scss">
  .flm-spin {
    padding: 2px 2px 10px;
  }
</style>
