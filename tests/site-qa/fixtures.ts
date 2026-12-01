import AxeBuilder from '@axe-core/playwright';
import { expect, test as base, type Locator, type Page, type TestInfo } from '@playwright/test';

const wcagTags = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];
const siteHostname = /^(?:www\.)?parkerhamilton\.ca$/i;

export function internalUrl(value: string, baseUrl: string) {
  const target = new URL(value, baseUrl);
  if ((target.protocol === 'http:' || target.protocol === 'https:') && siteHostname.test(target.hostname)) {
    return new URL(target.pathname + target.search + target.hash, baseUrl);
  }
  if (target.origin === new URL(baseUrl).origin) return target;
}

function watch(page: Page, origin: string) {
  const errors = new Set<string>();
  page.on('console', (message) => {
    if (message.type() === 'error') errors.add('Console: ' + message.text());
  });
  page.on('pageerror', (error) => errors.add('Page: ' + error.message));
  page.on('requestfailed', (request) => {
    if (new URL(request.url()).origin === origin && request.failure()?.errorText !== 'net::ERR_ABORTED') {
      errors.add('Failed request: ' + request.url() + ' ' + request.failure()?.errorText);
    }
  });
  page.on('response', (response) => {
    if (new URL(response.url()).origin === origin && response.status() >= 400) {
      errors.add('HTTP ' + response.status() + ': ' + response.url());
    }
  });
  return errors;
}

export const test = base.extend<{
  origin: string;
  audit: (state: string) => Promise<void>;
  observeLocal: (page: Page) => Promise<Set<string>>;
  diagnostics: void;
}>({
  origin: async ({}, use) => {
    const port = process.env.SITE_QA_PORT ?? '';
    if (!/^\d+$/.test(port)) throw new Error('Local production preview did not publish its port');
    await use('http://127.0.0.1:' + port);
  },
  baseURL: async ({ origin }, use) => use(origin),
  observeLocal: async ({ origin }, use) => {
    await use(async (page) => {
      const errors = watch(page, origin);
      await page.route('**/*', async (route) => {
        const requested = new URL(route.request().url());
        if (requested.origin === origin || ['data:', 'blob:'].includes(requested.protocol)) {
          return route.continue();
        }
        const local = internalUrl(requested.href, origin);
        if (!local) return route.abort('blockedbyclient');
        return route.fulfill({ response: await page.request.get(local.href, { maxRedirects: 0 }) });
      });
      return errors;
    });
  },
  diagnostics: [async ({ page, observeLocal }, use) => {
    const errors = await observeLocal(page);
    await use();
    expect.soft([...errors], 'console, uncaught exceptions and internal network failures').toEqual([]);
  }, { auto: true }],
  audit: async ({ page }, use, info) => {
    await use(async (state) => {
      const result = await new AxeBuilder({ page }).withTags(wcagTags).analyze();
      const violations = result.violations.map(({ id, impact, nodes, helpUrl }) => ({
        id, impact, helpUrl, nodes: nodes.map(({ target, failureSummary }) => ({ target, failureSummary })),
      }));
      await info.attach('axe ' + state, {
        body: JSON.stringify({ state, violations, incomplete: result.incomplete.map(({ id, impact, nodes }) => ({
          id, impact, nodes: nodes.map(({ target }) => target),
        })) }),
        contentType: 'application/json',
      });
      expect.soft(violations, 'axe ' + state).toEqual([]);
    });
  },
});

export { expect };

export async function screenshot(info: TestInfo, locator: Locator, name: string) {
  if (process.env.SITE_QA_EVIDENCE === '1') {
    await info.attach(name, { body: await locator.screenshot(), contentType: 'image/png' });
  }
}

export async function focusStyle(locator: Locator) {
  return locator.evaluate((element) => {
    const styles: string[] = [];
    const read = (node: Element) => {
      const { outline, boxShadow, borderColor, backgroundColor, fill, stroke, strokeWidth, textDecorationLine } = getComputedStyle(node);
      return [outline, boxShadow, borderColor, backgroundColor, fill, stroke, strokeWidth, textDecorationLine].join('|');
    };
    if (element instanceof SVGElement) styles.push(...[...element.children].map(read));
    for (let current: Element | null = element; current && current !== document.body; current = current.parentElement) {
      styles.push(read(current));
    }
    return styles;
  });
}

export async function tabTo(page: Page, locator: Locator, key = 'Tab') {
  const before = await focusStyle(locator);
  await page.keyboard.press(key);
  await expect(locator).toBeFocused();
  await expect(locator).toBeInViewport();
  expect.soft(await focusStyle(locator), 'visible style for keyboard focus on ' + locator.toString()).not.toEqual(before);
}

export async function assertReflow(page: Page) {
  const dimensions = await page.evaluate(() => ({
    scroll: document.documentElement.scrollWidth,
    viewport: window.innerWidth,
  }));
  expect.soft(dimensions.scroll, 'document horizontal scroll width').toBeLessThanOrEqual(dimensions.viewport);
}
