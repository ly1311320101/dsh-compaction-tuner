# Changelog

## 0.5.1

- **Restored DSH 0.3.x compatibility.** 0.5.0 wrote 0.4-only keys (`retainTail: true`, removed `compactionRetries`), which DSH 0.3's `compaction-basic` rejects (`unknown key`). The plugin now detects the running DSH release (`profileContext.runtimeVersion`, with a fallback to the installed `@deepseek-ai/dsh` version):
  - **DSH 0.4.0-alpha.1+**: writes `retainTail: true`, removes `compactionRetries`, uses `floor(min(W × ratio, W − headroomTokens))` with default headroom 32768 (output reservation not deducted).
  - **DSH 0.3.x**: keeps the pre-0.4 shape (`retainRatio` without `retainTail`, preserves `compactionRetries`, removes `retainTokens`), uses `floor(min(W × ratio, W − reserved − headroomTokens))` with default headroom 65536.
  - A 0.4-written config (`retainTail: true`) is rewritten to the 0.3-compatible form when running on 0.3.
- Added `engineModeOf()` and legacy-mode policy tests; `npm test` is 48 pass (19 policy + 24 host + 5 client).
- Note: do not run `dsh-compaction-tuner@0.5.0` on DSH 0.3.x; upgrade to 0.5.1.

## 0.5.0

- **DSH 0.4.0-rc.1 compatibility.** Followed the installed 0.4.0-rc.1 upgrade guides (v0.4.0-alpha.1/compaction-pressure-trigger, v0.3.0-rc.4/compaction-basic-retain-keys):
  - The engine pressure trigger is now `floor(min(W × thresholdRatio, W − headroomTokens))` with default `headroomTokens = 32768`; the routed output reservation is no longer deducted. `buildModelPolicy`, the clamped status and the trigger math follow the new formula (the reservation still sizes the `retainTail` verbatim tail).
  - Writes `retainTail: true` alongside `retainRatio`. Since DSH 0.4, `retainRatio` is ignored without it and the engine quotes recent dialogue instead. `matchesRatios` treats a config without `retainTail: true` as stale and rewrites it.
  - Removes `compactionRetries` (removed from `compaction-basic` in DSH 0.4; unknown keys reject the config) from the top-level config and from model policies.
- **Fixes the reconcile loop under DSH 0.4 HMR.** DSH 0.4 runs plugin reloads inside an HMR `AsyncLocalStorage` transaction. Timers created during activation inherit that context, so every later `configEditor.edit()` was rejected with "HMR transactions cannot be nested" and the plugin silently wrote nothing. The reconcile timers are now created outside the HMR transaction context (`hmr.executing.exit`) when that context is available, with the old behavior as fallback.
- **Opened the DSH version ceiling:** `engines.dsh` is now `>=0.3.0-rc.1` (no upper bound). DSH checks ranges with `includePrerelease`, so `0.4.0-rc.1` and future versions are accepted. Peer ranges widened for the DSH 0.4 toolchain (`@deepseek-ai/cordis <4.4.0`, `@deepseek-ai/schemastery <3.22.0`).
- Tests updated and extended (42 pass): new formula/clamp expectations, the rewritten 0.4.1-era config, `retainTail: true`, `compactionRetries` cleanup, and a HMR-transaction regression test.
- Docs updated for the DSH 0.4 formulas/defaults; README install headings now match their commands.

## 0.4.1

- Cache model-window resolution (`ctx.llm.resolveModelInfo`) between reconcile ticks: 60 seconds for a successful pass, 10 seconds while any rule is unresolved. The cache is invalidated when the rule table or global retain percentage changes, and on `llm/adapters-updated`, `llm/models-updated`, and `settings/document-updated` events.
- Clear the per-instance warning set when the configuration changes, so a warning can appear again for a new configuration.

## 0.4.0

- Renamed the package/project to **dsh-compaction-tuner** (the npm name `dsh-compaction-ratio` was already taken by another project). Internal ids (`compaction-ratio` row/settings namespace) are unchanged, so existing profile settings keep working.
- Open-source preparation: tests now import the repository source instead of an installed copy, devDependencies and `npm test` script added, English README added, `.gitignore` and CI workflow added.

## 0.3.3

- Documentation fixes: unified timing (host reconcile 1.5 s, UI status poll 2.5 s) and aligned the worked examples with the 80/16 defaults.

## 0.3.2

- Default trigger changed from 70% to **80%**, matching DSH's native default. Explicitly saved values are unchanged.

## 0.3.1

- Settings page also exposed under **Settings → Compaction thresholds** (`settings.section`) in addition to the Plugins page.
- Model catalog and preset list refresh on provider/model/credential/settings events and connection reset; Retry button on load failure.
- Disabled or inactive preset rows are skipped and no longer warn every tick.
- Presets the host cannot edit are marked read-only and cannot be ticked.

## 0.3.0

- A temporary model lookup failure no longer deletes previously written fixed rules; the rule is reported as unresolved and its policy is preserved.
- A conflicting `retainTokens` is removed when writing `retainRatio` (the engine forbids both); matching policy extra keys are preserved.
- Engine capacity clamp is reported with the effective trigger token count.
- Invalid global percentages and a corrupted rule table are reported instead of silently doing nothing; out-of-range percentages block saving.
- Per-rule status endpoint `/plugins/dsh-compaction-tuner/status` and status display in the settings page.

## 0.2.x

- Per-model fixed trigger token rules (`modelPolicies`); models grouped by provider with checkboxes; optional per-model retained percentage.
- Manual entry for models missing from the catalog.
- Chinese UI labels and package description.
- Strict rule parsing, duplicate collapsing, pending (unfilled) rule rows.
- Documentation updates for effect timing and defaults.

## 0.1.x

- Initial settings page: global trigger and retained-tail percentages, multi-preset selection via `configEditor.edit()`.
- Fixed client slot hook injection, timer handling and package metadata.
