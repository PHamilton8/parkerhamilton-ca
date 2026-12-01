import { assertReflow, expect, screenshot, tabTo, test } from './fixtures';

test('Compound Growth calculator, keyboard tabs and chart points', async ({ page, audit }, info) => {
  await page.goto('/work/compound-growth');
  const fixed = page.locator('[data-fixed-recreation]');
  const fixedChart = fixed.locator('#fixed-chart');
  const fixedTabs = fixed.getByRole('tab');
  await expect(fixedTabs.nth(1)).toHaveAttribute('aria-selected', 'true');
  await fixedTabs.nth(1).focus();
  await page.keyboard.press('Home');
  await expect(fixedTabs.first()).toBeFocused();
  await expect(fixed.getByRole('table', { name: 'Fixed projection values' })).toBeVisible();
  await audit('fixed data table');
  await page.keyboard.press('End');
  await expect(fixedTabs.nth(1)).toBeFocused();
  const firstPoint = fixedChart.locator('[tabindex="0"]').first();
  await tabTo(page, firstPoint);
  await page.keyboard.press('Space');
  await expect(fixed.locator('#fixed-point-detail')).toContainText('years invested');
  await tabTo(page, fixedTabs.nth(1), 'Shift+Tab');

  const equal = page.locator('[data-egr-preset="equal-gains"]');
  const experiment = page.locator('[data-egr-preset="compound"]');
  await equal.focus();
  await page.keyboard.press('Space');
  await expect(equal).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('[data-egr-ratio]')).toHaveText('1.00');
  await expect(page.locator('[data-egr-interpretation]')).toHaveText('(equal perceived gains across the two intervals)');
  await audit('equal gains');
  await tabTo(page, experiment);
  await page.keyboard.press('Enter');
  await expect(page.locator('[data-egr-ratio]')).toHaveText('2.61');
  await expect(page.locator('[data-egr-interpretation]')).toHaveText('(correct ratio for the experimental projection)');
  const marker = page.locator('.cg-result__marker').first();
  await marker.click();
  await expect(marker).toHaveClass(/is-selected/);
  await expect(page.locator('#experiment-four-detail')).toContainText('SD');
  await audit('experiment marker selected');
  await page.keyboard.press('Escape');
  await expect(marker).not.toHaveClass(/is-selected/);

  const form = page.locator('[data-explorer-form]');
  const [start, retirement, contribution, annualReturn] = await form.getByRole('spinbutton').all();
  const balance = page.locator('[data-summary-balance]');
  const original = await balance.innerText();
  await start.focus();
  await tabTo(page, retirement);
  await tabTo(page, contribution);
  await tabTo(page, annualReturn);
  await tabTo(page, contribution, 'Shift+Tab');
  await contribution.fill('200');
  await expect(balance).not.toHaveText(original);
  await expect(page.locator('[data-summary-contributions]')).toHaveText('$96,000');

  const table = page.getByRole('table', { name: 'Exploratory projection values', includeHidden: true });
  await start.fill('30');
  await retirement.fill('60');
  await annualReturn.fill('0');
  await expect(page.locator('[data-summary-years]')).toHaveText('30');
  await expect(balance).toHaveText('$72,000');
  await expect(table.locator('tbody tr').last()).toContainText('$72,000');
  const graphTab = page.locator('[data-explorer-view="graph"]');
  await page.locator('[data-explorer-view="table"]').focus();
  await page.keyboard.press('ArrowRight');
  await expect(graphTab).toBeFocused();
  const chart = page.locator('[data-explorer-chart]');
  await expect(chart).toBeVisible();
  await expect(chart.locator('path')).toHaveCount(2);
  await tabTo(page, chart.locator('[tabindex="0"]').first());
  await page.keyboard.press('Enter');
  await expect(page.locator('[data-explorer-point-detail]')).toContainText('Age 30');
  await audit('explorer line graph');
  await screenshot(info, chart, 'compound chart after editing all four inputs');

  await retirement.fill('29');
  await expect(retirement).toHaveAttribute('aria-invalid', 'true');
  expect.soft(await balance.innerText(), 'invalid inputs must clear stale balance').toMatch(/^(?:\s*|—)$/);
  expect.soft(await chart.locator('path').count(), 'invalid inputs must clear stale graph').toBe(0);
  expect.soft(await table.locator('tbody tr').count(), 'invalid inputs must clear stale table').toBe(0);
  await audit('explorer invalid input');
  await retirement.fill('65');
  await expect(retirement).not.toHaveAttribute('aria-invalid');
  await expect(balance).toHaveText('$84,000');
  await expect(chart.locator('path')).toHaveCount(2);
  const assumptions = page.locator('.cg-assumptions');
  const summary = assumptions.locator('summary');
  await expect(summary).toHaveText('Model assumptions');
  await expect(assumptions).not.toHaveAttribute('open');
  await summary.focus();
  await page.keyboard.press('Enter');
  await expect(assumptions).toHaveAttribute('open');
  await expect(assumptions.getByText(/starting invested balance is fixed at/)).toBeVisible();
  await page.keyboard.press('Space');
  await expect(assumptions).not.toHaveAttribute('open');
  await assertReflow(page);
});

test('growth-ratio displayed operand order matches 2.61', async ({ page }, info) => {
  await page.goto('/work/compound-growth');
  const explainer = page.locator('[data-egr-explainer]');
  await expect(explainer.locator('[data-egr-ratio]')).toHaveText('2.61');
  await expect(explainer.locator('.cg-egr__gains')).toHaveText(
    /Later gain\s*27\.8 − 10\.3 = 17\.5\s*÷\s*Earlier gain\s*10\.3 − 3\.6 = 6\.7/,
  );
  await screenshot(info, explainer, 'growth ratio operand order');
  const displayedValues = await explainer.locator('.cg-egr__gains').evaluate((group) =>
    [...group.querySelectorAll('strong')]
      .sort((a, b) => a.getBoundingClientRect().left - b.getBoundingClientRect().left)
      .map((node) => Number(node.textContent?.split('=').at(-1)?.trim())));
  expect(displayedValues).toEqual([17.5, 6.7]);
  expect((displayedValues[0] / displayedValues[1]).toFixed(2)).toBe('2.61');
});

test('Smith Manoeuvre full keyboard traversal, stale results, SVG, table and Reset', async ({ page, audit }, info) => {
  await page.goto('/work/smith-manoeuvre');
  const tool = page.locator('[data-smith-calculator]');
  const reset = tool.locator('[data-reset-defaults]');
  const update = tool.locator('[data-update-scenario]');
  const results = tool.locator('.smith-results');
  const result = tool.locator('[data-output="netDifference"]');
  const path = tool.locator('[data-chart-path]').first();
  const details = tool.locator('.smith-data-details');
  const summary = details.locator('summary');
  const table = details.locator('[role="region"]');
  const initialAmount = await result.innerText();
  const initialPath = await path.getAttribute('d');
  expect(initialPath).toMatch(/^M/);

  await reset.focus();
  const fields = await tool.getByRole('spinbutton').all();
  expect(fields).toHaveLength(8);
  const originalValues = await Promise.all(fields.map((field) => field.inputValue()));
  for (const field of fields) {
    await tabTo(page, field);
    await expect(field).toHaveAccessibleName(/\S/);
  }
  await tabTo(page, update);
  const horizon = tool.locator('#smith-horizon');
  await horizon.fill('12');
  await expect.soft(results, 'unsubmitted edits must hide stale Smith results').toBeHidden();
  await horizon.press('Enter');
  await expect(results).toBeVisible();
  await expect(tool.locator('[data-horizon-label]')).toHaveText('12-year scenario');
  await expect(result).not.toHaveText(initialAmount);
  await expect(path).not.toHaveAttribute('d', initialPath!);
  await audit('updated scenario');

  await update.focus();
  await tabTo(page, summary);
  await page.keyboard.press('Space');
  await expect(details).toHaveAttribute('open', '');
  await tabTo(page, table);
  await tabTo(page, summary, 'Shift+Tab');
  await expect(table.getByRole('row').last()).toContainText('12');
  await audit('yearly model data expanded');
  await screenshot(info, tool.locator('[data-smith-chart]'), 'Smith updated SVG and chart series');

  await horizon.fill('0');
  await update.click();
  await expect(horizon).toHaveAttribute('aria-invalid', 'true');
  await expect.soft(results, 'invalid assumptions must not display the preceding scenario').toBeHidden();
  await audit('invalid Smith scenario');
  await reset.focus();
  await page.keyboard.press('Space');
  await expect(horizon).not.toHaveAttribute('aria-invalid');
  await expect(result).toHaveText(initialAmount);
  await expect(path).toHaveAttribute('d', initialPath!);
  expect(await Promise.all(fields.map((field) => field.inputValue()))).toEqual(originalValues);
  await expect(tool.locator('[data-chart-point]').last()).toHaveAttribute('data-year', String(Number(originalValues[3])));
  await audit('Smith reset');
  await assertReflow(page);
});

test('Coast FI four modes, form keyboard submission, validation, chart and reset', async ({ page, audit }, info) => {
  await page.goto('/work/coast-fi');
  const form = page.locator('[data-coast-form]');
  const primary = page.locator('[data-primary-value]');
  const path = page.locator('[data-portfolio-path]');
  const submit = form.getByRole('button', { name: 'Calculate' });
  const reset = form.getByRole('button', { name: 'Reset to example' });
  await expect(primary).toHaveText(/\d/);
  const initialAmount = await primary.innerText();
  const initialPath = await path.getAttribute('d');
  const radios = await form.getByRole('radio').all();
  expect(radios).toHaveLength(4);
  await radios[0].focus();
  for (const [index, mode] of ['A', 'C', 'D'].entries()) {
    await page.keyboard.press('ArrowRight');
    await expect(radios[index + 1]).toBeFocused();
    await expect(radios[index + 1]).toBeChecked();
    await expect(page.locator('[data-mode-b]')).toBeHidden();
    await expect(page.locator('[data-mode-c]')).toBeVisible({ visible: mode === 'C' });
    await expect(primary).not.toBeEmpty();
    await expect(path).toHaveAttribute('d', /^M/);
    await audit('Coast mode ' + mode);
  }

  const inputs = await form.getByRole('spinbutton').all();
  for (const field of inputs) {
    await tabTo(page, field);
    await expect(field).toHaveAccessibleName(/\S/);
  }
  await tabTo(page, submit);
  await tabTo(page, reset);
  await tabTo(page, submit, 'Shift+Tab');
  const target = form.locator('#coast-retirement-target');
  const modeDValue = await primary.innerText();
  await target.fill('1200000');
  await target.press('Enter');
  await expect(primary).not.toHaveText(modeDValue);
  await expect(path).not.toHaveAttribute('d', initialPath!);
  expect(new URL(page.url()).search).toBe('');

  const details = page.locator('.projection-table-details');
  await details.locator('summary').focus();
  await page.keyboard.press('Space');
  await expect(details.getByRole('table')).toBeVisible();
  await expect(details.getByRole('row').last()).toContainText('65');
  await audit('Coast chart and expanded data');
  await screenshot(info, page.locator('[data-chart]'), 'Coast chart after native-style Enter submission');

  await target.fill('0');
  await submit.click();
  await expect(target).toHaveAttribute('aria-invalid', 'true');
  await expect(page.locator('[data-calculation-error]')).toBeVisible();
  await expect(page.locator('[data-chart-figure]')).toBeHidden();
  await audit('Coast validation errors');
  await reset.focus();
  await page.keyboard.press('Space');
  await expect(radios[0]).toBeChecked();
  await expect(primary).toHaveText(initialAmount);
  await expect(path).toHaveAttribute('d', initialPath!);
  await audit('Coast reset');
  await assertReflow(page);
});

test('Coast FI with JavaScript disabled stays local and leaves the workbook available', async ({
  browser, origin, page, observeLocal,
}, info) => {
  const fallback = await browser.newContext({ javaScriptEnabled: false, viewport: page.viewportSize()! });
  try {
    const offlinePage = await fallback.newPage();
    const errors = await observeLocal(offlinePage);
    const address = origin + '/work/coast-fi';
    await offlinePage.goto(address);
    const form = offlinePage.locator('[data-coast-form]');
    const submit = form.getByRole('button', { name: 'Calculate' });
    const input = form.locator('#coast-current-age');
    await expect.soft(submit, 'native submit must remain disabled without client code').toBeDisabled();
    await input.fill('31');
    await input.press('Enter');
    await expect.soft(offlinePage, 'fallback must not serialize financial inputs into the URL').toHaveURL(/\/work\/coast-fi\/?$/);
    const workbook = offlinePage.locator('a[download][href*="Coast_FI"]');
    await expect(workbook).toBeVisible();
    await workbook.focus();
    await expect(workbook).toBeFocused();
    const [download] = await Promise.all([
      offlinePage.waitForEvent('download', { timeout: 20_000 }),
      workbook.press('Enter'),
    ]);
    expect(download.suggestedFilename()).toMatch(/\.xlsx$/);
    expect(await download.failure()).toBeNull();
    expect.soft([...errors]).toEqual([]);
    await screenshot(info, form, 'Coast no-JavaScript default form');
  } finally {
    await fallback.close();
  }
});
