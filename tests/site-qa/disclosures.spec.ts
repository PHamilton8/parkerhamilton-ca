import { assertReflow, expect, screenshot, test } from './fixtures';

for (const route of ['/work/coast-fi', '/work/smith-manoeuvre', '/work/grocery-automation']) {
  test('keyboard and accessibility for disclosures on ' + route, async ({ page, audit }) => {
    await page.goto(route);
    // Open one panel at a time to check each visible state while keeping the other defaults intact.
    const disclosures = page.locator('main details > summary:visible');
    const count = await disclosures.count();
    expect(count).toBeGreaterThan(0);
    for (let index = 0; index < count; index++) {
      const summary = disclosures.nth(index);
      const details = summary.locator('..');
      await summary.focus();
      await expect(summary).toBeFocused();
      await page.keyboard.press('Enter');
      await expect(details).toHaveAttribute('open', '');
      await audit('opened ' + await summary.innerText());
      await assertReflow(page);
      await page.keyboard.press('Space');
      await expect(details).not.toHaveAttribute('open', '');
    }
  });
}

test('Design Day video renders controls, captions and local media', async ({ page, audit }, info) => {
  await page.goto('/work/design-day');
  const video = page.locator('video[controls]');
  await expect(video).toBeVisible();
  expect(await video.evaluate(async (element: HTMLVideoElement) => {
    element.preload = 'auto';
    if (element.readyState < 1) {
      await new Promise<void>((resolve, reject) => {
        element.addEventListener('loadedmetadata', () => resolve(), { once: true });
        element.addEventListener('error', () => reject(element.error), { once: true });
      });
    }
    return Number.isFinite(element.duration) && element.duration > 0;
  })).toBe(true);
  const captions = video.locator('track[kind="captions"]');
  await expect(captions).toHaveAttribute('srclang', 'en');
  await expect(captions).toHaveAttribute('label', 'English');
  await expect(video).toHaveAttribute('aria-describedby', 'design-video-equivalent');
  await expect(page.locator('video + #design-video-equivalent')).toContainText('synthesized notes at changing pitches');
  await audit('video metadata and controls ready');
  await screenshot(info, video, 'Design Day video and native controls');
});

test('Reporting Workflow hidden demo stays outside keyboard navigation', async ({ page }) => {
  await page.goto('/work/reporting-workflow');
  const demo = page.locator('.reporting-demo');
  await expect(demo).toBeHidden();
  await expect(demo.getByRole('button')).toHaveCount(0);
});
