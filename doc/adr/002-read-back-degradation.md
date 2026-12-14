# ADR-002: Box 读回降级策略

## 状态

已采纳

## 背景

`box` 图形在 SVG 中序列化为 `<g id="n1" data-kind="box">`。当读回这个 SVG 文件时，可能存在两种情况：
1. `plugin-shape-box` 已加载——应还原为 `BoxShape` 实例。
2. `plugin-shape-box` 未加载——需要一个合理的降级策略。

## 决策

### 未加载插件时：降级为普通 Group

当 `SvgReader` 遇到 `<g data-kind="box">` 但没有注册 `box` 类型的 `ShapeProvider` 时，按普通 `<g>` 元素处理：

- 创建标准 `Group` 实例，内部的 `<rect>` 和 `<text>` 作为普通子元素读入。
- `data-kind="box"` 作为不可识别属性，会在 `SvgReader` 的 warn 输出中报告。
- 用户可以正常查看和编辑这些子元素，只是失去了 box 的复合语义（如 `set fill` 不会自动转发到内部矩形）。

### 已加载插件时：还原 BoxShape

当插件已加载时，`SvgReader` 通过 `PluginRegistry.getShape('box')` 查找到 `BoxShapeProvider`，根据 `data-kind` 属性的值创建 `BoxShape` 实例。读入后需要验证：

- 必须存在 `<id>-rect`（Rect 类型）和 `<id>-label`（TextShape 类型）两个子部件。
- 子部件类型不匹配或缺失时，拒绝整个读入并报错，不产生不完整的 box 对象。
- 重复 id 仍然按全局唯一性约束拒绝整个文件。

### 子部件 id 派生规则

| 部件 | id 格式 | 类型 |
|------|---------|------|
| 矩形 | `<box-id>-rect` | Rect |
| 标签 | `<box-id>-label` | TextShape |

创建 box 时，这三个 id（box 本身、rect、label）都参与全局唯一性检查。任一冲突则整条 `create` 命令失败，不留下任何部件。

## 替代方案

曾考虑在未加载插件时拒绝整个文件（严格模式）。放弃原因：这会导致不同插件配置下 SVG 文件不可互操作，降低了格式的通用性。降级策略保证了"编辑能力下降但不丢数据"。

## 后果

- 任何人都能打开包含 box 的 SVG 文件，只是没有插件时会失去 box 的高级操作。
- 再次保存后 `data-kind="box"` 属性会丢失（因为普通 Group 不写 data-kind），这是可接受的信息损失——用户选择了不加载 box 插件。
- 插件加载时能完整还原 box 的所有语义。
