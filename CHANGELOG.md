# Changelog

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
