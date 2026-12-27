# dsh-compaction-tuner

English | [中文](README.md)

A settings-page plugin for DeepSeek Harness (DSH) **automatic context compaction**: set the trigger point and retained-tail size as **percentages** of each model's window, choose which agent presets to apply them to, and optionally give specific models a **fixed trigger token count**.

## Features

- **Trigger (%)** — compact when context usage reaches this share of the model window (plugin default 80; DSH 0.4's native default is 90; 30–95).
- **Retained tail (%)** — share of the window kept verbatim as the tail after a compaction (default 16; 4–40; must be below the trigger). On DSH 0.4.0-alpha.1+ the plugin writes `retainTail: true` (`retainRatio` only takes effect in that form); on DSH 0.3.x it omits `retainTail`, which the older engine rejects as an unknown key (`retainRatio` applies by default there).
- **Presets** — tick one or more presets (Standard, Chat, PTC, Minimal, Creator, plus your own). "Select all" ticks all editable presets. Default: only `standard`.
- **Fixed trigger per model (tokens)** — give an exact `provider + model` a trigger token count (e.g. `512000` for a 1M-window model); each rule can also set its own retained percentage, or leave it blank to inherit the global value. Models without a rule keep using the global percentage.
- **Status feedback** — the page shows each rule's host-side result: active at about X tokens, clamped by the engine to about X tokens, not applied (with a reason), or temporarily unresolved. Invalid global percentages and a corrupted rule table are also reported instead of failing silently.
- **Automatic list refresh** — model catalog and preset list refresh on provider/model/credential/settings changes and connection reset; a Retry button appears when loading fails.
- Values are written into the selected presets' `compaction-basic` entry as `thresholdRatio` / `retainRatio` / `retainTail: true` / `modelPolicies`; all other keys and `!!js` expressions are preserved.

Fixed-token conversion: `thresholdRatio = (tokens + 0.5) / window`, so `floor(W × ratio)` reproduces the typed token count exactly. The window comes from `ctx.llm.resolveModelInfo(provider, model)` (cached; see How it works). If the target exceeds the engine capacity, the effective trigger is clamped to `min(tokens, W − headroomTokens)` on DSH 0.4+ (default `headroomTokens = 32768`; the output reservation is no longer deducted), or to `min(tokens, W − output reservation − 65536)` on DSH 0.3.x. The page reports the actual trigger.

## Relation to similar plugins

Several compaction-threshold plugins exist in the community (for example `Lixxcn/dsh-compaction-ratio`, `theTd/dsh-compaction-thresholds`, `xlcg10086/dsh-compact-threshold`, `zveryga5/dsh-compaction-slider`, `saul-dsh/dsh-compaction-control`, `ElioFanyu/dsh-compaction-control`, `JiewiW/dsh-compaction-settings`). This plugin focuses on:

- per-model fixed trigger tokens in addition to global trigger/retain percentages (unlisted models fall back to the global percentage);
- multi-preset selection;
- per-rule status feedback (active / clamped with the effective value / not applied with a reason);
- edge-case handling: a temporary model lookup failure keeps the previously written policy, a conflicting `retainTokens` is cleaned up, a corrupted rule table is not treated as empty, and disabled/inactive presets are skipped.

## Install

Requires DSH `>=0.3.0-rc.1` (no upper bound). The plugin detects the running DSH release and adapts automatically: DSH 0.3.x keeps the legacy config keys/formula, DSH 0.4.0-alpha.1+ uses `retainTail` and the new formula. Verified on `0.4.0-rc.1`; the 0.3 key set and defaults were checked against the published `0.3.0-rc.5` package.

From GitHub:

```shell
dsh plugin --profile web add github:ly1311320101/dsh-compaction-tuner
```

From npm (recommended):

```shell
dsh plugin --profile web add dsh-compaction-tuner
```

From a local tarball or checkout:

```shell
dsh plugin --profile web add /path/to/dsh-compaction-tuner-0.5.0.tgz
# or the unpacked source directory:
dsh plugin --profile web add /path/to/dsh-compaction-tuner
# then restart DSH
```

An npm-installed plugin shows a version block on its detail page (Check for updates / Up to date), so later releases can be updated in place.

After installation, open **Settings → Compaction thresholds** (also available under **Sidebar → Plugins → Compaction thresholds**) and press **Save**.

## Usage

1. Fill in **Trigger (%)** and **Retained tail (%)** (no percent sign needed).
2. Under **Presets**, tick one or more presets. Presets not editable from this page are marked and disabled.
3. Under **Fixed trigger per model**, models are listed by provider; tick a model to add a rule and fill in its trigger tokens (and optionally retained percentage). Use the manual section for models missing from the catalog. A ticked model without a trigger token stays inactive and falls back to the global percentage.
4. Press **Save**. The host reconciles every **1.5 s** and writes the selected presets; the page polls host status every **2.5 s** (up to about 4 s after saving).
5. **When it takes effect:** changes apply to **new or reloaded** sessions — including old sessions restored after a DSH restart. Live sessions in the current process stay on the preset revision they started with; their subagents follow the parent's revision.

Math: on DSH 0.3.x the trigger is ≈ `min(window × trigger%, window − output reservation − 65536)`; on DSH 0.4.0-alpha.1+ it is ≈ `min(window × trigger%, window − 32768)` (the output reservation no longer lowers the trigger). The retained tail is ≈ `(window − output reservation) × retained%` on both. With the plugin defaults **80/16** (DSH 0.4, 1M window, no explicit reservation), the trigger is about **838,860** tokens and retention about **167,772** tokens verbatim plus a summary. Fixed-rule example: `512000` on a 1M window triggers at about 512k. Actual retention is slightly lower when the model reserves output tokens.

## How it works (short)

- The settings page writes its own volatile namespace; the host projects values into preset rows through `ctx.configEditor.edit()` (the browser cannot edit agent-preset rows directly).
- Projection runs on a 1.5 s reconcile timer (a settings save happens inside its own HMR transaction; an edit started from that transaction is rejected as nested). The page's 2.5 s status poll is read-only.
- Values are validated against `compaction-basic` rules (`0 < retainRatio < thresholdRatio ≤ 1`) and the engine capacity cap before writing. A rule that the backend rejects is reported once and skipped; a rule whose model cannot be resolved right now keeps its previous policy and is marked unresolved.
- Fixed rules read each model's window through `ctx.llm.resolveModelInfo()`; results are cached for 60 seconds (10 seconds while any rule is unresolved) and invalidated immediately when the rule table or global retain percentage changes, or on model/adapter/settings-document events. Changing a window (for example with a context-length plugin) therefore recalculates the policy on the next invalidated reconcile or after at most about 60 seconds.

## Known limitations

- Each managed preset gets a full override declaration in the profile patch. When a DSH update changes shipped presets' plugin lists, the old override still carries the old list; delete that preset's override block (`- id: preset-xxx`) and restart so the shipped definition returns, then the plugin rewrites it with the new list.
- `modelPolicies` is owned by this plugin: it is rebuilt from the rule table (removed when empty), so handwritten policies for models not in the table are replaced. Extra keys on a matching model policy (`headroomTokens`, `summarizationModel`, …) are kept; only trigger/retention keys are managed.
- Writing `retainRatio` removes a conflicting `retainTokens` in the same row. On DSH 0.4.0-alpha.1+ it also sets `retainTail: true` (`retainRatio` only takes effect with it) and removes `compactionRetries`, which the new engine no longer accepts. On DSH 0.3.x it omits `retainTail` (the old engine rejects it as an unknown key) and preserves the user's `compactionRetries`. This plugin does not manage `quoteRatio` / `quoteTokens`.
- The engine clamps the trigger to `window − 32768` by default on DSH 0.4+; DSH 0.3.x subtracts the output reservation and uses a 65536 headroom.
- **Upgrading 0.4.1 → 0.5.1 / DSH 0.4:** if 0.4.1 wrote preset override blocks, DSH 0.4's shipped presets add rows such as `progress-updates` and `tool-subagent` that those old overrides lack. Delete the `- id: preset-xxx` override blocks from the profile's `cordis.patch.yml` and **restart DSH** so the 0.4 shipped presets take effect; the updated plugin then rewrites them for the running engine on its next reconcile (about 1.5 s, keeping your percentages). DSH 0.3 users should use 0.5.1+: 0.5.0 wrote only the 0.4 keys and fails on 0.3 with `unknown key`.
- Rules match `provider + model` exactly; switching provider with the same model id needs another rule.
- Models absent from the routed catalog can be added manually.
- Presets the host cannot edit (for example declared in a nested Include) are marked read-only and cannot be ticked.
- Unticking a preset only stops updating it; previously written values are not reverted automatically. Delete that preset's override block and restart to restore defaults.
- Default preset selection is `standard`; tick all (or Select all) and save to apply everywhere.

## Development and tests

Requires Node `>=22.19` (or `>=24`).

```shell
npm install
npm test
```

Three suites: `test/policy.test.mjs` (pure logic), `test/host.test.mjs` (reconcile/projection with in-memory stubs), and `test/client.test.mjs` (client bundle bootstrap and field parsing).

## Uninstall

Disable/remove the `compaction-ratio` row in DSH's plugin manager, or remove the dependency and bundle entry from the profile configuration. Optionally delete the written `thresholdRatio` / `retainRatio` / `retainTail` / `modelPolicies` from each preset's `compaction-basic` to restore the native defaults (DSH 0.4: 0.9 / 0.16; DSH 0.3: 0.8 / 0.16).

## Files

| Path | Purpose |
|---|---|
| `lib/index.js` | Host half: volatile config, reconcile timer, fixed-token resolution and projection |
| `lib/policy.js` | Pure logic: validation, preset rewrite, rule parsing, trigger math |
| `lib/client.js` | Browser half: settings page (preset checkboxes, fixed-rule table) |
| `cordis.patch.yml` | Bundle patch: inserts the `compaction-ratio` row (package `dsh-compaction-tuner`) |
| `test/` | Unit tests (policy / host / client) |

Maintainers: see [HANDOVER.md](HANDOVER.md) (accounts, releases, switching devices, and DSH upgrade notes).

MIT License.
