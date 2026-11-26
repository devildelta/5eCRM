(function () {
  'use strict';

  function createHitPointsView(dependencies) {
    if (!dependencies || typeof dependencies !== 'object') {
      throw new Error('Hit point view dependencies are incomplete.');
    }
    const state = dependencies.state;
    const hitPoints = dependencies.hitPoints;
    const resourceIcons = dependencies.resourceIcons;
    const t = dependencies.t;
    const setText = dependencies.setText;
    const createElement = dependencies.createElement;
    const resourceState = dependencies.resourceState;
    const currentResources = dependencies.currentResources;
    const classBuilderMetadataFromResources = dependencies.classBuilderMetadataFromResources;
    const saveHitPointStates = dependencies.saveHitPointStates;
    let isCollapsed = false;
    let isIncreaseMode = true;

    if (!state || !hitPoints || !resourceIcons || typeof resourceIcons.create !== 'function' ||
      typeof t !== 'function' || typeof setText !== 'function' ||
      typeof createElement !== 'function' || typeof resourceState !== 'function' ||
      typeof currentResources !== 'function' || typeof classBuilderMetadataFromResources !== 'function' ||
      typeof saveHitPointStates !== 'function') {
      throw new Error('Hit point view dependencies are incomplete.');
    }

    function getState() {
      if (!state.character) return null;
      if (!Object.prototype.hasOwnProperty.call(state.hitPointStates, state.character)) {
        state.hitPointStates[state.character] = hitPoints.createState();
      }
      return state.hitPointStates[state.character];
    }

    function calculateBaseMaximum(hitPointState) {
      const metadata = classBuilderMetadataFromResources(currentResources());
      if (!metadata || !metadata.abilityScores) return null;
      return hitPoints.calculateBaseMaximum(
        metadata.classConfigs,
        metadata.abilityScores.con,
        hitPointState.perLevelOffset,
        hitPointState.constantOffset
      );
    }

    function calculateMaximum(hitPointState) {
      const baseMaximum = calculateBaseMaximum(hitPointState);
      return baseMaximum === null ? null : hitPoints.calculateMaximum(baseMaximum, hitPointState);
    }

    function createModifierTag(type, modifier, index) {
      const item = createElement('span', 'hp-modifier-tag-item');
      item.setAttribute('role', 'listitem');
      const amount = typeof modifier === 'number' ? modifier : modifier.amount;
      const text = (amount > 0 ? '+' : '') + String(amount);
      const tag = createElement('button', 'hp-modifier-tag', text);
      tag.type = 'button';
      tag.dataset.action = 'remove-hit-point-modifier';
      tag.dataset.type = type;
      if (index !== null) tag.dataset.index = String(index);
      if (type === 'temporary') {
        tag.classList.add('hp-modifier-tag-temporary');
      } else {
        tag.classList.add(amount > 0 ? 'hp-modifier-tag-positive' : 'hp-modifier-tag-negative');
      }
      tag.setAttribute('aria-label', t('hpModifierRemoveAriaTemplate', {
        modifier: t(type === 'temporary' ? 'hpTemporaryAriaTemplate' : 'hpMaximumModifierAriaTemplate', { amount: text })
      }));
      item.appendChild(tag);
      return item;
    }

    function renderModifierTags(container, hitPointState, type) {
      container.replaceChildren();
      if (type === 'temporary') {
        container.parentElement.classList.toggle(
          'has-temporary-modifiers',
          Boolean(hitPointState && hitPointState.temporary !== null)
        );
      } else if (type === 'maximum') {
        container.parentElement.classList.toggle(
          'has-maximum-modifiers',
          Boolean(hitPointState && hitPointState.maximumModifiers.length > 0)
        );
      }
      if (!hitPointState) return;
      if (type === 'temporary' && hitPointState.temporary !== null) {
        container.appendChild(createModifierTag('temporary', hitPointState.temporary, null));
      }
      if (type === 'maximum') {
        hitPointState.maximumModifiers.forEach(function (modifier, index) {
          container.appendChild(createModifierTag('maximum', modifier, index));
        });
      }
    }

    function createAction(label, action, amount, ariaLabel, className) {
      const button = createElement('button', 'btn ' + className + ' hp-rotor-action', label);
      button.type = 'button';
      button.dataset.action = action;
      if (amount !== null) button.dataset.amount = String(amount);
      button.setAttribute('aria-label', ariaLabel);
      return button;
    }

    function renderOperationButtons(maximum, canAdjustCurrent) {
      const container = document.getElementById('hitPointOperationGrid');
      const amounts = hitPoints.adjustmentAmounts(maximum);
      container.replaceChildren();
      amounts.forEach(function (amount) {
        const adjustment = createAction(
          String(amount),
          'adjust-hit-points',
          amount,
          t(isIncreaseMode ? 'hpIncreaseAmountAriaTemplate' : 'hpDecreaseAmountAriaTemplate', { amount: amount }),
          isIncreaseMode ? 'btn-outline-success' : 'btn-outline-danger'
        );
        adjustment.disabled = !canAdjustCurrent;
        container.appendChild(adjustment);
      });
    }

    function renderQuickActions(canAdjustCurrent, canClearModifiers) {
      const container = document.getElementById('hitPointQuickActions');
      container.replaceChildren();
      const zero = createAction('0', 'set-hit-points-zero', null, t('hpDecreaseZeroAria'), 'btn-danger');
      const maximumButton = createAction('', 'reset-hit-points', null, t('hpResetAria'), 'btn-primary');
      maximumButton.classList.add('hp-quick-action-symbol');
      maximumButton.title = t('hpSetMaximum');
      maximumButton.appendChild(resourceIcons.create('resource-reset'));
      const clearModifiersButton = createAction(
        '×',
        'clear-hit-point-modifiers',
        null,
        t('hpClearModifiersAria'),
        'btn-warning'
      );
      clearModifiersButton.classList.add('hp-quick-action-symbol');
      clearModifiersButton.title = t('hpClearModifiers');
      const nextMode = isIncreaseMode ? 'hpAdjustmentModeDecrease' : 'hpAdjustmentModeIncrease';
      const mode = isIncreaseMode ? 'hpAdjustmentModeIncrease' : 'hpAdjustmentModeDecrease';
      const signToggle = createAction(
        isIncreaseMode ? '+' : '−',
        'toggle-hit-point-adjustment-sign',
        null,
        t('hpAdjustmentModeToggleAriaTemplate', { mode: t(mode), nextMode: t(nextMode) }),
        isIncreaseMode ? 'btn-success' : 'btn-danger'
      );
      signToggle.classList.add('hp-quick-action-symbol');
      signToggle.title = signToggle.getAttribute('aria-label');
      signToggle.setAttribute('aria-pressed', String(isIncreaseMode));

      zero.disabled = !canAdjustCurrent;
      maximumButton.disabled = !canAdjustCurrent;
      clearModifiersButton.disabled = !canClearModifiers;
      signToggle.disabled = !canAdjustCurrent;
      container.append(zero, maximumButton, clearModifiersButton, signToggle);
    }

    function renderModifierActions(hasCharacter, canAddMaximumModifier) {
      const container = document.getElementById('hpModifierActions');
      container.replaceChildren();
      const temporaryButton = createAction(
        t('hpAddTemporary'),
        'open-temporary-hit-points',
        null,
        t('hpAddTemporary'),
        'btn-outline-warning'
      );
      const maximumButton = createAction(
        t('hpAddMaximumModifier'),
        'open-maximum-hit-point-modifier',
        null,
        t('hpAddMaximumModifier'),
        'btn-outline-info'
      );
      temporaryButton.disabled = !hasCharacter;
      maximumButton.disabled = !canAddMaximumModifier;
      container.append(temporaryButton, maximumButton);
    }

    function renderCollapseState() {
      const card = document.querySelector('#hitPointsSection .hp-card');
      const button = document.getElementById('hitPointsCollapseToggle');
      card.classList.toggle('is-collapsed', isCollapsed);
      const label = t(isCollapsed ? 'hpExpand' : 'hpCollapse');
      button.replaceChildren(resourceIcons.create(isCollapsed ? 'hp-expand' : 'hp-collapse'));
      button.title = label;
      button.setAttribute('aria-label', label);
      button.setAttribute('aria-expanded', String(!isCollapsed));
    }

    function toggleCollapsed() {
      isCollapsed = !isCollapsed;
      renderCollapseState();
    }

    function render() {
      const hitPointState = getState();
      const baseMaximum = hitPointState ? calculateBaseMaximum(hitPointState) : null;
      const maximum = hitPointState ? calculateMaximum(hitPointState) : null;
      const section = document.getElementById('hitPointsSection');
      const ready = Boolean(hitPointState && maximum !== null);
      section.classList.toggle('d-none', !ready);
      renderCollapseState();
      const current = hitPointState ? hitPointState.current : null;
      if (hitPointState && maximum !== null && current === null) {
        hitPoints.reset(hitPointState, maximum);
        saveHitPointStates();
      }
      const effectiveCurrent = hitPointState ? hitPointState.current : null;
      const currentCounter = document.getElementById('hitPointsCurrent');
      const maximumCounter = document.getElementById('hitPointsMaximum');
      const maximumText = maximum === null ? '—' : String(maximum);
      const baseMaximumText = baseMaximum === null ? '—' : String(baseMaximum);
      currentCounter.textContent = maximum === null || effectiveCurrent === null ? '—' : String(effectiveCurrent);
      maximumCounter.textContent = maximumText;
      currentCounter.setAttribute('aria-label', maximum === null || effectiveCurrent === null
        ? t('hpUnavailableAria')
        : t('hpCurrentAriaTemplate', { current: effectiveCurrent, maximum: maximumText }));
      maximumCounter.setAttribute('aria-label', baseMaximum === null
        ? t('hpUnavailableAria')
        : t('hpMaximumAriaTemplate', { amount: maximumText, base: baseMaximumText }));
      const currentBand = maximum !== null && effectiveCurrent !== null
        ? resourceState({ current: effectiveCurrent, max: maximum }).countBand
        : null;
      ['green', 'yellow', 'orange', 'red', 'zero'].forEach(function (band) {
        currentCounter.classList.toggle('resource-status-' + band, currentBand === band);
      });
      currentCounter.classList.toggle('hp-over-maximum', maximum !== null && effectiveCurrent !== null && effectiveCurrent > maximum);
      const status = document.getElementById('hitPointsStatus');
      setText(status, maximum !== null && effectiveCurrent !== null && effectiveCurrent > maximum
        ? t('hpOverMaximum')
        : '');
      renderModifierTags(document.getElementById('temporaryHitPointTags'), hitPointState, 'temporary');
      renderModifierTags(document.getElementById('maximumHitPointTags'), hitPointState, 'maximum');

      const hasCharacter = Boolean(state.character);
      const canAdjustCurrent = hasCharacter && ready;
      renderOperationButtons(maximum, canAdjustCurrent);
      const hasHitPointModifiers = Boolean(hitPointState &&
        (hitPointState.temporary !== null || hitPointState.maximumModifiers.length > 0));
      renderQuickActions(canAdjustCurrent, hasCharacter && hasHitPointModifiers);
      renderModifierActions(hasCharacter, hasCharacter &&
        hitPointState.maximumModifiers.length < hitPoints.maximumModifiersLimit);
      document.querySelectorAll('[data-hp-offset]').forEach(function (input) {
        input.disabled = !hitPointState;
      });
      document.getElementById('hitPointsPerLevelOffset').value = hitPointState ? String(hitPointState.perLevelOffset) : '0';
      document.getElementById('hitPointsConstantOffset').value = hitPointState ? String(hitPointState.constantOffset) : '0';
    }

    function openModifierEditor(type, index) {
      if (!state.character) return;
      const hitPointState = getState();
      const isTemporary = type === 'temporary';
      if (!isTemporary && type !== 'maximum') throw new Error('Unsupported hit point modifier type.');
      const storedModifier = isTemporary
        ? hitPointState.temporary
        : index === null ? null : hitPointState.maximumModifiers[index];
      if (!isTemporary && index !== null && storedModifier === undefined) return;
      const modifier = typeof storedModifier === 'object' && storedModifier !== null
        ? storedModifier.amount
        : storedModifier;
      state.hitPointsEditor = { type: type, index: isTemporary ? null : index };

      const titleKey = isTemporary
        ? 'hpModifierAddTemporaryTitle'
        : modifier ? 'hpModifierEditMaximumTitle' : 'hpModifierAddMaximumTitle';
      const amountInput = document.getElementById('hitPointsModifierAmount');
      setText(document.getElementById('hitPointsModifierTitle'), t(titleKey));
      setText(document.getElementById('hitPointsModifierAmountLabel'),
        t(isTemporary ? 'hpModifierTemporaryAmountLabel' : 'hpModifierMaximumAmountLabel'));
      if (isTemporary) amountInput.min = '1';
      else amountInput.removeAttribute('min');
      amountInput.removeAttribute('max');
      amountInput.value = isTemporary ? '' : modifier !== null && modifier !== undefined ? String(modifier) : '';
      setText(document.getElementById('hitPointsModifierError'), '');
      state.hitPointsModifierModal.show();
    }

    function requestModifierRemoval(type, index) {
      const hitPointState = getState();
      if (!hitPointState) return;
      if (type === 'temporary' && hitPointState.temporary === null) return;
      if (type === 'maximum' && (!Number.isInteger(index) ||
        index < 0 || index >= hitPointState.maximumModifiers.length)) return;
      if (type === 'all' && hitPointState.temporary === null && hitPointState.maximumModifiers.length === 0) return;
      if (type !== 'temporary' && type !== 'maximum' && type !== 'all') {
        throw new Error('Unsupported hit point modifier type.');
      }

      state.pendingHitPointRemoval = { type: type, index: type === 'maximum' ? index : null };
      const message = type === 'temporary'
        ? 'hpRemoveTemporaryConfirm'
        : type === 'maximum' ? 'hpRemoveMaximumConfirm' : 'hpClearModifiersConfirm';
      setText(document.getElementById('hitPointsRemoveConfirmMessage'), t(message));
      state.hitPointsRemoveConfirmModal.show();
    }

    function confirmRemoval() {
      const pending = state.pendingHitPointRemoval;
      state.pendingHitPointRemoval = null;
      if (!pending) return;
      const hitPointState = getState();
      if (!hitPointState) return;
      let removed;
      if (pending.type === 'temporary') removed = hitPoints.removeTemporary(hitPointState);
      else if (pending.type === 'maximum') removed = hitPoints.removeMaximumModifier(hitPointState, pending.index);
      else if (pending.type === 'all') removed = hitPoints.clearModifiers(hitPointState);
      else throw new Error('Unsupported hit point removal type.');
      if (!removed) {
        if (pending.type === 'all') {
          setText(document.getElementById('hitPointsStatus'), t('hpClearModifiersError'));
        }
        return;
      }
      saveHitPointStates();
      render();
      state.hitPointsRemoveConfirmModal.hide();
    }

    function saveOffset(input) {
      const hitPointState = getState();
      if (!hitPointState) return;
      const perLevelInput = document.getElementById('hitPointsPerLevelOffset');
      const constantInput = document.getElementById('hitPointsConstantOffset');
      const perLevelOffset = Number(perLevelInput.value);
      const constantOffset = Number(constantInput.value);
      const validValues = perLevelInput.value !== '' && constantInput.value !== '' &&
        Number.isSafeInteger(perLevelOffset) && Number.isSafeInteger(constantOffset) &&
        perLevelInput.checkValidity() && constantInput.checkValidity();
      if (!validValues || !hitPoints.setOffsets(hitPointState, perLevelOffset, constantOffset)) {
        input.value = String(input.dataset.hpOffset === 'per-level'
          ? hitPointState.perLevelOffset
          : hitPointState.constantOffset);
        setText(document.getElementById('hitPointsStatus'), t('hpOffsetError'));
        return;
      }
      saveHitPointStates();
      render();
    }

    function handleAction(actionElement) {
      if (actionElement.dataset.action === 'toggle-hit-points-collapse') {
        toggleCollapsed();
        return;
      }
      if (actionElement.dataset.action === 'toggle-hit-point-adjustment-sign') {
        isIncreaseMode = !isIncreaseMode;
        render();
        return;
      }
      const hitPointState = getState();
      if (!hitPointState) return;
      const action = actionElement.dataset.action;
      let changed = false;
      if (action === 'adjust-hit-points') {
        const amount = Number.parseInt(actionElement.dataset.amount, 10);
        if (isIncreaseMode) {
          const maximum = calculateMaximum(hitPointState);
          changed = maximum !== null && hitPoints.increase(hitPointState, amount, maximum);
        } else {
          changed = hitPoints.decrease(hitPointState, amount);
        }
      } else if (action === 'reset-hit-points') {
        const maximum = calculateMaximum(hitPointState);
        changed = maximum !== null && hitPoints.reset(hitPointState, maximum);
      } else if (action === 'set-hit-points-zero') {
        changed = hitPoints.reset(hitPointState, 0);
      } else if (action === 'clear-hit-point-modifiers') {
        requestModifierRemoval('all', null);
        return;
      } else if (action === 'open-temporary-hit-points') {
        openModifierEditor('temporary', null);
        return;
      } else if (action === 'open-maximum-hit-point-modifier') {
        openModifierEditor('maximum', null);
        return;
      } else if (action === 'edit-hit-point-modifier') {
        openModifierEditor(actionElement.dataset.type,
          actionElement.dataset.index === undefined ? null : Number.parseInt(actionElement.dataset.index, 10));
        return;
      } else if (action === 'remove-hit-point-modifier') {
        requestModifierRemoval(
          actionElement.dataset.type,
          actionElement.dataset.index === undefined ? null : Number.parseInt(actionElement.dataset.index, 10)
        );
        return;
      }
      if (!changed) return;
      saveHitPointStates();
      render();
    }

    function submitModifierForm(form) {
      const editor = state.hitPointsEditor;
      if (!editor) throw new Error('Hit point modifier form submitted without editor state.');
      const hitPointState = getState();
      const amountInput = document.getElementById('hitPointsModifierAmount');
      const error = document.getElementById('hitPointsModifierError');
      const amount = Number(amountInput.value);
      if (!form.checkValidity() || !Number.isSafeInteger(amount)) {
        setText(error, t('hpModifierAmountError'));
        amountInput.focus();
        return;
      }
      let result;
      if (editor.type === 'temporary') {
        result = hitPoints.setTemporary(hitPointState, amount)
          ? { ok: true, reason: '' }
          : { ok: false, reason: 'invalid' };
      } else if (editor.type === 'maximum') {
        result = hitPoints.upsertMaximumModifier(hitPointState, amount, editor.index);
      } else {
        throw new Error('Unsupported hit point modifier type.');
      }
      if (!result.ok) {
        const errorKey = result.reason === 'limit-reached' ? 'hpModifierLimitReached' : 'hpModifierAmountError';
        setText(error, t(errorKey));
        return;
      }
      saveHitPointStates();
      render();
      state.hitPointsModifierModal.hide();
    }

    return Object.freeze({
      confirmRemoval: confirmRemoval,
      handleAction: handleAction,
      getState: getState,
      render: render,
      saveOffset: saveOffset,
      submitModifierForm: submitModifierForm
    });
  }

  const app = document.getElementById('crApp');
  if (!app) throw new Error('Unable to initialize the hit point view without the CR page.');
  Object.defineProperty(app, 'hitPointsView', { value: Object.freeze({ create: createHitPointsView }) });
})();
