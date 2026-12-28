# dsh-compaction-tuner 维护交接

> **一句话**：代码在 GitHub，安装靠 npm，配置在各自设备的 DSH profile 里。
> 电脑和手机哪台在手就用哪台维护——改完测试、push 到 GitHub、发布到 npm 即可；另一台下次先 `git pull` 再动。

## 0. 速览

| 项目 | 地址 / 位置 |
|---|---|
| 插件仓库 | https://github.com/ly1311320101/dsh-compaction-tuner |
| npm 包 | https://www.npmjs.com/package/dsh-compaction-tuner （已发布 `0.5.1`） |
| GitHub Release | https://github.com/ly1311320101/dsh-compaction-tuner/releases （远端 `v0.5.0` 标签已推；本地 `v0.5.1` 标签与提交 `ec83f2f`/`f40934d` 待网络恢复补推；Release 附件尚未上传，页面最新带附件的是 `v0.4.1`） |
| 插件市场条目 | `awesome-dsh-plugin/awesome-dsh-plugin` 仓库的 `data/plugins/ly1311320101__dsh-compaction-tuner.yml`（PR #25888 已合并） |
| GitHub 账号 | `ly1311320101`（邮箱 `417905646@qq.com`） |
| npm 账号 | `ly1311320101`（同一邮箱） |
| 当前插件版本 | `0.5.1`（npm 已发布；同时兼容 DSH 0.3.x 与 0.4.x） |
| 用户（手机）当前配置 | 触发 **70%**、保留 **15%**、预设：standard,chat,ptc,minimal,cordis（**不要擅自改动**；代码默认是 80/16） |

## 1. 账号与凭据（只写在设备上，不进仓库）

- 本文件不含密码和 token。**不要把密码、token、私钥提交到仓库或贴到公开页面。**
- **手机**：
  - GitHub SSH 私钥：`~/.ssh/id_ed25519`（GitHub 上公钥名 `dsh-phone`）
  - npm 凭据：`~/.npmrc` 里的 `_authToken`（granular access token，Read and write + bypass 2FA，90 天有效期；创建于 2026-12-22，约 **2027-03-22** 到期）
  - 凭据文件权限保持 600；不要打印出来。
- **电脑**（2026-12-27 已就绪）：GitHub 用 fine-grained token `dsh-pc-push`（All repositories + Contents Read/Write，2027-03-27 到期；仓库 `credential.helper=manager`，凭据存 Windows 凭据管理器 `git:https://github.com`）；npm 用 granular token 写进 `C:\Users\Administrator\.npmrc` 的 `//registry.npmjs.org/:_authToken=...` 行（`npm whoami --registry=https://registry.npmjs.org` → `ly1311320101`）。电脑全局 npm registry 仍是 npmmirror，发布时必须加 `--registry=https://registry.npmjs.org`。
- **新建 npm token**：https://www.npmjs.com/settings/ly1311320101/tokens → Generate New Token → Granular Access Token
  - Bypass two-factor authentication (2FA)：勾上
  - Packages and scopes → Permissions：**Read and write (publish and stage)**
  - Organizations：No access
  - Expiration：90 days
  - 生成后只显示一次。放到 `~/.npmrc`：
    ```ini
    //registry.npmjs.org/:_authToken=npm_xxxxxxxx
    ```
- ⚠️ npm 密码曾在聊天中传输过，方便时去 npm 改密码；不要复用该密码。npm 2FA 现在对所有发布强制生效，这是 npm 的全局规则，不是本插件的问题。

## 2. 代码结构

| 路径 | 作用 |
|---|---|
| `lib/index.js` | 宿主半侧：volatile 配置、1.5s 对账、固定 token 规则解析与投影、状态接口 `/plugins/dsh-compaction-tuner/status` |
| `lib/policy.js` | 纯逻辑：百分比校验、预设改写、规则解析、触发线换算 |
| `lib/client.js` | 浏览器半侧：设置页（`plugins.item` + `settings.section`）、预设/模型列表、状态刷新 |
| `cordis.patch.yml` | bundle patch：插入 `compaction-ratio` 行，包名 `dsh-compaction-tuner` |
| `test/` | 单元测试（policy / host / client 三套） |
| `assets/icon-180.png` | 市场卡片图标；市场条目按 **main 分支的 raw 地址**引用它，不要删除 |
| `README.md` / `README.en.md` | 中文 / 英文说明 |
| `CHANGELOG.md` | 版本变更记录 |

- 内部行 id 与设置命名空间仍是 `compaction-ratio`（历史原因），**改了会丢失用户已保存配置**，保持不动。
- `package.json` 兼容范围：`engines.dsh: >=0.3.0-rc.1`（**不设上限**；已验证包含 `0.3.0-rc.5`、`0.4.0-rc.1`；DSH 用 `semver.satisfies(..., { includePrerelease: true })` 判定，所以预发布版也匹配）。
- npm 的 `files` 只包含 `lib`、`cordis.patch.yml`、`README*.md`、`LICENSE`；图标不在 npm 包里，靠 GitHub 链接。

## 3. 开发环境

公共要求：Node（仓库 CI 用 22 与 24；本机 Node 22+ 即可）、npm、git。

### 手机（Android / Termux，经 DSH 运行）

- 仓库位置：`/storage/emulated/0/工作目录/dsh-compaction-tuner`
- 安装依赖（SD 卡上建 `.bin` 软链会 EACCES，必须加 `--bin-links=false`）：
  ```shell
  cd /storage/emulated/0/工作目录/dsh-compaction-tuner
  npm install --no-audit --no-fund --bin-links=false
  ```
- 运行测试：`npm test`
- git 已配置好：`remote.origin.url` 用 SSH 走 443 端口，`core.sshCommand` 指向一个 Node 桥接脚本（Termux 里没有 `ssh` 命令）：
  - 桥接脚本：`/storage/emulated/0/工作目录/.ssh-bridge/git-ssh.mjs`（依赖该目录 `node_modules` 里的 `ssh2`）
  - 正常使用：直接 `git push` / `git pull` 即可，无需额外设置。
  - 如果 `.ssh-bridge` 丢了：在这个目录 `npm install ssh2 --bin-links=false`，重建桥接脚本（用 ssh2 连接 `ssh.github.com:443`，用户名 `git`，私钥 `~/.ssh/id_ed25519`，转发命令行里的 `git-upload-pack`/`git-receive-pack`），或者把 remote 改成 HTTPS 并配置 GitHub token。
- npm 已登录（token 在 `~/.npmrc`），`npm whoami` 应输出 `ly1311320101`。
- DSH profile 位置：`/data/data/com.dsharnessmobile.shell/files/home/.dsh/profiles/web`
  - `package.json`：`"dsh-compaction-tuner": "0.4.1"`，且在 `dsh.profile.bundles` 中
  - `cordis.patch.yml`：`- id: compaction-ratio` / `name: dsh-compaction-tuner` 行保存着该用户的 70/15 设置
- 本机安装 / 更新插件：`dsh plugin --profile web add dsh-compaction-tuner`（可在后面加 `@版本号`），然后重启 DSH 或刷新页面。

### 电脑

```shell
git clone https://github.com/ly1311320101/dsh-compaction-tuner.git
cd dsh-compaction-tuner
git config user.name "ly1311320101"
git config user.email "ly1311320101@users.noreply.github.com"
npm install
npm test
```

发布前二选一：
- `npm login --auth-type=web` 按提示完成浏览器登录；发布时如提示 OTP，输入 6 位验证码（`npm publish --access public --otp=123456`）；
- 或按第 1 节创建一个 granular token 写入该电脑的 `~/.npmrc`，之后直接 `npm publish --access public`。

电脑上的 DSH 安装插件：`dsh plugin --profile <profile名> add dsh-compaction-tuner`，重启/刷新生效。电脑的 profile 与手机各自独立，配置文件在电脑 DSH 的 profile 目录里（`cordis.patch.yml`），不要把手机 profile 整个拷过去。

## 4. 日常改代码（手机/电脑通用）

1. **先同步**：`git pull`（另一台可能刚改过）
2. 修改 `lib/` 或文档
3. 语法检查：
   ```shell
   node --check lib/index.js && node --check lib/client.js && node --check lib/policy.js
   ```
4. 跑测试：`npm test`（当前 19 + 24 + 5 = 48 项，新增测试后数量会变；必须全部通过）
5. 需要的话在 DSH 里刷新页面/重启验证
6. 提交并推送：
   ```shell
   git add -A
   git commit -m "说明改了什么"
   git push
   ```
7. 改动生效：刷新 DSH 插件页面或重启 DSH。

## 5. 发版流程（每台通用）

1. `git pull`，确认 `git status` 干净
2. 改 `package.json` 的 `version`（如 `0.4.1` → `0.4.2`），在 `CHANGELOG.md` 顶部加一节
   - **不要给 `engines.dsh` 加回上限**：保持 `>=0.3.0-rc.1`（不设上限），否则 DSH 更新大版本后插件会被立刻判为「不支持」，得等市场索引同步；兼容性靠运行时版本自适应，不靠版本上限
3. `npm test` 全部通过
4. 提交并打标签推送：
   ```shell
   git add -A
   git commit -m "Release 0.4.2"
   git tag -a v0.4.2 -m "dsh-compaction-tuner 0.4.2"
   git push
   git push origin v0.4.2
   ```
5. 发布到 npm：
   ```shell
   npm publish --access public
   ```
   - 手机：token 已就绪，直接发；
   - 电脑：已登录则直接发，提示 OTP 时加 `--otp=六位码`；
   - 若 403 提示需要 2FA，见第 1 节创建 token 或 `npm login`。
6. 验证发布成功：
   ```shell
   npm view dsh-compaction-tuner version
   ```
   返回新版本号即可；也可访问 https://registry.npmjs.org/dsh-compaction-tuner 查看 `dist-tags.latest`。
7. （可选）GitHub Release：网页创建 `v0.4.2` Release 并上传 `npm pack` 生成的 tgz。市场条目优先用 npm 安装，Release 不是必须；若要更新市场条目的 `tarball` 地址，见第 9 节。

> 发布后用户侧：npm 安装的插件在 DSH 插件详情页会出现「版本 / 检查更新 / 已是最新版本」，点更新即可。GitHub 或本地 tgz 安装的**不显示**该区块。

## 6. DSH 升级时（例如 0.3.0-rc.5 → 0.4.0-rc.1）

1. 看官方 Release Notes：https://github.com/deepseek-ai/deepseek-harness/releases
   以及对比页：`https://github.com/deepseek-ai/deepseek-harness/compare/dsh-v旧版本...dsh-v新版本`
2. 关注这些接口是否变化：`compaction-basic` 的配置校验（`thresholdRatio`/`retainRatio`/`retainTokens`/`modelPolicies`）、`configEditor.edit`、`agent-preset` 结构、settings 的 `whileServed`、客户端 slot（`plugins.item`、`settings.section`）、`ctx.remote`、`ctx.llm.resolveModelInfo`。
3. 确认 `engines.dsh` 是否覆盖新版本。本插件从 0.5.0 起是 **`>=0.3.0-rc.1`（不设上限）**，按用户要求大版本升级后不再直接挡住启用：
   - 注意：**默认 semver 规则下 `>=0.3.0-rc.1` 不匹配 `0.4.0-rc.1`**（prerelease 规则），但 DSH 的兼容检查用 `includePrerelease: true`，实测 `0.4.0-rc.1`、`0.5.0-rc.1`、`1.0.0-rc.1` 都匹配；
   - 若 DSH 以后改了 semver 校验方式，以实际运行结果为准；
   - 自测可用（路径随版本/设备变化）：
     ```shell
     node -e "const s=require('semver'); console.log(s.satisfies('0.4.0-rc.1','>=0.3.0-rc.1',{includePrerelease:true}))"
     ```
4. 升级后在自己的 DSH 里验证：设置 → 压缩阈值能打开、保存、状态显示正常。
5. 若 rc 改动了相关接口：改代码 → 跑测试（必要时补测试）→ 升版本发布（第 5 节）→ 同步更新 README 的兼容说明与 `engines.dsh`。
6. 仅 rc 小改动（例如 rc4→rc5 只改了 pwsh 工具和终端卡片显示）不影响本插件，无需改代码。

### 已核对过的事实

- **`0.4.0-rc.1`（2026-12-27 适配，插件 0.5.0）**：
  - `compaction-basic` 压力触发公式改为 `floor(min(W × thresholdRatio, W − headroomTokens))`，**不再扣请求输出上限**；默认 `thresholdRatio = 0.9`、`headroomTokens = 32768`（旧默认 65536）。`modelPolicies` 的固定 token 规则上限随之变成 `min(W, W − headroomTokens)`；`W − 输出预留` 只影响 `retainTail` 尾部预算。
  - **`retainTail` 默认 `false`；`retainRatio` / `retainTokens` 只有在 `retainTail: true` 时才生效**。不写 `retainTail: true` 时引擎改用 `quoteRatio .16 / quoteTokens 32768` 引用近期对话。插件现在写 `retainTail: true`，`matchesRatios` 把缺 `retainTail: true` 的旧配置视为过期并重写。
  - **`compactionRetries` 已删除**，未知键会让配置加载失败。插件现在从顶层配置和 `modelPolicies` 里清理它，也清理 `modelPolicies` 里显式覆盖的 `retainTail`（统一继承全局 `true`）。
  - **HMR 事务上下文（0.5.0 实装时踩到的坑）**：DSH 0.4 的 `dsh-hmr` 用 `AsyncLocalStorage` 包住插件重载（`runExclusive` 拒绝嵌套）；在 `apply` 里用 `setInterval/setTimeout` 建的定时器会继承该事务上下文，之后每次 `configEditor.edit()` 都以 `HMR transactions cannot be nested` 被拒（插件 1.5s 对账静默失败、profile 不更新）。修法：建定时器时若 `ctx.get('hmr')?.executing?.exit` 可用，就在 `executing.exit(() => ...)` 里创建，让后续 tick 在事务外运行；没有该接口则按原样创建（兼容旧 DSH）。已加回归测试（真实 `AsyncLocalStorage` 模拟）。
  - `cordis:group` / `agent-preset` / `configEditor.edit` / 设置页 `settings.section` 与 `plugins.item` slot / `ctx.remote` / `ctx.llm.resolveModelInfo` 仍可用；`timer` 服务改 `std:timer` 但不影响本插件（用纯 Node 定时器）。
  - **旧 profile 残留的 preset 覆盖块会盖住 0.4 随附预设**：0.4.0-rc.1 的 standard/ptc/cordis 预设新增 `progress-updates`、`tool-subagent-control`、`tool-subagent`、`tool-subagent-fork` 并删除 `delegation`；0.3 时代 tuner 写入的 5 个 `- id: preset-xxx` 覆盖块（standard/chat/ptc/minimal/cordis）是旧结构，会阻止新插件行生效。升级后需**备份 → 删除这 5 个覆盖块 → 重启 DSH**，0.4 随附预设生效后新版插件约 1.5 秒自动重写（保留用户 70/15）。已在本机 profile `desktop` 执行并验证。
- 上述事实来自：DSH 0.4.0-rc.1 自带 `docs/upgrade-guide/`（`v0.4.0-alpha.1/compaction-pressure-trigger`、`v0.3.0-rc.4/compaction-basic-retain-keys`、`v0.4.0-alpha.2/cordis-std-timer`）、`@deepseek-ai/dsh-compaction-basic@0.4.0-rc.1` 的 `src/config.ts` 与 `README.zh.md`、`@deepseek-ai/dsh-web-app/presets/*.patch.yml`、`@deepseek-ai/dsh-app-boot` 的 `evaluatePluginCompatibility`。
- `0.3.0-rc.5`：相对 rc4，改动只涉及 pwsh 工具参数兼容、终端卡片显示和两个 README 示例，**未触及**压缩/预设/设置页/客户端 API；`engines.dsh` 范围包含 rc5。
- `0.3.0-rc.4`、`0.3.0-rc.2`、`0.3.0-rc.1` 同样在范围内。

## 7. 设备切换清单

**离开一台设备前**：
- `git status` 干净（没有未提交改动）；有就先 commit + push
- 已发布的版本：npm 发布完成并验证、tag 已 push
- 不要在另一台设备看不到的地方留未推送的改动

**换到另一台设备后**：
- `git pull`
- 依赖有变化时 `npm install`（手机加 `--bin-links=false`）
- `npm test`
- 检查凭据：`git ls-remote origin`、`npm whoami`
- 想在当前设备 DSH 里用上新版：`dsh plugin --profile <profile> add dsh-compaction-tuner`（或带版本），重启/刷新

**两台同时维护时**：同一时间只在一台改；每次动手前 pull，改完尽快 push，避免冲突。

## 8. 设置页与用户配置（不要误改）

- 插件代码默认：触发 80%、保留 16%、只勾 `standard`、无固定规则（DSH 0.4 原生默认是 90% / 16%；插件默认仍保持 80 / 16，不擅自改用户值）。
- 当前手机用户保存的配置：`thresholdPercent: 70`、`retainPercent: 15`、五个预设（standard,chat,ptc,minimal,cordis），**不要动**。
- 配置保存在 profile 的 `cordis.patch.yml` 的 `- id: compaction-ratio` 行；插件每 1.5s 把值投影到所选预设的 `compaction-basic`（`thresholdRatio` / `retainRatio` / `retainTail: true` / `modelPolicies`；会清理 `retainTokens`、`compactionRetries`、模型级 `retainTail`）。
- 取消勾选预设只停止更新，不回退已写入值；恢复默认需删对应预设覆盖块（`- id: preset-xxx`）并重启。
- 设置页位置：**设置 → 压缩阈值**（侧栏 → 插件 → 压缩阈值 也有同一页）。
- 模型窗口解析结果缓存：正常 60s、有未解析规则 10s；规则/保留比例变化或模型/设置事件时立即失效。

## 9. 插件市场（awesome-dsh-plugin）状态与更新

- 条目文件（上游已合并）：`awesome-dsh-plugin/awesome-dsh-plugin` 的 `data/plugins/ly1311320101__dsh-compaction-tuner.yml`
- 内容：
  - `url: https://github.com/ly1311320101/dsh-compaction-tuner`
  - `category: session`
  - `icon: https://raw.githubusercontent.com/ly1311320101/dsh-compaction-tuner/main/assets/icon-180.png`
  - `tarball: https://github.com/ly1311320101/dsh-compaction-tuner/releases/download/v0.4.1/dsh-compaction-tuner-0.4.1.tgz`
- PR #25888 已合并（2026-12-24 03:51 北京时间）；市场索引由 CDN 重新生成通常需要一些时间，可检查 `https://cdn.jsdelivr.net/npm/dsh-plugin-catalog/index.json` 里是否包含 `dsh-compaction-tuner`。
- 安装时市场优先用 npm 包，其次 Release tgz，最后 GitHub 源码。
- 若以后要改条目（如更新 tarball 地址、改描述）：
  - 在 fork `ly1311320101/awesome-dsh-plugin` 的分支 `add/compaction-tuner` 上改文件，无法在网页改时可用 git 推送；
  - 到上游开 PR；注意仓库有自动检查（文件名必须匹配、仓库满 1 天、`dsh.bundle` 声明等）。
- 图标文件不要删除或重命名，否则市场卡片图标失效。

## 10. 常见问题

| 现象 | 原因 / 处理 |
|---|---|
| 插件详情页没有「版本 / 检查更新」| 只有 npm 包名安装的才有。本地 tgz、GitHub 地址安装的不显示。用 `dsh plugin --profile <名> add dsh-compaction-tuner` 重装即可 |
| `npm publish` 403（Two-factor authentication required） | npm 要求发布用 2FA：加 `--otp=六位码`，或使用带 bypass 2FA 的 granular token（第 1 节） |
| `npm error need auth` | 本机 `~/.npmrc` 没有有效 token 或已过期：重新 `npm login` 或创建 token |
| npm 上看到 `0.0.0-stage` | npm 对新包的占位版本，不是本插件代码，忽略 |
| 手机 `npm install` 报 EACCES（symlink `../@deepseek-ai/cordis/bin.js`）| SD 卡上无法建软链：加 `--bin-links=false` |
| 手机 `git push` 报 `cannot run ssh` 或桥接失败 | Termux 无 `ssh`；检查 `.ssh-bridge` 是否在、`core.sshCommand` 是否设置、私钥是否在 `~/.ssh/id_ed25519`。也可把 remote 改成 HTTPS + GitHub token |
| 手机 GitHub 页面显示 `Oops` / `ERR_CONNECTION_REFUSED` | 浏览器/网络临时问题，刷新或换浏览器，不影响仓库与 CI |
| 仓库里 `assets/icon-180.png` 显示被删除 | 市场图标引用它；`git checkout -- assets/icon-180.png` 恢复 |
| 设置页不生效 | 检查 DSH 重启/刷新、profile 里 `compaction-ratio` 行存在且 `name: dsh-compaction-tuner`、`cordis.patch.yml` 中已保存的百分比合法（保留 < 触发）|
| 改了窗口/模型没生效 | 解析缓存 60s，或事件未触发；等最多约 60s，或改一下规则/保留比例立即失效 |

## 11. 已交付产物（手机）

- 源码：`/storage/emulated/0/工作目录/dsh-compaction-tuner`
- 安装包：`/storage/emulated/0/工作目录/dsh-compaction-tuner-0.4.1.tgz`
- 分享目录：`/storage/emulated/0/工作目录/dsh-compaction-tuner-share/`（tgz、zip、README、安装说明）
- 维护辅助：`/storage/emulated/0/工作目录/.ssh-bridge/`
- 当前已装 DSH（手机）：profile `web`，版本 `0.4.1`，npm 来源

## 12. 版本记录（摘要）

- `0.5.1`（2026-12-27）：修复 0.5.0 在 DSH 0.3 上写 `retainTail`（0.3 会以 `unknown key` 拒绝）的问题 —— 运行时检测 DSH 版本（`profileContext.runtimeVersion`，回退读安装的 `@deepseek-ai/dsh` 版本）：0.4.0-alpha.1+ 写新键/新公式（headroom 32768、触发不扣输出预留、移除 `compactionRetries`）；0.3.x 写老键/老公式（无 `retainTail`、保留 `compactionRetries`、headroom 65536、触发扣输出预留）。`engineModeOf()` + 旧版策略测试，`npm test` 48 项全过。**已发布 npm `0.5.1`（latest）**；本机 DSH 0.4 实测走 0.4 模式、70/15 与 `retainTail` 保持；DSH 0.3 侧按 `0.3.0-rc.5` 发布包核对过键集与默认值（未实机跑 0.3）。GitHub 本地提交 `f40934d` + 标签 `v0.5.1` 尚未推上去（github.com 连接抽风；远端 main 仍 `786dadc`）。
- `0.5.0`（2026-12-27）：适配 DSH `0.4.0-rc.1` —— 新触发公式与 `headroomTokens` 32768、写 `retainTail: true`、移除 `compactionRetries`、`engines.dsh` 去掉上限改为 `>=0.3.0-rc.1`、对账定时器逃出 HMR 事务上下文（否则 `configEditor.edit()` 报嵌套事务拒绝）；测试 42 项全过；本机 profile `desktop` 已删旧 preset 覆盖块并实测插件自动重写 5 个预设（70/15 + `retainTail: true` + 0.4 新插件列表，保留用户 70/15）。**已发布 npm `0.5.0`**；GitHub `main` 已推到 `786dadc`、标签 `v0.5.0` 已推；电脑端已切回 npm 来源 `0.5.0`。**注意：0.5.0 在 DSH 0.3 上不可用，0.3 用户请升级到 0.5.1。**
- `0.4.1`（2026-12-22）：模型窗口解析缓存（60s/10s）+ 配置变化重置警告；npm 首次发布
- `0.4.0`：改名 `dsh-compaction-tuner`、开源准备、初始 Release
- `0.3.x`：设置页、多预设、固定 token 规则、状态反馈、缓存前修复等
- 完整见 `CHANGELOG.md`

---

**维护原则**：先 pull → 改 → `npm test` → commit/push → 必要时发版并验证；用户已保存的设置值（手机 70/15）不要擅自修改。
