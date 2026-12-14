# SVG 编辑器 CLI：架构与实现说明

git仓库地址：

https://github.com/vanilla-tiramisu/svg-editor

## 一、VS Code 扩展分析与提交

### 扩展目录结构

```text
vscode-extension/
├── .vscode/
│   ├── launch.json                # F5「Run Extension」调试配置
│   └── tasks.json                 # 启动前自动 npm run compile
├── package.json                   # 扩展清单、激活事件和入口
├── tsconfig.json
├── src/
│   ├── extension.ts               # activate() 注册两个 provider
│   ├── badge/                     # 文件标记
│   ├── test/                      # VS Code 扩展宿主测试
│   └── outline/
│       ├── OutlineNode.ts         # 纯数据结构（范围、名称、子节点）
│       ├── SvgOutlineParser.ts    # 纯解析逻辑：SVG 文本 → OutlineNode 树
│       └── SvgOutlineProvider.ts  # 适配层：OutlineNode → vscode.DocumentSymbol
├── tests/
│   └── SvgOutlineParser.test.cjs  # 4 个验收场景的自动化测试
├── examples/
│   ├── demo.svg、shapes.svg       # 两个演示 SVG
│   └── notes.txt、folder.svg/     # 文件类型检查的反例
└── screenshots/                   # 文件标记、大纲及联合验收截图
```

### 安装与启动

```bash
cd vscode-extension
npm ci
npm run compile        # 编译到 out/，检查是否有类型错误
```

在 VSCode 中打开本扩展目录（**必须打开 `vscode-extension/` 而不是仓库根目录**，否则找不到 `.vscode/launch.json`），按 `F5` 选择「Run Extension」启动「扩展开发宿主」；首次运行需允许信任工作区。`preLaunchTask` 会自动执行一次编译。

开发宿主窗口会自动打开 `examples/`。此时 Explorer 中 `demo.svg`、`shapes.svg` 都有 `[]`，普通文本文件和名为 `folder.svg` 的目录均没有标记。如果隐藏了 Badge，请启用 **Explorer: Decorations Badges**。接着以文本方式打开 `demo.svg`，展开 Explorer 底部的 **Outline**，点击 `rect#start` 定位到第 4 行。

> 注意：请勿在开发宿主里 `Open Folder` 打开 `vscode-extension/` 本身——该目录已在主窗口打开，VSCode 的窗口复用机制会把焦点切回主窗口，宿主窗口仍是空白。若确实需要完整工程树，改为打开 `examples/` 这类未被占用的路径，或用 `File > Open File…` 直接打开单个 SVG。
>
> 另：`launch.json` 带 `--disable-extensions`，开发宿主中其他扩展不启用，确保大纲与文件标记只由本扩展产生，不受第三方 XML / SVG 扩展干扰。

> 说明：VSCode 内置的 XML 语言支持只提供着色 / 折叠，**不提供大纲符号**，因此 `.svg` 的 Outline 仅由本扩展填充。若本机另装了第三方 XML 扩展（如 `redhat.vscode-xml`），它的大纲会与本扩展的结果合并显示。

### VS Code 与扩展的职责

扩展的 `package.json` 声明入口和激活事件。`onStartupFinished` 使用户可以在打开 SVG 编辑器前看到 Explorer 标记。VS Code 调用 `activate(context)`，同一个入口分别通过 `registerFileDecorationProvider` 和 `registerDocumentSymbolProvider` 注册两个 provider，并将返回的注销对象放入 `context.subscriptions`。

| 功能 | VS Code 的职责 | 扩展的职责 |
| --- | --- | --- |
| Explorer 标记 | 为可见条目请求装饰，把 Badge 和提示组合到现有标签上 | 根据 URI 后缀和 `workspace.fs.stat` 返回的文件类型决定是否提供 `[]`。装饰只附加到该文件，文件名和内容保持原样。 |
| Outline | 为打开的 SVG 文本请求文档符号，编辑后重新请求，渲染树并按 `selectionRange` 定位 | 用 `saxes` 从当前文本提取标签名、id、父子关系和源码范围，再把 `OutlineNode` 转成 `DocumentSymbol`。不完整 XML 返回空树。 |

Badge 通过 `activate()` 动态注册。扩展清单负责声明激活时机。参见 [VS Code 文件装饰 API](https://code.visualstudio.com/api/references/vscode-api#FileDecorationProvider) 和 [激活事件](https://code.visualstudio.com/api/references/activation-events#onStartupFinished)。

### 文件装饰与设计模式

| 模式 | 对应关系与调用差别 |
| --- | --- |
| Decorator（装饰器） | 经典装饰器与组件实现同一接口，持有组件引用，并在委托调用前后增加行为。这里也保留原有标签并叠加显示信息，具体组合由 VS Code 完成。宿主持有 provider，请求 `FileDecoration` 数据，再渲染原有标签与 Badge。 |
| Adapter（适配器） | 经典对象适配器实现目标接口，持有一个接口不同的既有对象，并转换后委托调用。这里的宿主契约是 `FileDecorationProvider`，`SvgFileDecorationProvider` 将 URI 和文件类型判断转换为宿主可消费的 `FileDecoration`。它调用公开的 `workspace.fs.stat` 查询类型，直接实现该规则。相较之下，Outline 的 `SvgOutlineProvider` 持有解析器，将 `OutlineNode` 显式转换成宿主要求的 `DocumentSymbol`。 |

### Phase 1 代码复用性评估（A.3 分工 B 负责部分）

对 Phase 1 的三类代码逐一评估能否用于 VSCode 扩展：

#### 1. 解析代码（`src/io/SvgReader.ts`）——不可直接复用

`SvgReader` 把 SVG 文本解析成严格的领域模型（`Shape` 树），但它有三点与大纲需求冲突：

- **目标不同**：它服务于"编辑后能无损存回"，会跳过未知元素、警告不支持的属性、拒绝非默认 `viewBox`、自动补 id；而大纲要求忠实展示所有元素（含未知元素、无 id 元素），不能过滤或补全。复用它会导致大纲与源码不一致。
- **IO 耦合**：它从文件路径 `fs.readFileSync` 读取并返回错误字符串；大纲拿到的是 `vscode.TextDocument` 的文本内容，没有文件路径 IO。
- **无位置信息**：它只构建图形对象，不保留每个元素在源码中的行列位置；而大纲的核心需求就是"点击节点定位源码"。

**实际做法**：复用其底层技术选择——仓库已依赖的 `saxes` 解析器（Phase 1 用它做严格校验），但重新实现一套面向大纲的轻量解析（`SvgOutlineParser`），只提取标签名、id 和位置，不做领域建模与校验。

#### 2. 模型代码（`src/model/*`）——不可复用

`Shape` / `Group` / `Rect` 等是封装了几何属性与编辑行为的领域模型，字段私有、带 `move`/`scale`/`validate` 等方法。大纲只需要"名称 + 层级 + 位置"三样东西，套用这套模型会带来大量无关状态（fill、坐标、撤销相关），且它同样不记录源码位置。**实际做法**：另定义极简的 `OutlineNode`（见 `vscode-extension/src/outline/OutlineNode.ts`）。

#### 3. 遍历代码（`SvgDocument.orderedShapes()` / `allDescendants()` / `buildTree()`）——思路可借鉴，代码不可复用

`allDescendants()` 与 `buildTree()` 的递归深度优先遍历思路与大纲一致，可借鉴。但它们绑定在 `Shape`/`Group` 类型上、产出的是缩进文本树（`treeLabel()` 字符串），而大纲需要产出 `OutlineNode` 树并携带范围信息。因此**算法思路复用、代码不复用**：在 `SvgOutlineParser` 中通过 `stack` 在 `opentagstart`/`closetag` 事件里即时建树，等价于一次深度优先遍历，但未调用任何 Phase 1 的类。

#### 结论

Phase 1 中真正复用的只有**依赖库 `saxes`（位置事件）**和**递归遍历的设计思路**；解析、模型、遍历三类源码均因"目标、IO 形态、位置信息"差异而不适合直接搬进 VSCode 扩展。这也说明 Phase 1 的模型层与 IO 层耦合较紧，若一开始就为解析保留"仅产出语法树 + 位置"的独立层，此处复用会更充分。

### 验收截图

| 截图 | 验收效果 |
|---|---|
| [文件标记](../vscode-extension/screenshots/svg-badge.png) | 打开 SVG 编辑器前，只有两个 SVG 文件有 `[]` |
| [Badge 和 Outline 同屏](../vscode-extension/screenshots/badge-and-outline.png) | 两个功能在同一个宿主运行，点击 `rect#start` 定位到第 4 行 |
| [大纲层级](../vscode-extension/screenshots/outline-tree.png)、[点击定位](../vscode-extension/screenshots/locate-on-click.png) | `svg` → `g#flow` → `rect#start`，选区落在 `rect` 标签名上 |
| [编辑刷新](../vscode-extension/screenshots/edit-refresh.png)、[不完整 XML](../vscode-extension/screenshots/broken-xml.png) | 修改源码后大纲更新，XML 不完整时大纲清空 |

### 运行测试

```bash
cd vscode-extension
npm test
```

测试覆盖 4 个验收场景（见 `vscode-extension/tests/SvgOutlineParser.test.cjs`）：

| 场景 | 断言 |
|---|---|
| 1 嵌套分组 | `<g id="flow">` 含 rect/text 时，根节点树层级与源码一致，且 selectionRange 精确落在标签名 |
| 2 无 id 元素 | 无 id 显示标签名，有 id 显示 `标签名#id`，顺序一致 |
| 3 编辑后更新 | 追加 `<circle>` 后重新解析，大纲节点数增加、新节点出现 |
| 4 不完整 XML | 5 种畸形输入（未闭合标签、截断、空文本、非 XML）均返回空树且不抛异常 |

在 `vscode-extension/` 目录编译后，以下 PowerShell 命令可启动独立的扩展宿主测试：

```powershell
npm.cmd run compile
$testProfile = Join-Path $env:TEMP ("svg-extension-test-" + [guid]::NewGuid())
code --user-data-dir="$testProfile" --disable-extensions --disable-workspace-trust --extensionDevelopmentPath="$PWD" --extensionTestsPath="$PWD/out/test/extensionHost.js" "$PWD/examples"
```

### 实现要点

- **解析位置来源**：使用仓库已依赖的 `saxes` 流式解析器。实测其 `opentagstart` 事件的 `line`/`column` 停在标签名结束符之后一位，据此反推标签名 `[start, end)`；`closetag` 停在 `>` 之后，作为元素 range 终点。行列均为 0 基，与 VSCode `Position` 一致。
- **点击定位**：`DocumentSymbol.range` 覆盖整个元素，`selectionRange` 覆盖标签名；VSCode 依据 `selectionRange` 定位。
- **编辑自动更新**：`DocumentSymbolProvider` 由 VSCode 在文档变化时自动重新调用，`provideDocumentSymbols` 每次基于当前文本重新解析，无需手动监听变更。
- **容错**：`saxes` 在 XML 不完整时触发 `error` 事件而非抛异常；解析器捕获后置空大纲。未闭合元素残留于栈时同样返回空树，扩展不会崩溃。

### 与分工 A 的集成

A 负责的 SVG 文件标记（`FileDecorationProvider`）在同一扩展工程的 `activate()` 中另行注册，两个 provider 共用 `package.json` 与 `src/extension.ts` 入口。集成后打开 SVG 文件应同时看到：`[]` 文件标记 + Outline 大纲。

### 联合核验

- 代码复核检查了注册作用域、生命周期和选区转换。原有 Outline 的文档选择器继续匹配 SVG，本次补充 `onStartupFinished` 支持 Explorer 先于编辑器显示 Badge，两个注册随扩展一起释放。
- AI 协作复核时，用 VS Code API 核实 Badge 的注册位置，并用真实的 `folder.svg` 目录纠正仅用扩展名判断文件类型的做法。
- [扩展源码](../vscode-extension/src/extension.ts)、[示例 SVG](../vscode-extension/examples/demo.svg)、[第二个示例](../vscode-extension/examples/shapes.svg)。

## 二、Phase 2：插件式重构

### 1. 扩展点清单

框架在四个位置对外开放扩展，每个位置在内核一侧是一个接口：

#### 1.1 ShapeProvider

| 项目 | 说明 |
|------|------|
| 接口名 | `ShapeProvider`（`src/core/ShapeProvider.ts`） |
| 职责 | 提供一种图形类型的创建能力 |
| 内核调用位置 | `ShapeFactory.create()` / `ShapeFactory.createFromArgs()`（`src/model/ShapeFactory.ts`） |
| 已有实现 | 6 个内置提供者（`src/builtin/shapes.ts`）：RectProvider、CircleProvider、EllipseProvider、LineProvider、TextProvider、GroupProvider；1 个插件提供者：BoxShapeProvider（`plugins/plugin-shape-box/index.ts`） |
| 禁用时行为 | 内置六种图形正常可用；`create box` 返回 `error: unknown shape type: box` |
| 违反契约时 | `create()` / `createFromArgs()` 抛出异常时，`CreateCommand` 捕获并返回错误信息；重复注册同一 `type` 时抛出 `duplicate registration: shapes/<type>` |

#### 1.2 CommandPlugin

| 项目 | 说明 |
|------|------|
| 接口名 | `CommandPlugin`（`src/core/CommandPlugin.ts`） |
| 职责 | 提供一条可执行的命令 |
| 内核调用位置 | `Editor.dispatch()` 的 default 分支（`src/app/Editor.ts`） |
| 已有实现 | StatsCommand（`plugins/plugin-command-stats/index.ts`）、DirCommand（`plugins/plugin-command-dir/index.ts`） |
| 禁用时行为 | `stats` / `dir` 返回 `error: unknown command: <name>`；内置命令不受影响 |
| 违反契约时 | `execute()` 抛出异常时 `Editor` 捕获并返回 `error: <message>`；重复注册同一 `name` 时抛出 `duplicate registration: commands/<name>` |

#### 1.3 TreeDecorator

| 项目 | 说明 |
|------|------|
| 接口名 | `TreeDecorator`（`src/core/TreeDecorator.ts`） |
| 职责 | 为结构树每行行尾追加标签 |
| 内核调用位置 | `Editor.decorateLabel()`（`src/app/Editor.ts`），在 `treeString()` 构建树结构时逐节点调用 |
| 已有实现 | ModifiedStarDecorator（`plugins/plugin-tree-star/index.ts`）、BoxTypeDecorator（`plugins/plugin-shape-box/index.ts`） |
| 禁用时行为 | `tree` 输出不含额外标签，与 Phase 1 基线逐字节一致 |
| 违反契约时 | `decorate()` 抛出异常时该标签被跳过（不中断树渲染）；重复注册同一 `name` 时抛出 `duplicate registration: decorators/<name>` |

#### 1.4 AttributeHandler

| 项目 | 说明 |
|------|------|
| 接口名 | `AttributeHandler`（`src/core/AttributeHandler.ts`） |
| 职责 | 为特定图形的特定属性定义领域语义 |
| 内核调用位置 | `Editor.handleSet()`（`src/app/Editor.ts`），在执行 `set` 命令时按注册顺序查询 |
| 已有实现 | BoxFillHandler、BoxLabelHandler（`plugins/plugin-shape-box/index.ts`） |
| 禁用时行为 | `set` 回退到 Phase 1 原有白名单处理；未定义属性报 `error: unknown attribute: <attr>` |
| 违反契约时 | `apply()` 抛出异常时 `AttributeSetCommand` 通过快照回滚文档状态；重复注册同一 `name` 时抛出 `duplicate registration: attributes/<name>` |

### 2. 两种装配方式

#### 2.1 方式 A：代码装配

在 `src/index-with-plugins.ts` 中直接导入并激活插件：

```ts
const registry = createDefaultRegistry();
const ctx = { registry };
boxPlugin.activate(ctx);
statsPlugin.activate(ctx);
dirPlugin.activate(ctx);
starPlugin.activate(ctx);
const editor = new Editor(registry);
```

启动命令：`node -r ts-node/register src/index-with-plugins.ts`

新增插件只需在此文件添加 import 和 activate 调用，不修改内核。

#### 2.2 方式 B：配置装配

在 `plugins.config.json` 中声明插件列表：

```json
{
  "plugins": [
    { "module": "./plugins/plugin-shape-box" },
    { "module": "./plugins/plugin-command-stats" },
    { "module": "./plugins/plugin-command-dir" },
    { "module": "./plugins/plugin-tree-star" }
  ]
}
```

启动命令：`node -r ts-node/register src/index-config.ts --config plugins.config.json`

加载器（`src/loader/PluginLoader.ts`）根据配置文件动态 `require()` 模块，不硬编码任何插件名。新增插件只需添加插件目录和修改配置文件，运行代码一行不改。

#### 2.3 配置文件格式

```json
{
  "plugins": [
    {
      "module": "./relative/path 或 @scope/package-name",
      "options": { "key": "value" },
      "enabled": true
    }
  ]
}
```

| 字段 | 类型 | 说明 |
|------|------|------|
| `module` | string | 相对路径（以配置文件目录为基准）或包名 |
| `options` | object? | 传递给 `PluginContext.options` |
| `enabled` | boolean? | 默认 true；设为 false 则跳过 |

#### 2.4 加载器错误处理

| 失败情况 | 输出 |
|----------|------|
| 模块找不到 | `error: plugin not found: <module>` |
| 没有默认导出 | `error: plugin has no default export: <module>` |
| `contributes` 声明与实际注册不一致 | `error: plugin manifest mismatch: <name> (declared: …, registered: …)` |
| `activate` 抛错 | `error: plugin failed to activate: <name> (<reason>)` |
| 重复注册 | `error: plugin failed to activate: <name> (duplicate registration: <category>/<name>)` |
| 配置语法/结构不合法 | `error: invalid plugin config` |

所有失败情况下，已成功加载的插件保留，失败插件的注册被回滚，主程序继续启动。

### 3. `dir` 命令的适配器模式

#### 3.1 接口与类的职责

| 角色 | 类/接口 | 职责 |
|------|---------|------|
| Target | `DirectoryAdapter`（`plugins/plugin-command-dir/index.ts`） | 定义目录列表查询接口：`list(dirPath: string): DirectoryEntry[]` |
| Adaptee | Node.js `fs.readdirSync` / `fs.statSync` | 操作系统文件系统 API |
| Adapter | `NodeDirectoryAdapter`（`plugins/plugin-command-dir/DirectoryAdapter.ts`） | 将 `fs` API 适配为 `DirectoryAdapter` 接口 |
| Client | `DirCommand` | 通过 `DirectoryAdapter` 接口访问文件系统，不直接依赖 `fs` |

#### 3.2 与经典适配器模式的对应

- **Target**：`DirectoryAdapter` 接口定义了 `DirCommand` 需要的操作。
- **Adapter**：`NodeDirectoryAdapter` 实现 `DirectoryAdapter`，内部调用 Node.js `fs` API。
- **Client**：`DirCommand` 构造函数接收 `DirectoryAdapter`，只通过接口调用。

这使得测试可以传入 mock adapter 而无需触碰真实文件系统，同时真实运行时通过 `NodeDirectoryAdapter` 访问 OS 文件系统。适配器通过 `PluginContext.options.adapter` 注入，默认使用 `NodeDirectoryAdapter`。

### 4. Phase 2 模块依赖图

#### Phase 1（重构前）

```plantuml
@startuml
title SVG Editor CLI - Phase 1
skinparam componentStyle rectangle

component "src/index.ts" as Entry
package "app" {
  component Repl
  component Editor
}
package "parser" {
  component CommandParser
}
package "command" {
  component "Command / concrete commands" as Commands
  component CommandHistory
}
package "model" {
  component "Shape / leaf shapes / Group" as Shapes
  component SvgDocument
  component ShapeFactory
}
package "io" {
  component SvgReader
  component SvgSerializer
}
component "Node.js readline / stdio" as Terminal
component "Node.js fs / crypto" as FileSystem
component "saxes / @xmldom/xmldom" as XML

Entry --> Repl
Repl --> Editor
Repl --> Terminal
Editor --> CommandParser
Editor --> Commands
Editor --> CommandHistory
Editor --> Shapes
Editor --> ShapeFactory
Editor --> SvgDocument
Editor --> SvgReader
Editor --> SvgSerializer
CommandHistory --> Commands : Command interface
Commands --> Shapes
Commands --> SvgDocument
SvgReader --> Shapes
SvgReader --> ShapeFactory
SvgReader --> SvgDocument
SvgReader --> FileSystem
SvgReader --> XML
SvgSerializer --> SvgDocument
SvgSerializer --> FileSystem
SvgDocument --> Shapes
ShapeFactory --> Shapes
@enduml
```

![Phase 1 模块依赖图](./architecture.svg)

#### Phase 2（重构后）

```plantuml
@startuml
title SVG Editor CLI - Phase 2
skinparam componentStyle rectangle

component "src/index-with-plugins.ts\n(代码装配)" as CodeEntry
component "src/index-config.ts\n(配置装配)" as ConfigEntry

package "core (扩展点接口)" {
  component PluginRegistry
  component "ShapeProvider\nCommandPlugin\nTreeDecorator\nAttributeHandler" as ExtPoints
  component "PluginContext\nPlugin" as PluginCtx
}

package "app" {
  component Repl
  component Editor
}

package "command" {
  component "Command / concrete commands" as Commands
  component AttributeSetCommand
  component CommandHistory
}

package "model" {
  component "Shape / leaf shapes / Group" as Shapes
  component SvgDocument
  component ShapeFactory
}

package "io" {
  component SvgReader
  component SvgSerializer
}

package "builtin" {
  component "shapes.ts\n(6 内置 ShapeProvider)" as BuiltinShapes
}

package "assembly" {
  component "assembly.ts" as Assembly
  component "loader/PluginLoader.ts" as Loader
}

package "plugins" {
  component "plugin-shape-box" as BoxPlugin
  component "plugin-command-stats" as StatsPlugin
  component "plugin-command-dir" as DirPlugin
  component "plugin-tree-star" as StarPlugin
}

CodeEntry --> Assembly
CodeEntry ..> BoxPlugin : import
CodeEntry ..> StatsPlugin : import
CodeEntry ..> DirPlugin : import
CodeEntry ..> StarPlugin : import
ConfigEntry --> Assembly
ConfigEntry --> Loader

Loader --> PluginRegistry
Assembly --> PluginRegistry
Assembly --> BuiltinShapes
BuiltinShapes --> ExtPoints

Repl --> Editor
Editor --> PluginRegistry
Editor --> Commands
Editor --> AttributeSetCommand
Editor --> CommandHistory
Editor --> Shapes
Editor --> ShapeFactory
Editor --> SvgDocument
Editor --> SvgReader
Editor --> SvgSerializer

ShapeFactory --> PluginRegistry
Commands --> Shapes
Commands --> SvgDocument
AttributeSetCommand --> Shapes
SvgReader --> ShapeFactory
SvgReader --> SvgDocument

BoxPlugin ..> ExtPoints : implements
StatsPlugin ..> ExtPoints : implements
DirPlugin ..> ExtPoints : implements
StarPlugin ..> ExtPoints : implements
@enduml
```

### 5. ADR 索引

| ADR | 主题 | 文件 |
|-----|------|------|
| ADR-001 | AttributeHandler 扩展点契约 | `doc/adr/001-attribute-handler-contract.md` |
| ADR-002 | Box 读回降级策略 | `doc/adr/002-read-back-degradation.md` |
| ADR-003 | Dirty 语义与祖先传播 | `doc/adr/003-dirty-semantics.md` |

### 6. 测试

| 测试文件 | 覆盖范围 | 用例数 |
|----------|----------|--------|
| `tests/Editor.test.cjs` | Phase 1 全部功能回归 | 84 |
| `tests/Plugin.test.cjs` | 插件功能、加载器错误路径、双装配一致性、读回 | 37 |

**Phase 2 新增测试涵盖：**

- Box 创建、属性、结构保护、undo/redo（7 个）
- Stats / Dir 命令：混合场景、空目录、隐藏项、适配器替身、读取失败（8 个）
- Modified-star 状态机：首次标记、保存清除、undo 回到保存点（3 个）
- 加载器四条错误路径、重复注册、回滚、清单不一致、enabled:false（8 个）
- AttributeHandler 错误回滚：模拟 handler 在 apply 中途抛错，验证文档和 undo 历史不变（1 个）
- Dir 不影响 undo/redo 历史（1 个）
- Phase 1 tree 基线一致性：无装饰器时输出逐字节不变（1 个）
- 双装配一致性：代码 vs 配置产出相同输出（1 个）
- 转录回放一致性：cli-box.txt、cli-commands.txt 双装配逐字节比较（2 个）
- Phase 1 基线转录：无插件回放全部 Phase 1 命令无错误（1 个）
- Box 读回：插件加载时还原 BoxShape、无插件时降级为 Group、缺失子部件拒绝（3 个）

**转录文件**（`doc/transcript/`）：

| 文件 | 用途 |
|------|------|
| `cli-1.txt` | Phase 1 基线会话（基础图形、编辑、undo/redo、tree） |
| `cli-box.txt` | Box 会话（创建、属性、tree 标签、stats） |
| `cli-commands.txt` | 新增命令会话（stats、tree、help） |

运行全部测试：

```bash
node --test --require ts-node/register tests/Editor.test.cjs tests/Plugin.test.cjs
```

### 7. 指标

指标脚本位于 `docs/metrics/`，从 git 历史生成，不手填：

- `docs/metrics/file-list.sh`：文件清单与行数，按内核/装配/插件分类
- `docs/metrics/complexity.sh`：圈复杂度近似增量（对比 `final` 与当前）
