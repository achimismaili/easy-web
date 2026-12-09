import { describe, expect, it } from 'vitest';
import { experimental_AstroContainer as AstroContainer } from 'astro/container';
import GalleryHeroSlider from '../GalleryHeroSlider.astro';

async function render(slides: unknown[]): Promise<string> {
  const container = await AstroContainer.create();
  return container.renderToString(GalleryHeroSlider, {
    props: { slides, autoplay: false, interval: 5000, height: 'md' },
  });
}

describe('GalleryHeroSlider rendering', () => {
  it('renders labels from the supplied slide count and marks only the first slide active', async () => {
    const html = await render([
      { src: '/first.jpg', alt: 'First', title: 'First slide', href: '/first/', cta: 'Open first' },
      { src: '/second.jpg', alt: 'Second', title: 'Second slide', href: '/second/', cta: 'Open second' },
      { src: '/third.jpg', alt: 'Third', title: 'Third slide' },
    ]);

    expect(html.match(/aria-roledescription="slide"/g)).toHaveLength(3);
    expect(html).toContain('aria-label="1 / 3"');
    expect(html).toContain('aria-label="2 / 3"');
    expect(html).toContain('aria-label="3 / 3"');
    expect(html).toContain('data-active="true" aria-hidden="false"');
    expect(html).toContain('data-active="false" aria-hidden="true"');
    expect(html).toContain('href="/second/"');
  });

  it('renders no carousel controls for a single slide and no carousel for an empty list', async () => {
    const single = await render([{ src: '/only.jpg', alt: 'Only' }]);
    expect(single).toContain('aria-label="1 / 1"');
    expect(single).not.toContain('ew-hero-slider__arrow');
    expect(single).not.toContain('ew-hero-slider__dots');

    const empty = await render([]);
    expect(empty).not.toContain('ew-hero-slider');
  });
});
