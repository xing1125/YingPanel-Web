<template>
  <FormItemRest>
    <BasicModal
      width="800px"
      :title="modalTitle"
      @ok="handleOk"
      @register="register"
      @visible-change="visibleChange"
      wrap-class-name="select-modal-wrap"
      v-bind="$attrs"
    >
      <a-row :gutter="[12, 0]">
        <a-col :span="showSelected ? 17 : 24">
          <BasicTable
            ref="tableRef"
            :columns="columns"
            :scroll="tableScroll"
            v-bind="getBindValue"
            :useSearchForm="true"
            :formConfig="formConfig"
            :api="getGroupList"
            :searchInfo="searchInfo"
            :rowSelection="rowSelection"
            :indexColumnProps="indexColumnProps"
          />
        </a-col>
        <a-col v-if="showSelected" :span="7">
          <div class="sel-head">
            <span class="sel-head__title">已选</span>
            <span class="g-chip">{{ selectRows.length }}</span>
            <span class="g-link sel-head__clear" @click="reset">清空</span>
          </div>
          <div v-if="selectRows.length" class="sel-list">
            <div v-for="item in selectRows" :key="item.group_id" class="sel-item">
              <g-avatar :id="item.group_id" type="group" :qs="100" :size="24" />
              <div class="sel-item__body">
                <div class="sel-item__name">
                  <template v-if="item.remark && item.remark !== (item.group_name || '未命名群聊')">{{ item.remark }}</template>
                  <template v-else>{{ item.group_name || '未命名群聊' }}</template>
                  <span
                    v-if="item.remark && item.remark !== (item.group_name || '未命名群聊')"
                    class="select-modal-nick-sub"
                  >{{ adminTextOf(item) }}</span>
                </div>
                <div class="sel-item__meta">{{ item.group_id }}</div>
              </div>
              <span class="sel-item__del" title="移除" @click="handleDeleteSelected(item)">
                <Icon :icon="$gm('trash')" />
              </span>
            </div>
          </div>
          <div v-else class="sel-empty">
            <svg
              class="sel-empty__art"
              viewBox="0 0 96 96"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
            >
              <g stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M48 18c6 8 9 15 9 23s-3.6 14-9 19c-5.4-5-9-11-9-19s3-15 9-23Z" />
                <path d="M30 30c8 3 13 8 16 14 2.4 4.8 3 9.6 2 14-6-1-11.4-4-15.4-9C29 44 28 37 30 30Z" />
                <path d="M66 30c2 7 1 14-2.6 19-4 5-9.4 8-15.4 9-1-4.4-.4-9.2 2-14 3-6 8-11 16-14Z" />
                <path d="M18 46c7-1 13.4.6 18.4 4.4 3.6 2.8 6 6.6 7 11-5.8.4-11.6-1-16.4-4.4C22 54 19 50.4 18 46Z" />
                <path d="M78 46c-1 4.4-4 8-9 11-4.8 3.4-10.6 4.8-16.4 4.4 1-4.4 3.4-8.2 7-11 5-3.8 11.4-5.4 18.4-4.4Z" />
                <circle cx="48" cy="49" r="2.4" />
                <path d="M22 72c8-5 17-7.4 26-7.4S66 67 74 72c-8 3.6-17 5.4-26 5.4S30 75.6 22 72Z" opacity="0.6" />
                <path d="M48 78v6" opacity="0.4" />
              </g>
            </svg>
            <div class="sel-empty__text">点击左侧列表选择群</div>
          </div>
        </a-col>
      </a-row>
    </BasicModal>
    <GConfirmModal
      v-model:visible="confirmVisible"
      title="未选择任何项"
      content="确定清空已选吗？"
      ok-text="确认清空"
      @ok="submitResult"
    />
  </FormItemRest>
</template>
<script lang="tsx">
  import type { BasicColumn, FormProps } from '/@/components/Table';
  import { BasicTable } from '/@/components/Table';
  import { defineComponent, ref, unref } from 'vue';
  import { FormItemRest } from 'ant-design-vue/es/form';
  import { useAttrs } from '/@/hooks/core/useAttrs';
  import { propTypes } from '/@/utils/propTypes';
  import { BasicModal, useModalInner } from '/@/components/Modal';
  import { selectModalProps, useSelectModal } from '../hooks/useSelectModal';
  import { defHttp } from '/@/utils/http/axios';
  import { useUserStore } from '/@/store/modules/user';
  import { waitRef } from '/@/utils';
  import GConfirmModal from '/@/views/guoba/system/_shared/dialog/GConfirmModal.vue';

  function getGroupList(params) {
    return defHttp.get({ url: '/oicq/group/list', params });
  }

  export default defineComponent({
    name: 'SelectGroupModal',
    components: {
      BasicModal,
      BasicTable,
      FormItemRest,
      GConfirmModal,
    },
    props: {
      ...selectModalProps,
      // 选择弹窗默认展示右侧「已选」面板（与体验审计的选中列交互一致；调用方仍可显式传 false 退回全宽表）
      showSelected: propTypes.bool.def(true),
      modalTitle: propTypes.string.def('选择群'),
    },
    emits: ['register', 'getSelectResult'],
    setup(props, { emit }) {
      const attrs = useAttrs();
      const tableRef = ref();
      const userStore = useUserStore();
      // 左表配置：无边框 + 紧凑 + 不可拖拽列宽；locale 透传 antd 控制空态文案
      const config = {
        canResize: false,
        bordered: false,
        size: 'small',
        locale: {
          emptyText: '还没有群数据：请确认 Bot 已加入群聊；若刚完成登录，请稍候刷新重试',
        },
      };
      const getBindValue = Object.assign({}, unref(props), unref(attrs), config);
      const [
        {
          rowSelection,
          visibleChange,
          selectValues,
          indexColumnProps,
          getSelectResult,
          handleDeleteSelected,
          selectRows,
          reset,
        },
      ] = useSelectModal(getGroupList, getBindValue);
      const tableScroll = ref<Recordable>({ x: false, y: 252 });
      // 注册弹框
      const [register, { closeModal }] = useModalInner(async () => {
        if (window.innerWidth < 900) {
          tableScroll.value = { x: 900, y: 252 };
        } else {
          tableScroll.value = { x: false, y: 252 };
        }
        await waitRef(tableRef);
        tableRef.value.setSelectedRowKeys(selectValues['value'] || []);
      });
      const searchInfo = ref(props.params);
      // 查询form
      const formConfig: FormProps = {
        // 无标签筛选条：标签由 CSS 隐藏（guoba-dialog.less），输入框吃满列宽
        // vben 默认 wrapperCol 是 {xs:24,sm:16}，会把控件压到 2/3 宽，必须显式放开
        labelWidth: 0,
        wrapperCol: { span: 24 },
        baseColProps: { span: 9 },
        actionColOptions: {
          span: 6,
          style: { textAlign: 'right', paddingRight: '4px' },
        },
        compact: true,
        showAdvancedButton: false,
        rowProps: { gutter: 8 },
        autoFocusFirstItem: true,
        schemas: [
          {
            label: '群号',
            field: 'query_group_id',
            component: 'Input',
            componentProps: { placeholder: '搜索群号', allowClear: true },
          },
          {
            label: '群名称',
            field: 'query_name',
            component: 'Input',
            componentProps: { placeholder: '搜索群名', allowClear: true },
          },
        ],
        autoSubmitOnEnter: true,
      };
      // 定义表格列
      const columns: BasicColumn[] = [
        {
          title: '头像',
          dataIndex: 'group_id',
          width: 52,
          customRender: ({ text }) => <g-avatar id={text} type="group" qs={100} size={28} />,
        },
        { title: '群号', dataIndex: 'group_id', width: 96 },
        {
          title: '群名',
          dataIndex: 'group_name',
          ellipsis: true,
          align: 'left',
          customRender({ text, record }) {
            const name = text || '未命名群聊';
            if (record.remark !== text) {
              const isOwner = record.owner_id === userStore.getUserInfo.userId;
              const isAdmin = record.admin_flag;
              const adminText = isOwner ? '（群主）' : isAdmin ? '（管理员）' : '';
              return (
                <span>
                  <span>{name}</span>
                  <span class="select-modal-nick-sub">{adminText}</span>
                </span>
              );
            }
            return name;
          },
        },
        {
          title: '活跃人数',
          dataIndex: 'active_member_count',
          width: 64,
          customRender({ text }) {
            // 适配器不回传人数字段时显示 —，避免误导性的「0人」
            return text == null ? '—' : text + '人';
          },
        },
        {
          title: '总人数',
          dataIndex: 'member_count',
          width: 64,
          customRender({ text }) {
            return text == null ? '—' : text + '人';
          },
        },
      ];

      // 群身份括注（群主 / 管理员）
      function adminTextOf(item) {
        const isOwner = item.owner_id === userStore.getUserInfo.userId;
        const isAdmin = item.admin_flag;
        return isOwner ? '（群主）' : isAdmin ? '（管理员）' : '';
      }

      // 未选择任何项时二次确认（防止误清空已选）
      const confirmVisible = ref(false);

      /**
       * 确定选择（真正回传并关闭）
       */
      function submitResult() {
        getSelectResult((options, values) => {
          emit('getSelectResult', options, values);
          closeModal();
        });
      }

      /**
       * 确定按钮：未选任何项时弹确认，否则直接回传
       */
      function handleOk() {
        if (selectRows.value.length === 0) {
          confirmVisible.value = true;
          return;
        }
        submitResult();
      }

      return {
        handleOk,
        submitResult,
        confirmVisible,
        adminTextOf,
        searchInfo,
        register,
        indexColumnProps,
        visibleChange,
        getBindValue,
        getGroupList,
        formConfig,
        columns,
        rowSelection,
        selectRows,
        handleDeleteSelected,
        reset,
        tableScroll,
        tableRef,
      };
    },
  });
</script>
<style lang="less" scoped>
  /* 右侧「已选」面板：表头高度 38 与左表对齐；列表/空态全部走设计令牌 */
  .sel-head {
    display: flex;
    gap: 8px;
    align-items: center;
    height: 38px;
    padding: 0 2px;
  }

  .sel-head__title {
    font-size: 12px;
    font-weight: 600;
    color: var(--g-text-sub);
  }

  .sel-head__clear {
    margin-left: auto;
    font-size:12px;
  }

  .sel-list {
    overflow-y: auto;
    max-height: 252px;
  }

  .sel-item {
    display: flex;
    gap: 8px;
    align-items: center;
    padding: 6px 8px;
    border-bottom: 1px solid var(--g-row-sep);
    transition: background 0.18s ease;

    &:hover {
      background: var(--g-hover);
    }
  }

  .sel-item__body {
    flex: 1;
    min-width: 0;
  }

  .sel-item__name {
    overflow: hidden;
    font-size: 12.5px;
    color: var(--g-text);
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .sel-item__meta {
    margin-top: 1px;
    font-size: 11px;
    color: var(--g-text-mute);
    font-variant-numeric: tabular-nums;
  }

  .sel-item__del {
    display: inline-flex;
    align-items: center;
    padding: 4px;
    color: var(--g-text-mute);
    cursor: pointer;
    border-radius: 6px;
    transition:
      color 0.18s ease,
      background 0.18s ease;

    &:hover {
      color: var(--g-rose);
      background: var(--g-hover);
    }
  }

  .sel-empty {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    min-height: 252px;
    background: transparent;
    border: 1px dashed var(--g-card-border);
    border-radius: 12px;
  }

  .sel-empty__art {
    width: 28px;
    height: 28px;
    margin-bottom: 10px;
    color: var(--g-text-mute);
    opacity: 0.5;
  }

  .sel-empty__text {
    font-size: 12px;
    color: var(--g-text-mute);
  }
</style>
