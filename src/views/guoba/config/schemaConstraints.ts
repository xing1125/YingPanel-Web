import type { FormSchema } from '/@/components/Form';

/**
 * 配置 schema 最小约束（《锅巴底层建议》P2-10）
 *
 * 插件在 guoba.support.js 的 schemas 里可以直接写这几个顶层字段，
 * 由这里统一收敛成 vben 表单能懂的东西——插件作者不用学 vben 的 componentProps：
 *
 *   · required        必填（vben 原生支持，校验文案可用 requiredMessage 覆盖）
 *   · requiredMessage 必填提示文案（配合 required）
 *   · min / max       数值范围 → InputNumber 的 componentProps.min/max；
 *                     字符串长度 → Input 的 maxLength（仅 max）
 *   · unit            单位：Input 类组件渲染成后缀（addonAfter），
 *                     其它组件（如 InputNumber）写进 helpMessage「单位：xx」
 *
 * 只做「收敛」，不做「发明」：插件已经写了 componentProps 的字段一律不覆盖。
 * 未知的顶层字段原样透传，向后兼容。
 */

const INPUT_LIKE = new Set(['Input', 'InputTextArea', 'InputPassword']);

export function normalizeConfigSchemas(schemas: FormSchema[] | undefined): FormSchema[] {
  if (!Array.isArray(schemas)) return [];
  return schemas.map((s) => {
    if (!s || typeof s !== 'object' || !s.component) return s;
    if (s.min == null && s.max == null && s.unit == null && !s.requiredMessage) return s;

    const out: Recordable = { ...s };
    const cp: Recordable = { ...(s.componentProps || {}) };

    if (out.required && out.requiredMessage) {
      out.rules = [{ required: true, message: String(out.requiredMessage), trigger: 'blur' }];
    }
    if (out.min != null && cp.min == null) cp.min = out.min;
    if (out.max != null) {
      if (INPUT_LIKE.has(out.component)) {
        if (cp.maxLength == null) cp.maxLength = out.max;
      } else if (cp.max == null) {
        cp.max = out.max;
      }
    }
    if (out.unit) {
      if (out.component === 'Input') {
        cp.addonAfter = cp.addonAfter ?? String(out.unit);
      } else {
        const tip = `单位：${out.unit}`;
        out.helpMessage = Array.isArray(out.helpMessage)
          ? [...out.helpMessage, tip]
          : [...(out.helpMessage ? [out.helpMessage] : []), tip];
      }
    }
    delete out.min;
    delete out.max;
    delete out.unit;
    delete out.requiredMessage;
    return { ...out, componentProps: cp } as FormSchema;
  });
}
