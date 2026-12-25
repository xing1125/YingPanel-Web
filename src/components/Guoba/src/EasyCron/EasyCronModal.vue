<template>
  <BasicModal @register="registerModal" title="Cron表达式" width="800px" destroyOnClose @ok="onOk">
    <EasyCron v-bind="attrs" />
  </BasicModal>
</template>

<script lang="ts">
  import { defineComponent } from 'vue';
  import { useAttrs } from '/@/hooks/core/useAttrs';
  import { BasicModal, useModalInner } from '/@/components/Modal';
  import { useMessage } from '/@/hooks/web/useMessage';
  import EasyCron from './EasyCronInner.vue';

  export default defineComponent({
    name: 'EasyCronModal',
    inheritAttrs: false,
    components: { BasicModal, EasyCron },
    emits: ['register', 'ok'],
    setup(_, { emit }) {
      const attrs = useAttrs();
      const { createMessage: $message } = useMessage();
      const [registerModal, { closeModal }] = useModalInner();

      function onOk() {
        // 可选增强：表达式为空（仅空白）时不提交，避免写入无效 Cron
        const expr = `${(attrs.value as unknown) ?? ''}`.trim();
        if (!expr) {
          $message.warning('请先填写 Cron 表达式');
          return;
        }
        closeModal();
        emit('ok');
      }

      return { attrs, registerModal, onOk };
    },
  });
</script>
