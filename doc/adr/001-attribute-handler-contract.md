# ADR-001: AttributeHandler 扩展点契约

## 状态

已采纳

## 背景

Phase 2 引入了 `AttributeHandler` 扩展点，允许插件为特定图形定义属性的领域语义。例如 `box` 插件需要将 `set n1 fill red` 转发到内部矩形子部件，将 `set n1 label "X"` 转发到内部文本子部件。需要明确：处理器如何获取目标图形、多处理器冲突时如何处理、以及如何保证一次 `set` 是一个 undo 单元。

## 决策

### 1. 接口设计

```ts
interface AttributeHandler {
  readonly name: string;
  handles(doc: SvgDocument, shapeId: string, attr: string): boolean;
  apply(doc: SvgDocument, shapeId: string, attr: string, value: string): void;
}
```

- `handles()` 通过 `doc.findById(shapeId)` 获取目标图形，使用 `instanceof` 判断类型。此方法**不得修改文档状态**。
- `apply()` 通过图形对象的公开方法（`setAttribute`、子部件访问器等）完成修改，不直接操作私有字段。

### 2. 多处理器冲突策略：首个命中

按注册顺序遍历所有 `AttributeHandler`，第一个 `handles()` 返回 `true` 的处理器独占执行权。不支持多处理器组合执行——因为组合修改的语义难以定义，且增加了回滚复杂性。

如果没有处理器命中，回退到 Phase 1 原有的属性白名单处理。

### 3. 一次 set 是一个 undo 单元

引入 `AttributeSetCommand`，在 `execute()` 前对整个目标图形子树做几何快照（`saveGeometry()`），处理器执行后保存修改后的快照。`undo()` 恢复执行前快照，`redo()` 恢复执行后快照。

这种基于快照的方式确保即使处理器修改了多个子部件（如 `box` 的 `fill` 修改内部 `rect`），单次 `undo` 也能整体恢复。

### 4. 失败回滚

如果处理器在 `apply()` 过程中抛出异常（例如部分修改后出错），`AttributeSetCommand` 在 catch 块中恢复执行前的快照，保证文档回到命令执行前的状态。该命令不进入 undo 栈。

## 后果

- 插件只需实现 `handles()` + `apply()` 两个方法即可接入属性处理。
- 内核的 `set` 命令不需要为每种图形添加特殊分支。
- 快照方式有性能开销（深拷贝整个子树几何），但对于交互式 CLI 编辑器，这个开销可以忽略。
- 首个命中策略意味着注册顺序可能影响行为——通过 `contributes` 声明和文档来保证插件注册的可预测性。
