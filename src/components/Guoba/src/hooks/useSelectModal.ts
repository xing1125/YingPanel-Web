import { inject, reactive, ref, Ref, unref, watch } from 'vue';
import { useMessage } from '/@/hooks/web/useMessage';
import { propTypes } from '/@/utils/propTypes';

export const selectModalProps = {
  // 是否多选
  isRadioSelection: propTypes.bool.def(false),
  // 回传value字段名
  rowKey: propTypes.string.def('id'),
  // 回传文本字段名
  labelKey: propTypes.string.def('name'),
  // 查询参数
  params: propTypes.object.def(() => ({})),
  // 是否显示选择按钮
  showButton: propTypes.bool.def(true),
  // 是否显示右侧选中列表
  showSelected: propTypes.bool.def(false),
  //最大选择数量
  maxSelectCount: propTypes.number.def(0),
  // 弹窗标题
  modalTitle: propTypes.string.def('选择'),
};

export function useSelectModal(getList, props) {
  //接收下拉框选项
  const selectOptions = inject('selectOptions', ref<Array<object>>([]));
  //接收已选择的值
  const selectValues = <object>inject('selectValues', reactive({ value: [], change: false }));
  // 是否正在加载回显
  const loadingEcho = inject<Ref<boolean>>('loadingEcho', ref(false));
  //数据集
  const dataSource = ref<Array<object>>([]);
  //已选择的值
  const checkedKeys = ref<Array<string | number>>([]);
  //选则的行记录
  const selectRows = ref<Array<object>>([]);
  //提示弹窗
  const $message = useMessage();
  // 是否是首次加载回显，只有首次加载，才会显示 loading
  let isFirstLoadEcho = true;

  /**
   * 监听selectValues变化
   */
  watch(
    selectValues,
    () => {
      if (selectValues['change'] == false) {
        let params = {};
        params[props.rowKey] = selectValues['value'].join(',');
        loadingEcho.value = isFirstLoadEcho;
        isFirstLoadEcho = false;
        getDataSource(params, true)
          .then()
          .finally(() => {
            loadingEcho.value = isFirstLoadEcho;
          });
      }
      //设置列表默认选中
      checkedKeys['value'] = selectValues['value'];
    },
    { immediate: true },
  );

  async function onSelectChange(selectedRowKeys: (string | number)[], selectRow) {
    checkedKeys.value = selectedRowKeys;
    // P1-4：超出最大选择数量时截断到前 N 个并提示
    if (props.maxSelectCount && unref(checkedKeys).length > props.maxSelectCount) {
      checkedKeys.value = unref(checkedKeys).slice(0, props.maxSelectCount);
      $message.createMessage.warning(`最多只能选择${props.maxSelectCount}条`);
    }
    //判断全选的问题checkedKeys和selectRows必须一致
    if (props.showSelected && unref(checkedKeys).length !== unref(selectRow).length) {
      // P1-5：先本地合并跨页已选，避免 code 批量查询失败时把 selectRows 清空
      const currentIds = new Set(selectRow.map((r) => r[props.rowKey]));
      // missing = 已勾选但不在当前页的 key（即其它页已选）
      const missing = unref(checkedKeys).filter((k) => !currentIds.has(k));
      // 保留这些跨页已选记录
      const kept = selectRows.value.filter((r) => missing.includes(r[props.rowKey]));
      // 仅当 missing 中存在 selectRows 里完全没有记录的未知 key 时，才走兜底查询
      const unknown = missing.filter((k) => !selectRows.value.some((r) => r[props.rowKey] === k));
      selectRows.value = [...selectRow, ...kept];
      if (unknown.length) {
        try {
          let { records } = await getList({
            code: unknown.join(','),
            pageSize: unknown.length,
          });
          const mergedIds = new Set(selectRows.value.map((r) => r[props.rowKey]));
          selectRows.value = [
            ...selectRows.value,
            ...records.filter((r) => !mergedIds.has(r[props.rowKey])),
          ];
        } catch (e) {
          // 查询失败：保留已本地合并的 selectRows，不清空（仅打印，不阻断交互）
          console.error('[useSelectModal] 批量回查已选项失败，保留本地合并结果', e);
        }
      }
    } else {
      selectRows.value = selectRow;
    }
  }

  /**
   * 选择列配置
   */
  const rowSelection = {
    type: props.isRadioSelection ? 'radio' : 'checkbox',
    columnWidth: 40,
    selectedRowKeys: checkedKeys,
    onChange: onSelectChange,
  };

  /**
   * 序号列配置
   */
  const indexColumnProps = {
    dataIndex: 'index',
    title: '#',
    width: 40,
  };

  /**
   * 加载列表数据集
   * @param params
   * @param flag 是否是默认回显模式加载
   */
  async function getDataSource(params, flag) {
    let { records } = await getList(params);
    dataSource.value = records;
    if (flag) {
      let options = <any[]>[];
      records.forEach((item) => {
        options.push({ label: item[props.labelKey], value: item[props.rowKey] });
      });
      selectOptions.value = options;
    }
  }

  async function initSelectRows() {
    let { records } = await getList({
      code: selectValues['value'].join(','),
      pageSize: selectValues['value'].length,
    });
    checkedKeys['value'] = selectValues['value'];
    selectRows['value'] = records;
  }

  /**
   * 弹出框显示隐藏触发事件
   */
  async function visibleChange(visible) {
    if (visible) {
      //设置列表默认选中
      props.showSelected && initSelectRows();
    }
  }

  /**
   * 确定选择
   */
  function getSelectResult(success) {
    let options = <any[]>[];
    let values = <any[]>[];
    selectRows.value.forEach((item) => {
      options.push({ label: item[props.labelKey], value: item[props.rowKey] });
    });
    checkedKeys.value.forEach((item) => {
      values.push(item);
    });
    selectOptions.value = options;
    if (props.maxSelectCount && values.length > props.maxSelectCount) {
      $message.createMessage.warning(`最多只能选择${props.maxSelectCount}条数据`);
      return false;
    }
    success && success(options, values);
  }

  //删除已选择的信息
  function handleDeleteSelected(record) {
    // 注意：splice 返回的是「被删除元素」组成的数组，直接赋值会把 checkedKeys
    // 清成只剩被删的那一条（等于反向删除）。这里复制后原位删除。
    const keys = [...unref(checkedKeys)];
    const idx = keys.indexOf(record[props.rowKey]);
    if (idx !== -1) {
      keys.splice(idx, 1);
    }
    checkedKeys.value = keys;
    selectRows.value = selectRows.value.filter((item) => item[props.rowKey] !== record[props.rowKey]);
  }

  //清空选择项
  function reset() {
    checkedKeys.value = [];
    selectRows.value = [];
  }

  return [
    {
      onSelectChange,
      getDataSource,
      visibleChange,
      selectOptions,
      selectValues,
      rowSelection,
      indexColumnProps,
      checkedKeys,
      selectRows,
      dataSource,
      getSelectResult,
      handleDeleteSelected,
      reset,
    },
  ];
}
