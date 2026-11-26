const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const flexibleCasting = require('./flexible-casting.js');
const resourcePools = require('./resource-pools.js');
const classResourceCatalog = require('./class-resource-data.js');
const resourceIcons = require('./icons.js');

function sorceryPoints(current, max) {
  return {
    current: current,
    max: max,
    generatedClass: {
      kind: 'class-resource',
      resourceKey: 'class:sorcerer:sorcery-points'
    }
  };
}

function spellSlot(level, current, max) {
  return {
    current: current,
    max: max,
    generatedClass: {
      kind: 'spell-slot',
      slotLevel: level
    }
  };
}

function pactSlot(level, current, max) {
  return {
    current: current,
    max: max,
    generatedClass: {
      kind: 'pact-slot',
      slotLevel: level
    }
  };
}

function resource(current, max, cooldown, generatedClass) {
  return {
    current: current,
    max: max,
    cooldown: cooldown,
    generatedClass: generatedClass
  };
}

test('class resource catalog exports its shared rule data without duplicating consumer definitions', () => {
  assert.ok(Object.isFrozen(classResourceCatalog));
  assert.ok(classResourceCatalog.classPresets.fighter);
  assert.ok(classResourceCatalog.regularSlots[20]);
  const rage = classResourceCatalog.classResourceData.find(function (entry) {
    return entry.classKey === 'barbarian' && entry.key === 'rage';
  });

  assert.ok(rage);
  assert.equal(rage.consumers, classResourceCatalog.sharedPoolConsumers.rage);
  assert.ok(classResourceCatalog.classResourceData.some(function (entry) {
    return entry.classKey === 'sorcerer' && entry.key === 'sorcery-points';
  }));
});

test('CR resource icons expose reusable names and reject unknown icons', () => {
  assert.deepEqual(resourceIcons.names, ['resource-reset', 'resource-use', 'hp-collapse', 'hp-expand']);
  assert.ok(Object.isFrozen(resourceIcons.names));
  assert.throws(function () {
    resourceIcons.create('missing-icon');
  }, /Unsupported CR icon/);
});

test('creation costs follow the 2014 Flexible Casting table', () => {
  assert.deepEqual(
    [1, 2, 3, 4, 5].map(flexibleCasting.slotCreationCost),
    [2, 3, 5, 6, 7]
  );
  assert.equal(flexibleCasting.slotCreationCost(0), null);
  assert.equal(flexibleCasting.slotCreationCost(6), null);
});

test('resource pool actions reject display-only and accumulative pools where appropriate', () => {
  const resources = [
    resource(2, 3, '短休'),
    resource(1, 1, 'NO'),
    resource(2, 4, '長休', { accumulative: true })
  ];

  assert.equal(resourcePools.use(resources, 0), true);
  assert.equal(resources[0].current, 1);
  assert.equal(resourcePools.use(resources, 1), false);
  assert.equal(resourcePools.use(resources, 2), false);
  assert.equal(resourcePools.setCount(resources, 1, 0), false);
  assert.equal(resourcePools.setCount(resources, 2, 0), false);
  assert.equal(resourcePools.reset(resources, 1), false);
  assert.equal(resourcePools.reset(resources, 2), false);
  assert.equal(resourcePools.setCount(resources, 0, 3), true);
  assert.equal(resourcePools.reset(resources, 0), true);
  assert.equal(resources[0].current, 3);
});

test('accumulative pool adjustments stay within available capacity', () => {
  const resources = [resource(2, 4, '長休', { accumulative: true })];

  assert.equal(resourcePools.adjustAccumulative(resources, 0, 'gain', 2), true);
  assert.equal(resources[0].current, 4);
  assert.equal(resourcePools.adjustAccumulative(resources, 0, 'gain', 1), false);
  assert.equal(resourcePools.adjustAccumulative(resources, 0, 'spend', 3), true);
  assert.equal(resources[0].current, 1);
  assert.equal(resourcePools.adjustAccumulative(resources, 0, 'spend', 2), false);
});

test('cooldown recovery preserves partial recovery, reset targets, and hit-die recovery', () => {
  const resources = [
    resource(1, 4, '短休'),
    resource(1, 4, '長休', { shortRestRecovery: 2 }),
    resource(0, 5, '長休', { longRestResetTo: 1 }),
    resource(1, 6, '長休', { kind: 'hit-dice' }),
    resource(0, 2, 'NO')
  ];
  const isHitDieResource = function (entry) {
    return Boolean(entry.generatedClass && entry.generatedClass.kind === 'hit-dice');
  };

  assert.deepEqual(resourcePools.resetCooldown(resources, '短休', isHitDieResource), [0, 1]);
  assert.deepEqual(resources.map(function (entry) { return entry.current; }), [4, 3, 0, 1, 0]);
  assert.deepEqual(resourcePools.resetCooldown(resources, '長休', isHitDieResource), [1, 2, 3]);
  assert.deepEqual(resources.map(function (entry) { return entry.current; }), [4, 4, 1, 4, 0]);
});

test('available levels include only existing standard spell slots from levels 1 to 5', () => {
  const resources = [
    spellSlot(3, 1, 2),
    pactSlot(1, 1, 1),
    spellSlot(1, 1, 2),
    spellSlot(6, 1, 1),
    spellSlot(2, 0, 0),
    spellSlot(1, 0, 1),
    spellSlot(5, 1, 1)
  ];

  assert.deepEqual(
    flexibleCasting.availableSlotEntries(resources).map(entry => [entry.level, entry.index]),
    [[1, 2], [3, 0], [5, 6]]
  );
});

test('points-to-slot requires enough points and room under the slot maximum', () => {
  const points = sorceryPoints(3, 5);
  const slot = spellSlot(2, 1, 2);

  assert.deepEqual(flexibleCasting.getAvailability(points, slot, 2), {
    pointsToSlot: true,
    slotToPoints: true
  });
  assert.equal(flexibleCasting.convertPointsToSlot(points, slot, 2), true);
  assert.equal(points.current, 0);
  assert.equal(slot.current, 2);
  assert.equal(flexibleCasting.getAvailability(points, slot, 2).pointsToSlot, false);
  assert.equal(flexibleCasting.convertPointsToSlot(points, slot, 2), false);
});

test('resource pool manager applies Flexible Casting to the selected resources', () => {
  const resources = [
    sorceryPoints(5, 5),
    spellSlot(2, 0, 1),
    pactSlot(2, 1, 1)
  ];

  assert.equal(resourcePools.convertFlexibleCasting(resources, 'points-to-slot', 0, 1, 2), true);
  assert.deepEqual(resources.map(function (entry) { return entry.current; }), [2, 1, 1]);
  assert.equal(resourcePools.convertFlexibleCasting(resources, 'slot-to-points', 0, 1, 2), true);
  assert.deepEqual(resources.map(function (entry) { return entry.current; }), [4, 0, 1]);
});

test('slot-to-points grants points equal to slot level without exceeding the pool maximum', () => {
  const points = sorceryPoints(4, 7);
  const slot = spellSlot(3, 1, 2);

  assert.equal(flexibleCasting.convertSlotToPoints(points, slot, 3), true);
  assert.equal(points.current, 7);
  assert.equal(slot.current, 0);
  assert.equal(flexibleCasting.getAvailability(points, spellSlot(3, 1, 2), 3).slotToPoints, false);
  assert.equal(flexibleCasting.convertSlotToPoints(points, spellSlot(3, 1, 2), 3), false);
});

test('conversions reject pact slots, mismatched levels, and invalid resource counts', () => {
  const points = sorceryPoints(5, 5);
  const pact = pactSlot(1, 1, 1);
  const mismatchedSlot = spellSlot(2, 1, 1);
  const invalidPoints = sorceryPoints(6, 5);

  assert.equal(flexibleCasting.convertSlotToPoints(points, pact, 1), false);
  assert.equal(flexibleCasting.convertPointsToSlot(points, mismatchedSlot, 1), false);
  assert.equal(flexibleCasting.getAvailability(invalidPoints, spellSlot(1, 0, 1), 1).pointsToSlot, false);
  assert.equal(flexibleCasting.getAvailability(points, spellSlot(1, 0, 1), 1).slotToPoints, false);
});

test('both CR locale files contain Flexible Casting action labels', () => {
  ['zh-HK', 'zh-TW'].forEach(function (locale) {
    const localePath = path.join(__dirname, 'locales', locale + '.json');
    const messages = JSON.parse(fs.readFileSync(localePath, 'utf8'));
    assert.ok(messages.sorceryPointsToSlotAriaTemplate);
    assert.ok(messages.spellSlotToSorceryPointsAriaTemplate);
    assert.ok(messages.sorceryConvertSlotLabel);
  });
});

test('both CR locales contain hit point rotor and configuration labels', () => {
  ['zh-HK', 'zh-TW'].forEach(function (locale) {
    const localePath = path.join(__dirname, 'locales', locale + '.json');
    const messages = JSON.parse(fs.readFileSync(localePath, 'utf8'));
    assert.ok(messages.hpHeading);
    assert.ok(messages.hpCollapse);
    assert.ok(messages.hpExpand);
    assert.ok(messages.hpModifierLimitReached);
    assert.ok(messages.hpModifierMaximumAmountLabel);
    assert.ok(messages.hpActionsAria);
    assert.ok(messages.hpQuickActionsAria);
    assert.ok(messages.hpAdjustmentModeIncrease);
    assert.ok(messages.hpAdjustmentModeDecrease);
    assert.ok(messages.hpAdjustmentModeToggleAriaTemplate);
    assert.ok(messages.hpDecreaseAmountAriaTemplate);
    assert.ok(messages.hpIncreaseAmountAriaTemplate);
    assert.ok(messages.hpSetMaximum);
    assert.ok(messages.hpClearModifiers);
    assert.ok(messages.hpClearModifiersAria);
    assert.ok(messages.hpClearModifiersConfirm);
    assert.ok(messages.hpClearModifiersError);
    assert.ok(messages.hpAddTemporary);
    assert.ok(messages.hpMaximumModifierAriaTemplate);
    assert.ok(messages.hpModifierRemoveAriaTemplate);
    assert.ok(messages.hpRemoveMaximumConfirm);
  });
});

test('CR page places the HP rotor below character info and keeps HP offset settings in management', () => {
  const htmlPath = path.resolve(__dirname, '..', '..', 'cr.html');
  const html = fs.readFileSync(htmlPath, 'utf8');
  const characterInfoPosition = html.indexOf('</header>');
  const hpSectionPosition = html.indexOf('id="hitPointsSection"');
  const resourcePosition = html.indexOf('id="skillList"');
  const hitPointsViewPosition = html.indexOf('src/cr/hit-points-view.js');
  const classResourceDataPosition = html.indexOf('src/cr/class-resource-data.js');
  const iconsPosition = html.indexOf('src/cr/icons.js');
  const controllerPosition = html.indexOf('src/cr/page-controller.js');
  const configSectionPosition = html.indexOf('data-section-panel="configuration"');
  const classRowsPosition = html.indexOf('id="classRows"');
  const hpCardMarkup = html.slice(hpSectionPosition, resourcePosition);
  const configurationMarkup = html.slice(configSectionPosition, html.indexOf('data-section-panel="tce"'));
  const hpOperationsPosition = hpCardMarkup.indexOf('id="hitPointOperationGrid"');
  const hpQuickActionsPosition = hpCardMarkup.indexOf('id="hitPointQuickActions"');
  const hpModifierActionsPosition = hpCardMarkup.indexOf('class="hp-card-modifier-actions');

  assert.ok(characterInfoPosition < hpSectionPosition && hpSectionPosition < resourcePosition);
  assert.ok(hitPointsViewPosition >= 0 && hitPointsViewPosition < controllerPosition);
  assert.ok(classResourceDataPosition >= 0 && classResourceDataPosition < controllerPosition);
  assert.ok(iconsPosition >= 0 && iconsPosition < controllerPosition);
  assert.match(hpCardMarkup, /class="hp-section mb-4 d-none"/);
  assert.doesNotMatch(html, /id="currentLabel"/);
  assert.match(hpCardMarkup, /id="hitPointsCollapseToggle" class="btn hp-collapse-toggle" type="button" data-action="toggle-hit-points-collapse"[^>]*aria-controls="hitPointsCardBody"[^>]*aria-expanded="true"/);
  assert.match(hpCardMarkup, /id="hitPointsCardBody" class="card-body hp-card-body"/);
  assert.ok(hpOperationsPosition < hpQuickActionsPosition && hpQuickActionsPosition < hpModifierActionsPosition);
  assert.ok(configSectionPosition < classRowsPosition);
  assert.match(html, /id="hitPointOperationGrid" class="hp-operation-grid/);
  assert.match(hpCardMarkup, /class="input-group hp-input-group"/);
  assert.match(hpCardMarkup, /id="hitPointQuickActions" class="hp-quick-actions mt-3"[^>]*data-i18n-aria-label="hpQuickActionsAria"/);
  assert.match(hpCardMarkup, /id="hpModifierActions" class="hp-card-modifier-actions mt-3"/);
  assert.match(hpCardMarkup, /id="hitPointsMaximum" class="hp-counter"/);
  assert.match(hpCardMarkup, /<div class="input-group-text hp-value-group hp-current-group">\s*<output id="hitPointsCurrent" class="hp-counter" aria-live="polite"><\/output>\s*<\/div>/);
  assert.match(hpCardMarkup, /<div class="input-group-text hp-value-group hp-maximum-group">\s*<output id="hitPointsMaximum" class="hp-counter"><\/output>\s*<\/div>\s*<div id="maximumHitPointModifierBox" class="hp-maximum-modifier-box">\s*<div id="temporaryHitPointTags" class="hp-tags hp-value-tags hp-temporary-tags" role="list"><\/div>\s*<div id="maximumHitPointTags"/);
  assert.match(hpCardMarkup, /id="temporaryHitPointTags" class="hp-tags hp-value-tags hp-temporary-tags"/);
  assert.match(hpCardMarkup, /id="maximumHitPointTags" class="hp-tags hp-value-tags hp-maximum-tags"/);
  assert.doesNotMatch(hpCardMarkup, /data-bs-toggle="dropdown"|dropdown-toggle/);
  assert.doesNotMatch(hpCardMarkup, /data-hp-offset/);
  const hitPointsView = fs.readFileSync(path.join(__dirname, 'hit-points-view.js'), 'utf8');
  assert.match(hitPointsView, /function renderModifierActions\([\s\S]*'open-temporary-hit-points'[\s\S]*'open-maximum-hit-point-modifier'[\s\S]*container\.append\(temporaryButton, maximumButton\)/);
  assert.match(configurationMarkup, /data-hp-offset="per-level"/);
  assert.match(configurationMarkup, /data-hp-offset="constant"/);
  assert.doesNotMatch(html, /id="hitPointsModifierSource"|max="99999"/);
  assert.match(html, /id="hitPointsRemoveConfirmModal"/);
  assert.match(html, /src\/cr\/hit-points\.js\?v=/);
  assert.match(html, /src\/cr\/hit-points-view\.js\?v=/);
  assert.match(html, /src\/cr\/icons\.js\?v=/);
});

test('other resources use the shared compact control while accumulative rows span the grid', () => {
  const cssPath = path.resolve(__dirname, '..', 'cr.css');
  const css = fs.readFileSync(cssPath, 'utf8');
  const controller = fs.readFileSync(path.join(__dirname, 'page-controller.js'), 'utf8');

  assert.match(controller, /function createMagicItemResourceControl\(resource, index\)\s*\{\s*return createResourceControl\(resource, index, displayResourceName\(resource\)\);/);
  assert.match(controller, /const isOtherGroup = groupType === 'other';[\s\S]*const isCompactGroup = [^\n]*isOtherGroup;/);
  assert.match(controller, /: isOtherGroup\s*\?\s*createResourceControl\(item\.resource, item\.index, displayResourceName\(item\.resource\)\)/);
  assert.match(controller, /function createResourceControl\([\s\S]*?if \(resourcePools\.isAccumulativeResource\(resource\)\) \{\s*const row = createResourceRow\(resource, index\)/);
  assert.match(css, /\.class-resource-grid-horizontal > \.resource-row\s*\{\s*flex: 1 1 100%;/);
});

test('narrow character-sheet controls retain hit-die sizing and wrap the HP rotor accessibly', () => {
  const cssPath = path.resolve(__dirname, '..', 'cr.css');
  const css = fs.readFileSync(cssPath, 'utf8');
  const controllerPath = path.join(__dirname, 'page-controller.js');
  const controller = fs.readFileSync(controllerPath, 'utf8');
  const hitPointsViewPath = path.join(__dirname, 'hit-points-view.js');
  const hitPointsView = fs.readFileSync(hitPointsViewPath, 'utf8');

  assert.doesNotMatch(css, /#currentLabel/);
  assert.doesNotMatch(controller, /getElementById\('currentLabel'\)/);
  assert.match(css, /\.single-compact-resource\.hit-dice-grid \.hit-die-control\s*\{\s*--resource-button-size: clamp\(1\.75rem, 12\.5vw, 2\.5rem\);/);
  assert.match(css, /\.card-header\.hp-card-header\s*\{[^}]*padding: 0\.25rem 0\.75rem;[^}]*align-items: center;/);
  assert.match(css, /\.hp-input-group\s*\{[^}]*width: min\(100%, 21rem\);[^}]*font-size: 2\.25rem;/);
  assert.match(css, /\.hp-value-tags\s*\{[^}]*flex: 1 1 0;/);
  assert.match(css, /\.hp-maximum-group\s*\{[^}]*gap: 0\.2rem;/);
  assert.match(css, /\.hp-maximum-tags\s*\{[^}]*gap: 0\.05rem;/);
  assert.match(css, /\.hp-maximum-tags \.hp-modifier-tag\s*\{[^}]*height: 2\.7rem;[^}]*padding-inline: 0\.04em;[^}]*font-size: 0\.6em;/);
  assert.match(css, /\.hp-temporary-tags \.hp-modifier-tag\s*\{[^}]*height: 2\.7rem;[^}]*padding-inline: 0\.04em;[^}]*font-size: 0\.6em;/);
  assert.match(css, /\.hp-operation-grid\s*\{[^}]*width: min\(100%, 21rem\);[^}]*grid-template-columns: repeat\(auto-fit, minmax\(2\.75rem, 1fr\)\);[^}]*margin-inline: auto;/);
  assert.match(css, /\.hp-rotor-action\s*\{[^}]*min-height: 2\.75rem;[^}]*font-size: 1\.1rem;/);
  assert.match(css, /\.hp-operation-grid > \.hp-rotor-action\s*\{[^}]*min-height: 2\.75rem;[^}]*padding: 0\.25rem 0\.2rem;[^}]*font-size: 1\.1rem;/);
  assert.match(css, /@container \(max-width: 22rem\)\s*\{\s*\.hp-operation-grid\s*\{\s*grid-template-columns: repeat\(4, minmax\(0, 1fr\)\);/);
  assert.match(css, /@container \(max-width: 28rem\)\s*\{\s*#hitPointOperationGrid > \.hp-rotor-action\s*\{\s*padding: 0\.25rem 0\.1rem;/);
  assert.match(hitPointsView, /'adjust-hit-points',\s*amount,[\s\S]*isIncreaseMode \? 'btn-outline-success' : 'btn-outline-danger'/);
  assert.match(hitPointsView, /createAction\('0', 'set-hit-points-zero',[^,]*,[^,]*, 'btn-danger'\)/);
  assert.match(hitPointsView, /'clear-hit-point-modifiers',[\s\S]*'btn-warning'/);
  assert.match(hitPointsView, /type === 'all'[\s\S]*'hpClearModifiersConfirm'[\s\S]*pending\.type === 'all'[\s\S]*hitPoints\.clearModifiers\(hitPointState\)/);
  assert.match(hitPointsView, /action === 'clear-hit-point-modifiers'\)\s*\{\s*requestModifierRemoval\('all', null\);\s*return;/);
  assert.match(hitPointsView, /function renderQuickActions\([\s\S]*'toggle-hit-point-adjustment-sign'[\s\S]*isIncreaseMode \? 'btn-success' : 'btn-danger'[\s\S]*signToggle\.setAttribute\('aria-pressed', String\(isIncreaseMode\)\)[\s\S]*container\.append\(zero, maximumButton, clearModifiersButton, signToggle\)/);
  assert.match(css, /\.hp-operation-grid \.hp-rotor-action:hover:not\(:disabled\),\s*\.hp-quick-actions \.hp-rotor-action:hover:not\(:disabled\)\s*\{\s*transform: none;/);
  assert.match(hitPointsView, /if \(actionElement\.dataset\.action === 'toggle-hit-point-adjustment-sign'\)\s*\{\s*isIncreaseMode = !isIncreaseMode;\s*render\(\);/);
  assert.match(hitPointsView, /if \(action === 'adjust-hit-points'\)\s*\{[\s\S]*if \(isIncreaseMode\)\s*\{[\s\S]*hitPoints\.increase\([\s\S]*\} else \{\s*changed = hitPoints\.decrease/);
  assert.match(css, /\.hp-maximum-modifier-box\s*\{[^}]*grid-column: 1 \/ -1;[^}]*grid-row: 2;[^}]*justify-content: flex-start;[^}]*gap: 0\.1rem;/);
  assert.match(css, /\.hp-maximum-modifier-box:not\(\.has-maximum-modifiers\):not\(\.has-temporary-modifiers\)\s*\{\s*display: none;/);
  assert.match(css, /\.hp-maximum-tags\s*\{[^}]*flex-wrap: nowrap;[^}]*justify-content: safe flex-end;/);
  assert.match(css, /\.hp-temporary-tags\s*\{[^}]*flex: 0 0 auto;[^}]*max-width: 100%;[^}]*overflow: visible;/);
  assert.doesNotMatch(css, /\.hp-maximum-tags\.has-maximum-modifiers::(?:before|after)/);
  assert.match(css, /\.hp-value-group\s*\{[^}]*padding: 0\.25rem 0\.45rem;/);
  assert.doesNotMatch(css, /\.hp-maximum-group\s*\{[^}]*padding-inline:/);
  assert.match(css, /\.hp-current-group\s*\{[^}]*justify-content: flex-start;/);
  assert.match(css, /\.hp-maximum-group\s*\{[^}]*justify-content: flex-end;/);
  assert.match(css, /\.hp-modifier-tag\s*\{[^}]*padding: 0\.08em 0\.3em;[^}]*border-radius: 0\.35rem;/);
  assert.match(css, /\.hp-card\.is-collapsed \.hp-card-body > :not\(\.hp-input-group\)\s*\{\s*display: none;/);
  assert.match(css, /\.hp-card\.is-collapsed \.hp-input-group \.hp-maximum-modifier-box\s*\{\s*display: none !important;/);
  assert.match(hitPointsView, /container\.parentElement\.classList\.toggle\(\s*'has-temporary-modifiers',\s*Boolean\(hitPointState && hitPointState\.temporary !== null\)\s*\)/);
  assert.match(hitPointsView, /container\.parentElement\.classList\.toggle\(\s*'has-maximum-modifiers',\s*Boolean\(hitPointState && hitPointState\.maximumModifiers\.length > 0\)\s*\)/);
  assert.match(hitPointsView, /createAction\('', 'reset-hit-points'[\s\S]*maximumButton\.title = t\('hpSetMaximum'\)[\s\S]*resourceIcons\.create\('resource-reset'\)/);
  assert.match(css, /\.hp-quick-actions\s*\{[^}]*display: grid;[^}]*grid-template-columns: repeat\(4, minmax\(0, 1fr\)\);[^}]*gap: 0\.35rem;/);
  assert.match(css, /\.hp-card-modifier-actions\s*\{[^}]*grid-template-columns: repeat\(2, minmax\(0, 1fr\)\);[^}]*gap: 0\.35rem;/);
  assert.match(css, /\.hp-quick-actions \.hp-rotor-action,\s*\.hp-card-modifier-actions \.hp-rotor-action\s*\{[^}]*min-height: 2\.75rem;[^}]*padding: 0\.25rem 0\.2rem;/);
  assert.match(css, /\.hp-quick-actions \.hp-quick-action-symbol,\s*\.hp-card-modifier-actions \.hp-quick-action-symbol\s*\{[^}]*font-size: 1\.25rem;/);
  assert.match(css, /\.hp-quick-actions \.hp-quick-action-symbol svg,\s*\.hp-card-modifier-actions \.hp-quick-action-symbol svg\s*\{[^}]*width: 1\.2rem;[^}]*height: 1\.2rem;/);
  assert.match(css, /@media \(min-width: 33rem\)\s*\{\s*\.hp-card:not\(\.is-collapsed\) \.hp-card-body\s*\{[^}]*display: grid;[^}]*width: 100%;[^}]*max-width: 40rem;[^}]*grid-template-columns: minmax\(0, 21rem\) minmax\(8rem, 1fr\);[^}]*grid-template-rows: auto auto auto;/);
  assert.match(css, /\.hp-card:not\(\.is-collapsed\) \.hp-input-group\s*\{[^}]*grid-column: 1;[^}]*grid-row: 1 \/ 3;[^}]*grid-template-rows: subgrid;[^}]*row-gap: 0\.2rem;/);
  assert.match(css, /\.hp-card:not\(\.is-collapsed\) \.hp-quick-actions\s*\{[^}]*grid-column: 2;[^}]*grid-row: 1 \/ 3;[^}]*grid-template-columns: repeat\(2, minmax\(0, 1fr\)\);[^}]*grid-template-rows: subgrid;[^}]*row-gap: 0\.2rem;/);
  assert.match(css, /\.hp-card:not\(\.is-collapsed\) \.hp-quick-actions\s*\{[^}]*margin-top: 0 !important;/);
  assert.match(css, /\.hp-card:not\(\.is-collapsed\) \.hp-quick-actions > \.hp-rotor-action\s*\{\s*align-self: stretch;/);
  assert.match(css, /\.hp-card:not\(\.is-collapsed\) \.hp-operation-grid\s*\{[^}]*margin-top: 0 !important;/);
  assert.match(css, /\.hp-card:not\(\.is-collapsed\) \.hp-operation-grid\s*\{[^}]*grid-column: 1;[^}]*grid-row: 3;/);
  assert.match(css, /\.hp-card:not\(\.is-collapsed\) \.hp-card-modifier-actions\s*\{[^}]*grid-column: 2;[^}]*grid-row: 3;[^}]*grid-template-columns: minmax\(0, 1fr\);/);
  assert.match(css, /\.hp-card:not\(\.is-collapsed\) \.hp-card-modifier-actions\s*\{[^}]*margin-top: 0 !important;/);
  assert.match(hitPointsView, /function renderModifierActions\([\s\S]*container\.append\(temporaryButton, maximumButton\)/);
  assert.match(hitPointsView, /hitPoints\.clearModifiers\(hitPointState\)/);
  assert.match(hitPointsView, /function toggleCollapsed\(\)[\s\S]*isCollapsed = !isCollapsed;[\s\S]*renderCollapseState\(\)/);
  assert.match(hitPointsView, /button\.replaceChildren\(resourceIcons\.create\(isCollapsed \? 'hp-expand' : 'hp-collapse'\)\)/);
  assert.match(controller, /action === 'adjust-hit-points' \|\| action === 'toggle-hit-point-adjustment-sign'/);
  assert.match(css, /\.hp-collapse-toggle\s*\{[^}]*border: 0;[^}]*background: transparent;/);
  assert.match(controller, /action === 'set-hit-points-zero' \|\| action === 'clear-hit-point-modifiers' \|\| action === 'open-temporary-hit-points'/);
  assert.match(hitPointsView, /amounts\.forEach\(function \(amount\)[\s\S]*String\(amount\)[\s\S]*container\.appendChild\(adjustment\)/);
});
