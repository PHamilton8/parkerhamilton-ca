import { readdir } from 'node:fs/promises';
import type { Page } from '@playwright/test';
import { assertReflow, expect, internalUrl, screenshot, tabTo, test } from './fixtures';

const pages = [
  '/', '/work/askwill', '/work/coast-fi', '/work/compound-growth', '/work/design-day',
  '/work/grocery-automation', '/work/reporting-workflow', '/work/smith-manoeuvre',
  '/lean-career', '/lean-career/privacy', '/404.html',
];
const sections = ['#work', '#about', '#contact'];

async function verifyLinksAndAssets(page: Page, origin: string) {
  const { links, assets } = await page.evaluate(async () => {
    const images = [...document.images];
    for (const image of images) image.loading = 'eager';
    await Promise.allSettled(images.map((image) => image.decode()));
    return {
      links: [...document.querySelectorAll<HTMLAnchorElement>('a[href]')].map((link) => link.href),
      assets: [
        ...images.map((image) => image.currentSrc || image.src),
        ...[...document.querySelectorAll<HTMLLinkElement>('link[rel="icon"], link[rel="stylesheet"], link[rel="preload"]')].map((link) => link.href),
        ...[...document.querySelectorAll<HTMLSourceElement | HTMLTrackElement>('video source[src], video track[src], audio source[src]')].map((source) => source.src),
        ...[...document.querySelectorAll<HTMLVideoElement>('video[poster]')].map((video) => video.poster),
      ],
    };
  });

  const documents = new Map<string, Promise<{ status: number; body: string }>>();
  const anchorResults = await Promise.all([...new Set(links)].map(async (href) => {
    const target = internalUrl(href, origin);
    if (!target) return;
    const hash = target.hash.slice(1);
    target.hash = '';
    if (!documents.has(target.href)) {
      documents.set(target.href, (async () => {
        const response = await page.request.get(target.href);
        return { status: response.status(), body: response.headers()['content-type']?.includes('text/html') ? await response.text() : '' };
      })());
    }
    const document = await documents.get(target.href)!;
    if (document.status >= 400) return href + ' returned HTTP ' + document.status;
    if (!hash) return;
    const fragment = decodeURIComponent(hash);
    const exists = target.pathname + target.search === locationPath(page)
      ? await page.evaluate((id) => !!window.document.getElementById(id) || !!window.document.getElementsByName(id).length, fragment)
      : await page.evaluate(({ html, id }) => {
        const targetDocument = new DOMParser().parseFromString(html, 'text/html');
        return !!targetDocument.getElementById(id) || !!targetDocument.getElementsByName(id).length;
      }, { html: document.body, id: fragment });
    return exists ? undefined : href + ' is missing its fragment target';
  }));
  expect.soft(anchorResults.filter(Boolean), 'broken internal links').toEqual([]);

  const assetStatuses = await Promise.all([...new Set(assets.filter(Boolean))].map(async (address) => {
    const target = internalUrl(address, origin);
    if (!target) return;
    const response = await page.request.head(target.href);
    return response.status() >= 400 ? address + ' returned HTTP ' + response.status() : undefined;
  }));
  expect.soft(assetStatuses.filter(Boolean), 'broken internal assets, including lazy media').toEqual([]);
}

function locationPath(page: Page) {
  const { pathname, search } = new URL(page.url());
  return pathname + search;
}

async function printCheck(page: Page, generatePdf: boolean) {
  const heading = page.getByRole('heading', { level: 1 }).first();
  const before = await heading.boundingBox();
  try {
    await page.emulateMedia({ media: 'print' });
    expect(await page.evaluate(() => matchMedia('print').matches)).toBe(true);
    await expect(heading).toBeVisible();
    await expect(page.getByRole('main')).toBeVisible();
    await assertReflow(page);
    if (generatePdf) {
      const pdf = await page.pdf({ format: 'A4' });
      expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');
      expect(pdf.byteLength).toBeGreaterThan(1_000);
    }
  } finally {
    await page.emulateMedia({ media: 'screen' });
  }
  expect(await page.evaluate(() => matchMedia('screen').matches)).toBe(true);
  await expect.poll(() => heading.boundingBox()).toEqual(before);
}

for (const route of [...pages, ...sections.map((section) => '/' + section)]) {
  test('route ' + route, async ({ page, origin, audit }, info) => {
    const response = await page.goto(route, { waitUntil: 'load' });
    expect(response?.status()).toBe(200);
    await expect(page.getByRole('heading', { level: 1 }).first()).toBeVisible();
    if (route === '/' || route.startsWith('/work/')) {
      const contact = page.locator('#contact a[href^="mailto:"]');
      await expect(contact).toHaveCount(1);
      await expect(contact).toHaveAccessibleName('Email me');
      await expect(contact).toHaveText('Email me');
      await expect(contact).toBeVisible();
    }
    const hash = new URL(route, origin).hash;
    if (hash) {
      await expect(page.locator(hash)).toBeVisible();
      await expect(page.locator(hash)).toBeInViewport();
    }
    if (await page.locator('.site-header').count()) {
      const bounds = await page.locator('.site-header a').evaluateAll((anchors) =>
        anchors.map((anchor) => {
          const range = document.createRange();
          range.selectNodeContents(anchor);
          const lines = [...range.getClientRects()];
          return {
            label: anchor.textContent?.trim(),
            contained: lines.every(({ left, right }) => left >= 0 && right <= innerWidth),
            lines: new Set(lines.map(({ top }) => top)).size,
          };
        }));
      expect.soft(bounds.filter(({ contained, lines }) => !contained || lines !== 1), 'header labels fit without splitting').toEqual([]);
    }
    await verifyLinksAndAssets(page, origin);
    await assertReflow(page);
    await audit('screen');
    await printCheck(page, !hash && info.project.name === '1366x900');
  });
}

test('route inventory covers the built HTML and its sitemap', async ({ request, origin }, info) => {
  test.skip(info.project.name !== '1366x900', 'The production artifact is shared by all viewports.');
  const files = await readdir('dist', { recursive: true });
  const routes = files.filter((file) => file.endsWith('.html')).map((file) =>
    ('/' + file).replace(/\/index\.html$/, '') || '/');
  expect(routes.sort()).toEqual([...pages].sort());
  const response = await request.get(origin + '/sitemap.xml');
  expect(response.ok()).toBe(true);
  const urls = [...(await response.text()).matchAll(/<loc>(.*?)<\/loc>/g)].map((match) => new URL(match[1]).pathname);
  expect(urls.sort()).toEqual(pages.filter((route) => route === '/' || route.startsWith('/work/')).sort());
  const robots = await request.get(origin + '/robots.txt');
  expect(robots.ok()).toBe(true);
});

test('homepage keyboard navigation, skip link, every case card and the PH05 arrow', async ({ page }, info) => {
  await page.goto('/');
  const skip = page.locator('.skip-link');
  await page.keyboard.press('Tab');
  await expect(skip).toBeFocused();
  await expect(skip).toBeInViewport();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('main')).toBeFocused();
  await page.goto('/', { waitUntil: 'load' });
  await page.reload();
  await expect(skip).not.toBeFocused();
  await page.keyboard.press('Tab');
  await expect(skip).toBeFocused();

  for (const link of await page.locator('.site-header a').all()) await tabTo(page, link);
  await tabTo(page, page.locator('.hero-link'));
  const cards = await page.locator('.project-link').all();
  expect(cards).toHaveLength(7);
  for (const card of cards) {
    await tabTo(page, card);
    await expect(card).toHaveAccessibleName('Case study');
    const arrow = card.locator('[aria-hidden="true"]');
    await expect(arrow).toBeVisible();
    expect.soft(await arrow.evaluate((element) => {
      const range = document.createRange();
      range.selectNodeContents(element);
      return element.textContent?.trim() === '↗' && range.getBoundingClientRect().width > 0;
    }), 'PH05 arrow has a rendered glyph box').toBe(true);
  }
  const last = cards.at(-1)!;
  const next = page.locator('.home-email-action');
  await tabTo(page, next);
  await tabTo(page, last, 'Shift+Tab');
  await screenshot(info, page.locator('.site-header'), 'home header');
  await screenshot(info, last, 'case study arrow and focus');
  const href = await last.getAttribute('href');
  await page.keyboard.press('Enter');
  await expect.poll(() => new URL(page.url()).pathname.replace(/\/$/, '')).toBe(href);

  await page.goto('/');
  const work = page.getByRole('navigation', { name: 'Primary navigation' }).getByRole('link', { name: 'Work', exact: true });
  await work.focus();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/#work$/);
  await expect(page.locator('#work')).toBeInViewport();
});
