import { expect, test } from '@playwright/test';

const showcaseBaseUrl = process.env.SHOWCASE_TEST_URL ?? 'http://127.0.0.1:4322/easy-web';
const showcaseComponentsUrl = `${showcaseBaseUrl}/components`;

test('hero slider keeps inactive links out of tab order and moves focus with slide changes', async ({ page }) => {
  await page.goto(showcaseComponentsUrl);

  const slider = page.locator('#gallery-hero-slider .ew-hero-slider');
  const slides = slider.locator('.ew-hero-slider__slide');
  const firstCta = slides.nth(0).locator('.ew-hero-slider__cta');
  await slides.nth(1).evaluate((slide) => {
    const link = document.createElement('a');
    link.href = '/second-slide/';
    link.className = 'ew-hero-slider__cta';
    link.textContent = 'Open second slide';
    slide.querySelector('.ew-hero-slider__content')?.append(link);
  });
  const secondCta = slides.nth(1).locator('.ew-hero-slider__cta');
  const previous = slider.locator('.ew-hero-slider__arrow--prev');

  await expect(secondCta).toBeHidden();
  await firstCta.focus();
  await page.keyboard.press('Tab');
  await expect(previous).toBeFocused();

  await firstCta.focus();
  await page.keyboard.press('ArrowRight');
  await expect(slides.nth(0)).toHaveAttribute('aria-hidden', 'true');
  await expect(slides.nth(1)).toHaveAttribute('aria-hidden', 'false');
  await expect(secondCta).toBeFocused();

  await page.keyboard.press('ArrowLeft');
  await expect(firstCta).toBeFocused();

  await secondCta.evaluate((link) => link.remove());
  await page.keyboard.press('ArrowRight');
  await expect(slider).toBeFocused();
});

test('hero slider leaves a static first slide and no dead controls without JavaScript', async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  try {
    const page = await context.newPage();
    await page.goto(showcaseComponentsUrl);

    const slider = page.locator('#gallery-hero-slider .ew-hero-slider');
    await expect(slider.locator('.ew-hero-slider__slide').first()).toBeVisible();
    await expect(slider.locator('.ew-hero-slider__slide').nth(1)).toBeHidden();
    await expect(slider.locator('.ew-hero-slider__arrow')).toHaveCount(2);
    await expect(slider.locator('.ew-hero-slider__arrow').first()).toBeHidden();
    await expect(slider.locator('.ew-hero-slider__dots')).toBeHidden();
  } finally {
    await context.close();
  }
});

test('first theme-toggle keyboard activation switches from the system-resolved dark theme', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.addInitScript(() => localStorage.removeItem('ew-theme'));
  await page.goto(showcaseComponentsUrl);

  await expect(page.locator('html')).not.toHaveAttribute('data-theme');
  const toggle = page.locator('.ew-theme-toggle').first();
  await expect(toggle).toHaveAccessibleName(/\S+/);
  await toggle.focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
});
