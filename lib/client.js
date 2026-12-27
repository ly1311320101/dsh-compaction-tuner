window.__ModuleLoader__.load({
  id: `dsh-compaction-tuner`,
  factory: require => {
    const module = { exports: {} }
    const exports = module.exports
    Object.defineProperty(exports, Symbol.toStringTag, { value: `Module` })

    const { jsx, jsxs } = require(`react/jsx-runtime`)
    const { useEffect, useState } = require(`react`)
    const primitives = require(`@deepseek-ai/dsh-client-ui-primitives/client`)

    const en = {
      title: `Compaction thresholds`,
      description: `Choose when long sessions compact and how much recent context stays verbatim, as percentages of each model's context window, plus optional fixed-token triggers per model.`,
      thresholdPercent: `Trigger (%)`,
      thresholdHint: `Compact when the context reaches this share of the model window (30–95).`,
      retainPercent: `Retained tail (%)`,
      retainHint: `Share of the window kept verbatim as the tail after a compaction (4–40); must stay below the trigger. The plugin writes retainTail: true for it.`,
      presetsText: `Presets`,
      presetsTextHint: `Check the presets these thresholds apply to. At least one must stay selected; sessions created or reloaded from now on pick them up.`,
      selectAll: `Select all`,
      loadingPresets: `Loading presets…`,
      presetsLoadFailed: `Could not read the preset list.`,
      presetsEmpty: `No presets found.`,
      presetBroken: ` (failed to load)`,
      presetStandard: `Standard`,
      presetChat: `Chat`,
      presetPtc: `PTC`,
      presetMinimal: `Minimal`,
      presetCordis: `Creator`,
      presetNotEditable: ` (not editable from this page)`,
      retry: `Retry`,
      modelRulesTitle: `Fixed trigger per model (tokens)`,
      modelRulesHint: `Tick the models that should use a fixed trigger token count (e.g. 512000). Ticked models get their own trigger token; models left unticked keep the global percentage. A blank retained-tail field inherits the global value; a ticked model without a trigger token does not take effect.`,
      modelRulesEmpty: `No fixed rules yet.`,
      rulePending: `No trigger token yet; not active (falls back to the global percentage).`,
      ruleStatusActive: `Active: triggers at about {tokens} tokens.`,
      ruleStatusClamped: `Clamped by the engine: triggers at about {tokens} tokens instead of the requested {requested}.`,
      ruleStatusInvalid: `Not applied: {message}`,
      ruleStatusUnresolved: `Not applied for now: {message}`,
      globalConfigInvalid: `Settings are not being applied: {message}`,
      rulesParseError: `The saved rule list cannot be parsed; adding or editing a rule will replace it.`,
      invalidThreshold: `Enter a number from 30 to 95, or leave blank for the default.`,
      invalidRetain: `Enter a number from 4 to 40, or leave blank for the default.`,
      catalogEmpty: `The model catalog is empty.`,
      manualRules: `Other rules`,
      ruleTrigger: `Trigger tokens`,
      ruleRetain: `Retain (%)`,
      retainInherit: `global`,
      remove: `Remove`,
      selectModel: `Pick a model…`,
      manualEntry: `Add a model that is not listed above`,
      providerPlaceholder: `provider id, e.g. aila`,
      modelPlaceholder: `model id, e.g. deepseek-ai/glm-5.3`,
      add: `Add`,
      catalogLoading: `Loading the model list…`,
      catalogFailed: `Could not read the model list; enter provider and model manually.`,
      rulesInvalid: `Some rule is incomplete: trigger tokens must be a positive integer and retain must be 4–40% (blank uses the global value).`,
      reset: `Reset to default`,
      overridden: `Overridden`,
      missingModel: `Pick a model, or enter both provider and model.`,
      trigger: `Trigger tokens must be a positive integer.`,
      retain: `Retain must be 4–40%, or blank to use the global value.`,
      duplicate: `This model already has a rule; edit its values below instead.`,
      readOnly: `This deployment stores settings read-only.`,
      unavailable: `This plugin is not loaded, so it cannot be configured right now.`,
      save: `Save`,
      saving: `Saving…`,
      saveFailed: `The deployment did not accept these values; they were left for you to correct.`,
      invalidNumber: `Enter a number, or leave blank to use the default.`,
    }
    const zh = {
      title: `压缩阈值`,
      description: `按模型窗口的百分比设置「何时触发自动压缩」和「压缩后保留多少原文」，并可为指定模型填写固定触发 token 数。`,
      thresholdPercent: `触发阈值（%）`,
      thresholdHint: `上下文达到窗口的这个比例时自动压缩（30–95）。`,
      retainPercent: `保留比例（%）`,
      retainHint: `压缩后原样保留的尾部占窗口的比例（4–40），必须小于触发阈值（插件会写 retainTail: true）。`,
      presetsText: `生效预设`,
      presetsTextHint: `勾选要应用这套阈值的预设，可以多选；至少保留一个。之后新建或重新加载的会话生效（当前运行中的会话需重启/重载后生效）。`,
      selectAll: `全选`,
      loadingPresets: `正在读取预设列表…`,
      presetsLoadFailed: `读取预设列表失败。`,
      presetsEmpty: `没有找到预设。`,
      presetBroken: `（加载失败）`,
      presetStandard: `标准模式`,
      presetChat: `对话模式`,
      presetPtc: `PTC 模式`,
      presetMinimal: `极简模式`,
      presetCordis: `创造模式`,
      presetNotEditable: `（此页面不可修改）`,
      retry: `重试`,
      modelRulesTitle: `按模型固定触发（token）`,
      modelRulesHint: `勾选要用固定触发 token 数的模型（如 512000）。勾上的模型单独生效；没勾的继续用上面的全局百分比。留空的保留比例沿用全局；勾了但没填触发 token 的暂不生效。`,
      modelRulesEmpty: `还没有固定规则。`,
      rulePending: `还没填触发 token，暂不生效（走全局百分比）。`,
      ruleStatusActive: `已生效：约 {tokens} token 触发。`,
      ruleStatusClamped: `受引擎上限限制：实际约 {tokens} token 触发（请求 {requested}）。`,
      ruleStatusInvalid: `未生效：{message}`,
      ruleStatusUnresolved: `暂未生效：{message}`,
      globalConfigInvalid: `设置未生效：{message}`,
      rulesParseError: `已保存的规则列表无法解析；添加或编辑规则会用新内容替换它。`,
      invalidThreshold: `请填 30–95 之间的数字，留空表示使用默认值。`,
      invalidRetain: `请填 4–40 之间的数字，留空表示使用默认值。`,
      catalogEmpty: `模型目录是空的。`,
      manualRules: `其他规则`,
      ruleTrigger: `触发 token`,
      ruleRetain: `保留（%）`,
      retainInherit: `全局`,
      remove: `删除`,
      selectModel: `选择模型…`,
      manualEntry: `手动添加上面列表里没有的模型`,
      providerPlaceholder: `服务商 id（如 aila、workbuddy、sensenova-pool）`,
      modelPlaceholder: `模型 id（如 deepseek-ai/glm-5.3、hy4flash-free）`,
      add: `添加`,
      catalogLoading: `正在读取模型列表…`,
      catalogFailed: `模型列表读取失败，可手动填写。`,
      rulesInvalid: `有规则没填对：触发 token 需为正整数，保留比例需在 4–40% 之间（留空用全局）。`,
      reset: `恢复默认`,
      overridden: `已覆盖`,
      missingModel: `请选择模型，或填写 provider 和 model。`,
      trigger: `触发 token 必须是正整数。`,
      retain: `保留比例要在 4–40% 之间，留空则沿用全局。`,
      duplicate: `这个模型已经有规则了，直接改下面的数值即可。`,
      readOnly: `本部署的设置为只读。`,
      unavailable: `该插件当前未加载，暂时无法配置。`,
      save: `保存`,
      saving: `保存中…`,
      saveFailed: `本部署没有接受这些值，已保留供你修改。`,
      invalidNumber: `请填数字；留空表示使用默认值。`,
    }

    function formLabels(t) {
      return {
        unavailable: t(`unavailable`),
        readOnly: t(`readOnly`),
        saveFailed: t(`saveFailed`),
        save: t(`save`),
        saving: t(`saving`),
      }
    }

    const PRESET_NAME_KEYS = {
      standard: `presetStandard`,
      chat: `presetChat`,
      ptc: `presetPtc`,
      minimal: `presetMinimal`,
      cordis: `presetCordis`,
    }

    function presetLabel(t, item) {
      const key = PRESET_NAME_KEYS[item.id]
      const name = key !== undefined ? t(key) : (item.name || item.id)
      const label = item.broken ? `${name}${t('presetBroken')}` : name
      return item.editable === false ? `${label}${t('presetNotEditable')}` : label
    }

    /** Parse `modelRulesText` for display, keeping incomplete rows editable. */
    function parseRuleRows(text) {
      let raw
      try {
        raw = JSON.parse(text)
      } catch {
        return { rules: [], error: `invalid-json` }
      }
      if (!Array.isArray(raw)) return { rules: [], error: `not-array` }
      const rules = []
      const seen = new Set()
      for (const item of raw) {
        if (item === null || typeof item !== `object`) continue
        const row = {
          provider: typeof item.provider === `string` ? item.provider : ``,
          model: typeof item.model === `string` ? item.model : ``,
          triggerTokens: Number.isInteger(item.triggerTokens) && item.triggerTokens > 0 ? item.triggerTokens : null,
          retainPercent: typeof item.retainPercent === `number` && Number.isFinite(item.retainPercent) ? item.retainPercent : null,
        }
        if (row.provider === `` || row.model === ``) continue
        const key = `${row.provider}\u0000${row.model}`
        if (seen.has(key)) continue
        seen.add(key)
        rules.push(row)
      }
      return { rules, error: null }
    }

    function readRuleRows(text) {
      return parseRuleRows(text).rules
    }

    /** Settings field spec for the rule table; invalid rows block saving. */
    function settingsModelRulesField(field) {
      const valid = (rules) => {
        if (!Array.isArray(rules)) return false
        const seen = new Set()
        return rules.every((rule) => {
          if (rule === null || typeof rule !== `object`) return false
          if (typeof rule.provider !== `string` || rule.provider.trim() === ``) return false
          if (typeof rule.model !== `string` || rule.model.trim() === ``) return false
          // A null trigger is a pending row: it is kept but ignored by the host.
          const trigger = rule.triggerTokens
          if (trigger !== null && trigger !== undefined && !(Number.isInteger(trigger) && trigger > 0)) return false
          const retain = rule.retainPercent
          if (retain !== undefined && retain !== null) {
            if (typeof retain !== `number` || !Number.isFinite(retain) || retain < 4 || retain > 40) return false
          }
          const key = `${rule.provider.trim()}\u0000${rule.model.trim()}`
          if (seen.has(key)) return false
          seen.add(key)
          return true
        })
      }
      return {
        field,
        format: value => (typeof value === `string` && value !== `` ? value : `[]`),
        parse: (text) => {
          const trimmed = text.trim()
          if (trimmed === ``) return { kind: `clear` }
          try {
            return valid(JSON.parse(trimmed)) ? { kind: `set`, value: trimmed } : undefined
          } catch {
            return undefined
          }
        },
      }
    }

    /** Number field with an inclusive range; out-of-range drafts block saving. */
    function settingsNumberRangeField(field, min, max) {
      return {
        field,
        format: value => (typeof value === `number` ? String(value) : ``),
        parse: (text) => {
          const trimmed = text.trim()
          if (trimmed === ``) return { kind: `clear` }
          const parsed = Number(trimmed)
          return Number.isFinite(parsed) && parsed >= min && parsed <= max ? { kind: `set`, value: parsed } : undefined
        },
      }
    }

    const inputStyle = {
      width: `100%`,
      minWidth: 0,
      boxSizing: `border-box`,
      padding: `6px 8px`,
      border: `0.5px solid var(--dsw-alias-border-l4, rgba(128,128,128,0.4))`,
      borderRadius: 8,
      background: `var(--dsw-alias-bg-layer-1, transparent)`,
      color: `inherit`,
      font: `inherit`,
      fontSize: 13,
    }
    const ruleCardStyle = {
      display: `flex`,
      flexDirection: `column`,
      gap: 6,
      padding: `8px 10px`,
      border: `0.5px solid var(--dsw-alias-border-l4, rgba(128,128,128,0.35))`,
      borderRadius: 10,
    }
    const fieldLabelStyle = { display: `flex`, flexDirection: `column`, gap: 2, fontSize: 12, opacity: 0.8, flex: 1, minWidth: 0 }
    const rowStyle = { display: `flex`, gap: 8, alignItems: `flex-end`, flexWrap: `wrap` }

    function makeRuleNumberInput(value, onChange, placeholder, disabled) {
      return jsx(`input`, {
        type: `text`,
        inputMode: `numeric`,
        value: value === null || value === undefined ? `` : String(value),
        placeholder,
        disabled,
        style: inputStyle,
        onChange: event => {
          const digits = event.target.value.replace(/[^\d]/g, ``)
          onChange(digits === `` ? null : Number(digits))
        },
      })
    }

    function CompactionRatioCard(props) {
      const {
        t, edit, resetField, togglePreset, selectAllPresets, resetPresets,
        toggleRule, addManualRule, updateRule, removeRule, resetRules,
        refreshStatus, retryLists,
      } = props
      const state = props.useCard(snapshot => snapshot)
      const [manualProvider, setManualProvider] = useState(``)
      const [manualModel, setManualModel] = useState(``)
      const [addError, setAddError] = useState(null)
      useEffect(() => {
        refreshStatus()
        const timer = setInterval(() => { refreshStatus() }, 2500)
        return () => clearInterval(timer)
      }, [])
      if (props.view === `summary`) return t(`description`)

      const disabled = !state.writable
      const presets = state.presets
      const rules = state.modelRules.rules
      const catalog = state.catalog
      const hostStatus = state.hostStatus ?? { available: false, globalError: null, rules: [] }

      const onAddManual = () => {
        const error = addManualRule(manualProvider.trim(), manualModel.trim())
        setAddError(error)
        if (error === null) {
          setManualProvider(``)
          setManualModel(``)
        }
      }

      const presetBlock = jsxs(`div`, {
        style: { display: `flex`, flexDirection: `column`, gap: `6px` },
        children: [
          jsxs(`div`, {
            style: { display: `flex`, alignItems: `center`, justifyContent: `space-between`, gap: `8px` },
            children: [
              jsx(`span`, { style: { fontWeight: 600 }, children: t(`presetsText`) }),
              jsxs(`span`, {
                style: { display: `flex`, alignItems: `center`, gap: `4px` },
                children: [
                  jsx(primitives.Button, {
                    size: `sm`,
                    variant: `ghost`,
                    disabled: disabled || presets.items.length === 0,
                    onClick: () => selectAllPresets(),
                    children: t(`selectAll`),
                  }),
                  presets.overridden
                    ? jsx(primitives.Button, {
                      size: `sm`,
                      variant: `ghost`,
                      disabled,
                      onClick: () => resetPresets(),
                      children: t(`reset`),
                    })
                    : null,
                ],
              }),
            ],
          }),
          jsx(`p`, { style: { margin: 0, fontSize: 12, opacity: 0.7 }, children: t(`presetsTextHint`) }),
          presets.error !== null
            ? jsxs(`div`, {
              role: `status`,
              style: { display: `flex`, alignItems: `center`, gap: 6, flexWrap: `wrap` },
              children: [
                jsx(`span`, { style: { fontSize: 12 }, children: t(`presetsLoadFailed`) }),
                jsx(primitives.Button, {
                  size: `sm`,
                  variant: `ghost`,
                  disabled,
                  onClick: () => retryLists(),
                  children: t(`retry`),
                }),
              ],
            })
            : null,
          presets.loading
            ? jsx(`p`, { role: `status`, style: { margin: 0, fontSize: 12, opacity: 0.7 }, children: t(`loadingPresets`) })
            : presets.items.length === 0
              ? jsx(`p`, { role: `status`, style: { margin: 0, fontSize: 12, opacity: 0.7 }, children: t(`presetsEmpty`) })
              : null,
          ...presets.items.map(item => jsx(primitives.Checkbox, {
            label: presetLabel(t, item),
            title: item.description || item.id,
            checked: item.checked,
            disabled: disabled || item.broken || item.editable === false,
            onChange: next => togglePreset(item.id, next),
          }, item.id)),
        ],
      })

      const ruleKey = (provider, model) => `${provider}\u0000${model}`

      const catalogKeys = new Set()
      const catalogGroups = (catalog.status === `ready` ? catalog.groups : []).map(group => {
        const models = (group.models ?? []).map((model) => {
          const key = ruleKey(group.id, model.id)
          catalogKeys.add(key)
          const ruleIndex = rules.findIndex(rule => ruleKey(rule.provider, rule.model) === key)
          return { model, key, ruleIndex, checked: ruleIndex >= 0 }
        })
        return { group, models }
      })

      const statusForRule = rule => hostStatus.rules.find(
        status => status.provider === rule.provider && status.model === rule.model,
      )
      const renderRuleStatus = (rule) => {
        if (rule.triggerTokens === null || rule.triggerTokens === undefined) {
          return jsx(`p`, { role: `status`, style: { margin: 0, fontSize: 12, opacity: 0.75 }, children: t(`rulePending`) })
        }
        if (hostStatus.available !== true) return null
        const status = statusForRule(rule)
        if (status === undefined) return null
        let text
        if (status.status === `ok`) {
          text = t(`ruleStatusActive`, { tokens: status.effectiveTriggerTokens })
        } else if (status.status === `clamped`) {
          text = t(`ruleStatusClamped`, {
            tokens: status.effectiveTriggerTokens,
            requested: rule.triggerTokens,
          })
        } else if (status.status === `invalid`) {
          text = t(`ruleStatusInvalid`, { message: status.message || `` })
        } else {
          text = t(`ruleStatusUnresolved`, { message: status.message || `` })
        }
        return jsx(`p`, { role: `status`, style: { margin: 0, fontSize: 12, opacity: 0.8 }, children: text })
      }

      const renderRuleFields = (rule, index) => jsxs(`div`, {
        style: { display: `flex`, flexDirection: `column`, gap: 4 },
        children: [
          jsxs(`div`, {
            style: rowStyle,
            children: [
              jsx(`label`, {
                style: fieldLabelStyle,
                children: [
                  jsx(`span`, { children: t(`ruleTrigger`) }),
                  makeRuleNumberInput(
                    rule.triggerTokens,
                    next => updateRule(index, { triggerTokens: next }),
                    t(`ruleTrigger`),
                    disabled,
                  ),
                ],
              }),
              jsx(`label`, {
                style: fieldLabelStyle,
                children: [
                  jsx(`span`, { children: t(`ruleRetain`) }),
                  makeRuleNumberInput(
                    rule.retainPercent,
                    next => updateRule(index, { retainPercent: next }),
                    t(`retainInherit`),
                    disabled,
                  ),
                ],
              }),
            ],
          }),
          renderRuleStatus(rule),
        ],
      })

      // Models the catalog does not list (or all rules while the catalog is not ready).
      const manualRules = rules
        .map((rule, index) => ({ rule, index }))
        .filter(({ rule }) => !catalogKeys.has(ruleKey(rule.provider, rule.model)))

      const manualRuleCards = manualRules.map(({ rule, index }) => jsxs(`div`, {
        style: ruleCardStyle,
        children: [
          jsxs(`div`, {
            style: { display: `flex`, alignItems: `center`, justifyContent: `space-between`, gap: 8 },
            children: [
              jsx(`div`, {
                style: { fontSize: 13, fontWeight: 600, wordBreak: `break-all` },
                children: `${rule.provider} / ${rule.model}`,
              }),
              jsx(primitives.Button, {
                size: `sm`,
                variant: `ghost`,
                disabled,
                onClick: () => removeRule(index),
                children: t(`remove`),
              }),
            ],
          }),
          renderRuleFields(rule, index),
        ],
      }, `${rule.provider}\u0000${rule.model}\u0000${index}`))

      const modelRows = catalogGroups.map(({ group, models }) => jsxs(`div`, {
        style: { display: `flex`, flexDirection: `column`, gap: 4 },
        children: [
          jsx(`div`, {
            style: { fontSize: 12, fontWeight: 600, opacity: 0.85, paddingTop: 4 },
            children: `${group.name ?? group.id} (${group.id})`,
          }),
          ...models.map(({ model, checked, ruleIndex }) => jsxs(`div`, {
            style: { display: `flex`, flexDirection: `column`, gap: 4, paddingLeft: 4 },
            children: [
              jsx(primitives.Checkbox, {
                label: model.name && model.name !== model.id ? `${model.name} (${model.id})` : model.id,
                title: model.description || model.id,
                checked,
                disabled,
                onChange: next => toggleRule(group.id, model.id, next),
              }),
              checked
                ? renderRuleFields(rules[ruleIndex], ruleIndex)
                : null,
            ],
          }, `${group.id}\u0000${model.id}`)),
        ],
      }, group.id))

      const catalogReady = catalog.status === `ready`
      const hasCatalogModels = catalogGroups.some(entry => entry.models.length > 0)

      const rulesBlock = jsxs(`div`, {
        style: { display: `flex`, flexDirection: `column`, gap: 8 },
        children: [
          jsxs(`div`, {
            style: { display: `flex`, alignItems: `center`, justifyContent: `space-between`, gap: 8 },
            children: [
              jsx(`span`, { style: { fontWeight: 600 }, children: t(`modelRulesTitle`) }),
              state.modelRules.overridden
                ? jsx(primitives.Button, {
                  size: `sm`,
                  variant: `ghost`,
                  disabled,
                  onClick: () => resetRules(),
                  children: t(`reset`),
                })
                : null,
            ],
          }),
          jsx(`p`, { style: { margin: 0, fontSize: 12, opacity: 0.7 }, children: t(`modelRulesHint`) }),
          hostStatus.globalError
            ? jsx(`p`, {
              role: `status`,
              style: { margin: 0, fontSize: 12 },
              children: t(`globalConfigInvalid`, { message: hostStatus.globalError }),
            })
            : null,
          state.modelRules.parseError
            ? jsx(`p`, { role: `status`, style: { margin: 0, fontSize: 12 }, children: t(`rulesParseError`) })
            : null,
          catalog.status === `loading`
            ? jsx(`p`, { role: `status`, style: { margin: 0, fontSize: 12, opacity: 0.7 }, children: t(`catalogLoading`) })
            : null,
          catalog.status === `error`
            ? jsxs(`div`, {
              role: `status`,
              style: { display: `flex`, alignItems: `center`, gap: 6, flexWrap: `wrap` },
              children: [
                jsx(`span`, { style: { fontSize: 12 }, children: t(`catalogFailed`) }),
                jsx(primitives.Button, {
                  size: `sm`,
                  variant: `ghost`,
                  disabled,
                  onClick: () => retryLists(),
                  children: t(`retry`),
                }),
              ],
            })
            : null,
          catalogReady && !hasCatalogModels
            ? jsx(`p`, { role: `status`, style: { margin: 0, fontSize: 12, opacity: 0.7 }, children: t(`catalogEmpty`) })
            : null,
          catalogReady && hasCatalogModels
            ? jsx(`div`, {
              style: { display: `flex`, flexDirection: `column`, gap: 4, maxHeight: 360, overflowY: `auto`, paddingRight: 4 },
              children: modelRows,
            })
            : null,
          manualRuleCards.length > 0
            ? jsxs(`div`, {
              style: { display: `flex`, flexDirection: `column`, gap: 6 },
              children: [
                jsx(`div`, { style: { fontSize: 12, fontWeight: 600, opacity: 0.85 }, children: t(`manualRules`) }),
                ...manualRuleCards,
              ],
            })
            : null,
          catalogReady && rules.length === 0
            ? jsx(`p`, { style: { margin: 0, fontSize: 12, opacity: 0.7 }, children: t(`modelRulesEmpty`) })
            : null,
          state.modelRules.invalid
            ? jsx(`p`, { role: `status`, style: { margin: 0, fontSize: 12 }, children: t(`rulesInvalid`) })
            : null,
          jsxs(`div`, {
            style: ruleCardStyle,
            children: [
              jsx(`div`, { style: { fontSize: 12, opacity: 0.8 }, children: t(`manualEntry`) }),
              jsxs(`div`, {
                style: rowStyle,
                children: [
                  jsx(`input`, {
                    type: `text`,
                    value: manualProvider,
                    disabled,
                    placeholder: t(`providerPlaceholder`),
                    style: inputStyle,
                    onChange: event => setManualProvider(event.target.value),
                  }),
                  jsx(`input`, {
                    type: `text`,
                    value: manualModel,
                    disabled,
                    placeholder: t(`modelPlaceholder`),
                    style: inputStyle,
                    onChange: event => setManualModel(event.target.value),
                  }),
                ],
              }),
              addError !== null
                ? jsx(`p`, { role: `status`, style: { margin: 0, fontSize: 12 }, children: t(addError) })
                : null,
              jsx(primitives.Button, {
                size: `sm`,
                variant: `outline`,
                disabled,
                onClick: onAddManual,
                children: t(`add`),
              }),
            ],
          }),
        ],
      })

      return jsxs(primitives.SettingsForm, {
        labels: formLabels(t),
        state,
        onSave: props.save,
        onDiscard: props.discard,
        children: [
          jsx(primitives.SettingsValueField, {
            id: `plugin-config-compaction-threshold`,
            label: t(`thresholdPercent`),
            hint: t(`thresholdHint`),
            overriddenLabel: t(`overridden`),
            resetLabel: t(`reset`),
            invalidLabel: t(`invalidThreshold`),
            numeric: true,
            disabled,
            ...state.thresholdPercent,
            onEdit: text => edit(`thresholdPercent`, text),
            onReset: () => resetField(`thresholdPercent`),
          }),
          jsx(primitives.SettingsValueField, {
            id: `plugin-config-compaction-retain`,
            label: t(`retainPercent`),
            hint: t(`retainHint`),
            overriddenLabel: t(`overridden`),
            resetLabel: t(`reset`),
            invalidLabel: t(`invalidRetain`),
            numeric: true,
            disabled,
            ...state.retainPercent,
            onEdit: text => edit(`retainPercent`, text),
            onReset: () => resetField(`retainPercent`),
          }),
          presetBlock,
          rulesBlock,
        ],
      })
    }

    class CompactionRatioController {
      constructor(ctx, scope) {
        this.ctx = ctx
        this.disposed = false
        this.roster = { status: `loading`, items: [], error: null }
        this.catalog = { status: `loading`, error: null, groups: [] }
        this.hostStatus = { available: false, globalError: null, rules: [], editablePresets: null }
        this.form = new primitives.SettingsFormModel(scope, [
          settingsNumberRangeField(`thresholdPercent`, 30, 95),
          settingsNumberRangeField(`retainPercent`, 4, 40),
          primitives.settingsTextField(`presetsText`),
          settingsModelRulesField(`modelRulesText`),
        ])
        this.store = this.form.bind(() => this.projection())
        void this.loadRoster()
        void this.loadCatalog()
      }

      async loadRoster() {
        try {
          const result = await this.ctx.remote.agentPresets.list()
          if (!result.ok) throw new Error(result.error?.message ?? `list failed`)
          if (this.disposed) return
          this.roster = { status: `ready`, items: result.value.presets, error: null }
        } catch (error) {
          if (this.disposed) return
          this.roster = {
            status: `error`,
            items: [],
            error: error instanceof Error ? error.message : String(error),
          }
        }
        this.store.set(this.projection())
      }

      /** Read per-rule resolution status from the host's read-only route. */
      async refreshStatus() {
        try {
          const response = await fetch(`/plugins/dsh-compaction-tuner/status`, {
            cache: `no-store`,
            headers: { accept: `application/json` },
          })
          if (!response.ok) throw new Error(`status ${response.status}`)
          const data = await response.json()
          if (this.disposed) return
          this.hostStatus = {
            available: true,
            globalError: typeof data?.globalError === `string` ? data.globalError : null,
            rules: Array.isArray(data?.rules) ? data.rules : [],
            editablePresets: Array.isArray(data?.editablePresets) ? data.editablePresets : null,
          }
        } catch {
          if (this.disposed) return
          this.hostStatus = { ...this.hostStatus, available: false }
        }
        this.store.set(this.projection())
      }

      async loadCatalog() {
        try {
          const response = await this.ctx.remote.models.catalog()
          if (!response.ok) throw new Error(response.error?.message ?? `catalog failed`)
          if (this.disposed) return
          this.catalog = { status: `ready`, error: null, groups: response.value.groups ?? [] }
        } catch (error) {
          if (this.disposed) return
          this.catalog = {
            status: `error`,
            error: error instanceof Error ? error.message : String(error),
            groups: [],
          }
        }
        this.store.set(this.projection())
      }

      selectedIds(text) {
        const tokens = String(text ?? ``).split(/[,\s]+/).map(part => part.trim()).filter(Boolean)
        if (tokens.length === 0) return new Set(this.roster.items.map(item => item.id))
        return new Set(tokens)
      }

      currentRules() {
        return readRuleRows(this.form.field(`modelRulesText`).text)
      }

      commitRules(nextRules) {
        this.form.actions().edit(`modelRulesText`, JSON.stringify(nextRules))
      }

      toggleRule(provider, model, next) {
        const rules = this.currentRules()
        const index = rules.findIndex(item => item.provider === provider && item.model === model)
        if (next) {
          if (index >= 0) return
          this.commitRules([...rules, { provider, model, triggerTokens: null, retainPercent: null }])
        } else if (index >= 0) {
          this.commitRules(rules.filter(item => !(item.provider === provider && item.model === model)))
        }
      }

      addManualRule(provider, model) {
        if (provider === `` || model === ``) return `missingModel`
        const rules = this.currentRules()
        if (rules.some(item => item.provider === provider && item.model === model)) return `duplicate`
        this.commitRules([...rules, { provider, model, triggerTokens: null, retainPercent: null }])
        return null
      }

      updateRule(index, patch) {
        const rules = this.currentRules().map((rule, i) => (i === index ? { ...rule, ...patch } : rule))
        this.commitRules(rules)
      }

      removeRule(index) {
        const removed = this.currentRules()[index]
        if (removed === undefined) return
        this.commitRules(this.currentRules().filter(
          item => !(item.provider === removed.provider && item.model === removed.model),
        ))
      }

      resetRules() {
        this.form.actions().resetField(`modelRulesText`)
      }

      projection() {
        const field = this.form.field(`presetsText`)
        const selected = this.selectedIds(field.text)
        const rulesField = this.form.field(`modelRulesText`)
        const parsedRules = parseRuleRows(rulesField.text)
        const editableKnown = this.hostStatus.available === true && Array.isArray(this.hostStatus.editablePresets)
        return {
          ...this.form.shell(),
          thresholdPercent: this.form.field(`thresholdPercent`),
          retainPercent: this.form.field(`retainPercent`),
          presets: {
            ...field,
            loading: this.roster.status === `loading`,
            error: this.roster.error,
            items: this.roster.items.map(item => ({
              id: item.id,
              name: item.name ?? ``,
              description: item.description ?? ``,
              broken: Boolean(item.broken),
              checked: selected.has(item.id),
              editable: !editableKnown || this.hostStatus.editablePresets.includes(item.id),
            })),
          },
          modelRules: {
            text: rulesField.text,
            overridden: rulesField.overridden,
            invalid: rulesField.invalid,
            parseError: parsedRules.error,
            rules: parsedRules.rules,
          },
          hostStatus: this.hostStatus,
          catalog: {
            status: this.catalog.status,
            error: this.catalog.error,
            groups: this.catalog.groups,
          },
        }
      }

      togglePreset(id, next) {
        const text = this.form.field(`presetsText`).text
        const selected = this.selectedIds(text)
        if (next) selected.add(id)
        else selected.delete(id)
        if (selected.size === 0) return
        const known = this.roster.items.map(item => item.id).filter(pid => selected.has(pid))
        const extras = [...selected].filter(pid => !this.roster.items.some(item => item.id === pid))
        this.form.actions().edit(`presetsText`, [...known, ...extras].join(`,`))
      }

      selectAllPresets() {
        const editableKnown = this.hostStatus.available === true && Array.isArray(this.hostStatus.editablePresets)
        const ids = this.roster.items
          .filter(item => !item.broken && (!editableKnown || this.hostStatus.editablePresets.includes(item.id)))
          .map(item => item.id)
        if (ids.length === 0) return
        this.form.actions().edit(`presetsText`, ids.join(`,`))
      }

      resetPresets() {
        this.form.actions().resetField(`presetsText`)
      }

      inject() {
        // Slot hooks are injected as `use${Capitalize(key)}`: `card` -> `useCard`.
        return {
          hooks: { card: this.store },
          ...this.form.actions(),
          togglePreset: (id, next) => this.togglePreset(id, next),
          selectAllPresets: () => this.selectAllPresets(),
          resetPresets: () => this.resetPresets(),
          toggleRule: (provider, model, next) => this.toggleRule(provider, model, next),
          addManualRule: (provider, model) => this.addManualRule(provider, model),
          updateRule: (index, patch) => this.updateRule(index, patch),
          removeRule: index => this.removeRule(index),
          resetRules: () => this.resetRules(),
          refreshStatus: () => this.refreshStatus(),
          retryLists: () => {
            void this.loadRoster()
            void this.loadCatalog()
            void this.refreshStatus()
          },
        }
      }

      dispose() {
        this.disposed = true
        this.form.dispose()
      }
    }

    const NS = `settings.compaction-tuner`
    const NAMESPACE = `compaction-ratio`
    const inject = [`slots`, `locale`, `configForms`, `remote`, `remote.agentPresets`, `remote.models`]

    function apply(ctx) {
      const t = ctx.locale.bind(NS)
      ctx.effect(() => ctx.locale.register(NS, { zh, en }), `compaction-tuner: dictionaries`)

      const controller = new CompactionRatioController(ctx, ctx.configForms.get(NAMESPACE))
      ctx.effect(() => () => controller.dispose(), `compaction-tuner: form subscription`)

      ctx.effect(
        () => ctx.configForms.whileServed([NAMESPACE], served =>
          ctx.slots.inject(`plugins.item`, () => ctx.slots.register({
            name: `plugins.item`,
            id: `compaction-ratio`,
            order: 60,
            label: () => t(`title`),
            locale: NS,
            inject: () => controller.inject(),
          }, CompactionRatioCard)),
        ),
        `compaction-tuner: settings page`,
      )
      // Also expose the page in the Settings sidebar, next to the built-in
      // settings of the app (plugins.item is the Plugins-page configuration list).
      ctx.effect(
        () => ctx.configForms.whileServed([NAMESPACE], served =>
          ctx.slots.inject(`settings.section`, () => ctx.slots.register({
            name: `settings.section`,
            id: `compaction-ratio`,
            order: 60,
            label: () => t(`title`),
            locale: NS,
            inject: () => controller.inject(),
          }, CompactionRatioCard)),
        ),
        `compaction-tuner: settings section`,
      )

      ctx.effect(() => {
        const refreshCatalog = () => { void controller.loadCatalog() }
        const events = [
          `llm/adapters-updated`, `llm/models-updated`, `settings/document-updated`,
          `credentials/record-updated`, `credentials/reference-updated`,
        ]
        const offs = []
        for (const event of events) {
          try {
            const off = ctx.remote.$on(event, refreshCatalog)
            if (typeof off === `function`) offs.push(off)
          } catch {}
        }
        let offReset
        if (typeof ctx.on === `function`) {
          offReset = ctx.on(`connection/reset`, () => {
            void controller.loadRoster()
            void controller.loadCatalog()
            void controller.refreshStatus()
          })
        }
        return () => {
          for (const off of offs) {
            try { off() } catch {}
          }
          if (typeof offReset === `function`) {
            try { offReset() } catch {}
          }
        }
      }, `compaction-tuner: refresh events`)
    }

    exports.NS = NS
    exports.apply = apply
    exports.inject = inject
    exports._test = { parseRuleRows, readRuleRows, settingsModelRulesField, settingsNumberRangeField }
    return module.exports
  },
})
