# dsh-compaction-tuner

[English](README.en.md) | 中文

给 DeepSeek Harness（DSH）的**上下文自动压缩**做一个设置页插件：用**百分比**填写「何时触发自动压缩」和「压缩后保留多少原文」，并勾选要生效的预设（可多选）；还可以给指定模型填**固定触发 token 数**。

## 功能

- **触发阈值（%）**：上下文用到模型窗口的这个比例时自动压缩（插件默认 80；DSH 0.4 原生默认 90；可填 30–95）。
- **保留比例（%）**：压缩后原样保留的尾部比例（默认 16，可填 4–40；必须小于触发阈值）。DSH 0.4.0-alpha.1+ 写入 `retainTail: true`（新版引擎只有在这个形式下才让 `retainRatio` 生效）；DSH 0.3.x 不写 `retainTail`（老引擎不认这个键，`retainRatio` 默认就生效）。
- **生效预设**：从预设列表里勾选，可多选；点「全选」一次选中全部预设。**默认只勾选 `standard`（标准模式）**。
- **按模型固定触发（token）**：给指定模型（provider + model）填固定的触发 token 数（例如 1M 窗口的模型填 512000，到 ~512k 就压），每个模型可另填自己的保留百分比（留空沿用全局）。表里没有的模型继续走全局百分比。
- **状态反馈**：设置页会显示宿主的解析结果——每条规则是「已生效：约 X token 触发」「受引擎上限限制：实际约 X token 触发」还是「未生效：原因」；全局百分比不合法或规则表损坏时也会明确提示，不再静默。
- **列表自动刷新**：模型目录、预设列表会在 provider/模型/凭据/设置变化或连接重置后自动刷新；读取失败时页面上有「重试」按钮。
- 保存后，插件把值写入所选预设里 `compaction-basic` 的 `thresholdRatio` / `retainRatio` / `retainTail: true` / `modelPolicies`；其它键与 `!!js` 表达式原样保留。

固定 token 的换算：`thresholdRatio = (tokens + 0.5) / 模型窗口`（这样 `floor(W × ratio)` 精确等于你填的 token 数）；窗口由 `ctx.llm.resolveModelInfo(provider, model)` 读取（结果有缓存，见“工作原理”）。如果填的 token 超过引擎上限，实际触发点会被钳制：DSH 0.4+ 为 `min(tokens, W − headroomTokens)`（默认 `headroomTokens = 32768`，不再扣输出预留）；DSH 0.3.x 为 `min(tokens, W − 输出预留 − 65536)`。设置页会显示实际触发点。

## 与同类插件的区别

社区里已有若干压缩阈值插件（如 `Lixxcn/dsh-compaction-ratio`、`theTd/dsh-compaction-thresholds`、`xlcg10086/dsh-compact-threshold`、`zveryga5/dsh-compaction-slider`、`saul-dsh/dsh-compaction-control`、`ElioFanyu/dsh-compaction-control`、`JiewiW/dsh-compaction-settings`）。本插件的侧重：

- 全局触发/保留百分比之外，可**按 provider + model 固定触发 token**，未列出的模型沿用全局百分比；
- **多预设勾选**（标准/对话/PTC/极简/创造等）；
- 设置页显示每条规则的**实际状态**（已生效、受上限限制并给出实际上限、未生效或暂未生效及原因）；
- 边界处理：模型解析失败保留已写入的 policy，清理与 `retainRatio` 冲突的 `retainTokens`，损坏的规则表不会被当成空表而删除配置，停用/未激活预设不会刷日志。

## 安装

支持 DSH `>=0.3.0-rc.1`（不设版本上限）；插件运行时识别 DSH 版本并自动适配：0.3.x 用老配置键/老触发公式，0.4.0-alpha.1+ 用 `retainTail`/新公式。已在 `0.4.0-rc.1` 上实测；0.3 侧按 `0.3.0-rc.5` 发布包核对过键集与默认值。

从 npm 安装（推荐）：

```shell
dsh plugin --profile web add dsh-compaction-tuner
```

从 GitHub 安装：

```shell
dsh plugin --profile web add github:ly1311320101/dsh-compaction-tuner
```

从本地 / 离线包安装：

```shell
# 1) 把 tgz 和/或整个文件夹拷到设备上任意位置，例如 /Download
dsh plugin --profile web add /path/to/dsh-compaction-tuner-0.5.0.tgz
# 也可以安装解压后的源码目录：
dsh plugin --profile web add /path/to/dsh-compaction-tuner
# 2) 重启 DSH（或下次启动）生效
```

用 npm 安装的插件会在详情页显示「版本」区块（检查更新 / 已是最新版本），以后可直接在页面里更新。

安装成功后，打开 **设置 → 压缩阈值**（也在 侧栏 → 插件 → 压缩阈值 里有同一页）即可设置；改完点「保存」。

## 使用

1. **触发阈值**、**保留比例**：填数字（百分号不用写）。
2. **生效预设**：勾选一个或多个；至少保留一个。界面会列出设备上的全部预设（标准/对话/PTC/极简/创造……），加载失败的预设会标注且不可选。
3. **按模型固定触发**：模型列表按 provider 分组**全部显示**，逐个勾选要固定触发的模型；勾上后该行下面直接出现「触发 token」「保留（%）」输入框。模型目录里没有的可用下方「手动添加上面列表里没有的模型」添加。没勾的模型继续走全局百分比；勾了但没填触发 token 的暂不生效。
4. 点底部 **保存**：插件宿主每 **1.5 秒**对账一次，把值写入所选预设的 `compaction-basic` 配置；设置页每 **2.5 秒**读取一次宿主状态（保存后最慢约 4 秒看到最新状态）。每条固定规则下方会显示宿主解析后的状态（已生效 / 受上限限制 / 未生效 / 暂未生效）。
5. **生效时机**：改动作用于**之后新建或重新加载**的会话——新开的会话、DSH 重启后恢复的旧会话都会用新配置。当前进程里仍加载着的会话（其智能体已绑定到旧版预设组合）继续沿用旧配置，直到 DSH 重启或该会话被卸载重载；它派生的子智能体也跟随父会话所用的旧版预设。

换算：DSH 0.3.x 触发线 ≈ `min(窗口 × 阈值%, 窗口 − 输出预留 − 65536)`；DSH 0.4.0-alpha.1+ 触发线 ≈ `min(窗口 × 阈值%, 窗口 − 32768)`（输出预留不再降低触发线）。两种版本保留尾都 ≈ `(窗口 − 输出预留) × 保留%`。按插件默认 **80/16**（0.4、1M 窗口、未单独设输出预留时）：触发线约 **838,860** token，压完保留约 **167,772** token 原文 + 摘要；固定规则示例：1M 窗口填 512000 → 约 512k 触发。实际保留量会因模型预留输出不同而略小。

## 工作原理（简述）

- 浏览器不能直接写 agent-preset 行（其 Config 无 volatile 字段），所以插件用两跳：设置页写自己的 volatile 命名空间 → 宿主用 `ctx.configEditor.edit()` 投影到预设行。
- 投影走 1.5 秒定时对账（settings 保存发生在自己的 HMR 事务里，从该事务里发起的 `configEditor.edit()` 会被 HMR 重入保护拒绝）；设置页另有 2.5 秒一次的状态轮询（只读宿主状态接口，不写配置）。
- 模型窗口解析结果按「规则表 + 全局保留比例」缓存：正常情况下复用 60 秒；存在未解析规则（适配器未就绪/无窗口）时 10 秒重试；规则或全局保留比例改变、收到模型/适配器/设置文档变化事件时立即失效缓存。
- 写入前按 `compaction-basic` 规则校验：`0 < retainRatio < thresholdRatio ≤ 1`，并按引擎算法核对容量上限。固定规则里如果保留比例 ≥ 触发比例或 tokens ≥ 窗口，该条记为「未生效」并日志提示一次，其余规则照常生效；如果模型读取失败或暂时没有窗口，该条记为「暂未生效」并**保留之前已写入的 policy**（不会被误删），恢复后自动继续生效。
- 固定规则通过 `ctx.llm.resolveModelInfo()` 读取当前模型窗口，所以用 `dsh-context-length` 之类的插件改了窗口后，会在收到模型/适配器/设置文档变化事件时（或最多约 60 秒后）按新窗口重新换算；若新窗口小于该模型的固定 token，规则会显示「暂未生效」，需要调整 token 或窗口。

## 已知限制

- 每个被管理的预设会在 profile patch 里留下一份完整声明（patch 语义是整段替换），DSH 升级更新随附预设的插件列表后，已有覆盖声明仍会使用旧列表；此时需要删除该预设的覆盖块（`- id: preset-xxx`）并重启，让随附定义重新生效，插件会在下一次对账时按新列表重写。
- `modelPolicies` 字段由本插件管理：保存时按规则表重建（表为空则删除），预置里不在规则表中的手写 policy 会被替换；匹配同一模型的 policy 上的额外键（如它自己的 `headroomTokens`、`summarizationModel`）会保留，只有触发与保留相关的键由本插件更新。`compaction-basic` 顶层的 `headroomTokens` 等其它键不动。
- 写入 `retainRatio` 时会移除同一行的 `retainTokens`。DSH 0.4.0-alpha.1+ 还会设置 `retainTail: true`（0.4 起 `retainRatio` 只有在 `retainTail: true` 时才生效；没有它，引擎默认改为在检查点里引用近期对话、按 `quoteRatio`/`quoteTokens` 限制引用大小），并移除已从引擎删除的 `compactionRetries`。DSH 0.3.x 不写 `retainTail`（老引擎会以 unknown key 拒绝）、保留 `compactionRetries`。本插件不管理 `quoteRatio` / `quoteTokens`。
- 触发线受引擎上限钳制：DSH 0.4+ `min(W × ratio, W − 32768)`；DSH 0.3.x `min(W × ratio, W − 输出预留 − 65536)`。
- **从 0.4.1 升级到 0.5.1 / DSH 0.4**：若之前用 0.4.1 写过预设覆盖块，DSH 0.4 的随附预设新增了 `progress-updates`、`tool-subagent` 等行而旧覆盖块里没有这些行。删除 profile `cordis.patch.yml` 里 `- id: preset-xxx` 的覆盖块后**重启 DSH**，让 0.4 随附预设生效；新版插件会在下一次对账（约 1.5 秒）自动按当前 DSH 引擎重写（保留你的百分比设置）。DSH 0.3 用户请用 0.5.1+：0.5.0 只写 0.4 键，会在 0.3 上报 `unknown key`。
- 固定规则按 **provider + model 精确匹配**；换了 provider（即使 model 同名）需要另加一条。
- 模型列表来自当前已路由的模型目录，动态 provider 里没被列出的模型可用「手动添加上面列表里没有的模型」添加。
- 宿主无法编辑的预设（例如来自嵌套 Include 的定义）会标注「此页面不可修改」且复选框禁用。
- 取消勾选某个预设只会停止更新它，之前写入该预设的阈值/保留比例不会自动回退；要恢复默认需删除该预设的覆盖块（`- id: preset-xxx`）并重启。
- 默认只管理 `standard`；要全部生效，在界面点「全选」后保存。

## 开发与测试

需要 Node `>=22.19`（或 `>=24`）。

```shell
npm install
npm test
```

测试分三套：`test/policy.test.mjs`（纯逻辑）、`test/host.test.mjs`（对账与投影，使用内存中的编辑器替身）、`test/client.test.mjs`（客户端 bundle 引导与字段解析）。

## 卸载

在 DSH 插件管理中停用/移除 `compaction-ratio` 行，或从 profile 配置中删除依赖与 bundle 条目；可选地把各预设里写入的 `thresholdRatio` / `retainRatio` / `retainTail` / `modelPolicies` 删掉恢复原生默认（DSH 0.4 是 0.9 / 0.16；DSH 0.3 是 0.8 / 0.16）。

## 文件

| 路径 | 作用 |
|---|---|
| `lib/index.js` | 宿主半侧：volatile 配置、定时对账、固定 token 规则换算与投影 |
| `lib/policy.js` | 纯逻辑：校验、预设改写、规则解析、触发线换算 |
| `lib/client.js` | 浏览器半侧：设置页（多选预设、固定规则表） |
| `cordis.patch.yml` | bundle patch：插入 `compaction-ratio` 行（包名 `dsh-compaction-tuner`） |
| `test/` | 单元测试（policy / host / client 三套） |

维护者请看 [HANDOVER.md](HANDOVER.md)（账号、发版、设备切换与 DSH 升级流程）。

MIT License.
