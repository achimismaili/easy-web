import { expect, test } from '@playwright/test';

const showcaseUrl = process.env.SHOWCASE_TEST_URL ?? 'http://127.0.0.1:4322/easy-web';

test('header brand and action-divider hooks preserve defaults and independent borders', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  for (const header of ['standard', 'centered', 'hide-on-scroll', 'flyout']) {
    for (const width of [375, 1280]) {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(`${showcaseUrl}/testing/page-shell/${header}/`);
      const brand = page.locator('header a[class*="__brand"]');
      const actions = page.locator('header div[class$="__actions"]');
      const border = width === 375 ? 'border-top-width' : 'border-left-width';
      await expect(brand).toHaveCSS('color', 'rgb(17, 24, 39)');
      await expect(actions).toHaveCSS(border, '1px');

      await page.addStyleTag({ content: `:root {
        --ew-header-brand-color: rgb(206, 3, 9);
        --ew-header-actions-border-width: 0px;
        --ew-border-width: 3px;
      }` });
      await expect(brand).toHaveCSS('color', 'rgb(206, 3, 9)');
      await expect(actions).toHaveCSS(border, '0px');
      await expect(page.locator('header')).toHaveCSS('border-bottom-width', '3px');
      await expect(page.locator('.ew-theme-toggle')).toHaveCSS('border-top-width', '3px');
    }
  }
});

test('centered header sends keyboard focus into the opened mobile navigation', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${showcaseUrl}/testing/page-shell/centered/`);

  const skip = page.getByRole('link', { name: 'Zum Hauptinhalt springen' });
  const menu = page.getByRole('button', { name: 'Toggle navigation menu' });
  const navLink = page.getByRole('navigation', { name: 'Main navigation' }).getByRole('link', { name: 'Galerie' });

  await page.keyboard.press('Tab');
  await expect(skip).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(menu).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(menu).toHaveAttribute('aria-expanded', 'true');
  await page.keyboard.press('Tab');
  await expect(navLink).toBeFocused();
});

for (const header of ['standard', 'centered', 'hide-on-scroll', 'flyout']) {
  for (const width of [375, 1280]) {
    test(`${header} keeps the keyboard skip link above the header at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.goto(`${showcaseUrl}/testing/page-shell/${header}/`);

      const skip = page.getByRole('link', { name: 'Zum Hauptinhalt springen' });
      await page.keyboard.press('Tab');
      await expect(skip).toBeFocused();
      await expect(skip).toBeInViewport();
      const visible = await skip.evaluate(link => {
        const bounds = link.getBoundingClientRect();
        const header = document.querySelector('header')!.getBoundingClientRect();
        const style = getComputedStyle(link);
        return {
          overlapsHeader: bounds.top < header.bottom && bounds.bottom > header.top,
          unobscured: [0.1, 0.5, 0.9].every(x =>
            [0.1, 0.5, 0.9].every(y =>
              document.elementFromPoint(bounds.left + bounds.width * x, bounds.top + bounds.height * y) === link)),
          focusRing: style.outlineStyle !== 'none' && parseFloat(style.outlineWidth) >= 2,
        };
      });
      expect(visible).toEqual({ overlapsHeader: true, unobscured: true, focusRing: true });

      await page.keyboard.press('Enter');
      await expect(page.locator('main')).toHaveCount(1);
      await expect(page.locator('main')).toBeFocused();
      await page.keyboard.press('Tab');
      await expect(page.getByRole('link', { name: 'Bilder', exact: true })).toBeFocused();
      await expect(page.getByRole('heading', { name: 'Bilder', level: 2, exact: true })).toBeVisible();

      await page.getByRole('button', { name: 'See öffnen', exact: true }).click();
      const dialog = page.getByRole('dialog');
      await expect(dialog).toBeVisible();
      // The modal must still cover the header after adopting the sticky token.
      expect(await dialog.evaluate(element => element.contains(document.elementFromPoint(20, 20)))).toBe(true);
      await page.keyboard.press('Escape');
      await expect(dialog).toBeHidden();
    });
  }
}

  for (const [stored, system, expected] of [
    ['dark', 'light', 'dark'],
    ['light', 'dark', 'light'],
    [undefined, 'dark', 'dark'],
    [undefined, 'light', 'light'],
  ] as const) {
    test(`document initializes ${stored ?? 'system'} theme before body rendering with ${system} OS preference`, async ({
      page,
    }) => {
      await page.emulateMedia({ colorScheme: system });
      await page.addInitScript((preference) => {
        if (preference) localStorage.setItem('ew-theme', preference);
        else localStorage.removeItem('ew-theme');
        const observer = new MutationObserver(() => {
          if (!document.body) return;
          document.documentElement.dataset.themeAtBody = document.documentElement.dataset.theme ?? 'system';
          observer.disconnect();
        });
        observer.observe(document, { subtree: true, childList: true });
      }, stored);
      await page.goto(`${showcaseUrl}/testing/page-shell/standard/`);

      await expect(page.locator('html')).toHaveAttribute('data-theme-at-body', stored ?? 'system');
      const documentStyle = await page.locator('body').evaluate((body) => ({
        background: getComputedStyle(body).backgroundColor,
        text: getComputedStyle(body).color,
        scheme: getComputedStyle(document.documentElement).colorScheme,
      }));
      expect(documentStyle).toEqual(
        expected === 'dark'
          ? { background: 'rgb(17, 24, 39)', text: 'rgb(249, 250, 251)', scheme: 'dark' }
          : { background: 'rgb(255, 255, 255)', text: 'rgb(17, 24, 39)', scheme: 'light' }
      );
    });
  }

  test('heading and border hooks preserve defaults, scoped fonts and focus indicators', async ({ page }) => {
    const styles = () =>
      page.evaluate(() => {
        const read = (selector: string) => {
          const element = document.querySelector(selector);
          if (!element) throw new Error(`Missing style fixture: ${selector}`);
          const style = getComputedStyle(element);
          return {
            family: style.fontFamily,
            weight: style.fontWeight,
            top: style.borderTopWidth,
            bottom: style.borderBottomWidth,
            left: style.borderLeftWidth,
          };
        };
        return {
          body: read('body'),
          brand: read('header a[class*="__brand"]'),
          header: read('header'),
          hero: read('.ew-hero__title'),
          copy: read('.ew-hero__subtitle'),
          card: read('.ew-card:not(.scoped-card)'),
          cardTitle: read('.ew-card:not(.scoped-card) .ew-card__title'),
          scopedTitle: read('.scoped-card .ew-card__title'),
          proseTitle: read('.scoped-prose h2'),
          proseSubtitle: read('.scoped-prose h3'),
          proseCopy: read('.scoped-prose p'),
          divider: read('.scoped-prose hr'),
          accent: read('.scoped-prose blockquote'),
        };
      });
    for (const header of ['standard', 'centered', 'hide-on-scroll', 'flyout']) {
      await page.goto(`${showcaseUrl}/testing/page-shell/${header}/`);
      const defaults = await styles();
      expect(defaults.hero).toMatchObject({ family: defaults.body.family, weight: '800' });
      expect(defaults.cardTitle).toMatchObject({ family: defaults.body.family, weight: '600' });
      expect(defaults.brand).toMatchObject({ family: defaults.body.family, weight: '700' });
      expect(defaults.scopedTitle.family).toBe('monospace');
      expect(defaults.proseTitle).toMatchObject({ family: 'monospace', weight: '700' });
      expect(defaults.proseSubtitle.weight).toBe('600');
      expect(defaults.card.top).toBe('1px');
      expect(defaults.header.bottom).toBe('1px');

      await page.addStyleTag({ content: '.scoped-prose .ew-prose__inner { font-family: cursive; }' });
      expect((await styles()).proseTitle.family).toBe('cursive');
      await page.addStyleTag({
        content: ':root { --ew-font-heading: serif; --ew-font-heading-weight: 400; --ew-border-width: 3px; }',
      });
      const themed = await styles();
      for (const title of [themed.hero, themed.cardTitle, themed.brand, themed.scopedTitle, themed.proseTitle]) {
        expect(title).toMatchObject({ family: 'serif', weight: '400' });
      }
      expect(themed.copy.family).toBe(defaults.copy.family);
      expect(themed.proseCopy.family).toBe('cursive');
      expect(themed.header.bottom).toBe('3px');
      expect(themed.card.top).toBe('3px');
      expect(themed.divider.top).toBe('3px');

      await page.addStyleTag({ content: '.scoped-prose h2 { font-family: fantasy; }' });
      expect((await styles()).proseTitle.family).toBe('fantasy');

      await page.addStyleTag({ content: ':root { --ew-border-width: 0; }' });
      const borderless = await styles();
      expect(borderless.card.top).toBe('0px');
      expect(borderless.accent.left).toBe('3px');
      await page.keyboard.press('Tab');
      const skip = page.getByRole('link', { name: 'Zum Hauptinhalt springen' });
      await expect(skip).toBeFocused();
      expect(await skip.evaluate((link) => getComputedStyle(link).outlineWidth)).toBe('2px');
    }
  });
