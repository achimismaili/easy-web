import { describe, expect, it } from 'vitest';
import { jsonLd } from '../jsonld.js';
import type { Article, Event, Organization, Page, Person, Product } from '../types.js';

const ctx = { url: '/kontakt/', siteUrl: 'https://example.com', inLanguage: 'de' };
const img = (src: string) => ({ src, alt: 'alt' });

describe('jsonLd.page', () => {
  it('maps title, description and url to a WebPage', () => {
    const page: Page = { title: 'Kontakt', description: 'Schreib uns' };
    expect(jsonLd.page(page, ctx)).toEqual({
      '@context': 'https://schema.org',
      '@type': 'WebPage',
      name: 'Kontakt',
      description: 'Schreib uns',
      url: 'https://example.com/kontakt/',
      inLanguage: 'de',
    });
  });

  it('omits inLanguage when not given (key absent)', () => {
    const out = jsonLd.page({ title: 'T', description: 'D' }, { url: '/', siteUrl: 'https://example.com' });
    expect(out).not.toHaveProperty('inLanguage');
  });
});

describe('jsonLd.article', () => {
  const article: Article = {
    title: 'Hello',
    description: 'Desc',
    image: img('/img/a.jpg'),
    datePublished: new Date('2026-01-02T03:04:05Z'),
    dateModified: new Date('2026-02-03T00:00:00Z'),
    author: 'Ada',
  };

  it('maps name AND headline, ISO dates, absolute image and author', () => {
    const out = jsonLd.article(article, ctx, { type: 'NewsArticle' });
    expect(out).toMatchObject({
      '@context': 'https://schema.org',
      '@type': 'NewsArticle',
      name: 'Hello',
      headline: 'Hello',
      description: 'Desc',
      image: 'https://example.com/img/a.jpg',
      datePublished: '2026-01-02T03:04:05.000Z',
      dateModified: '2026-02-03T00:00:00.000Z',
      author: { '@type': 'Person', name: 'Ada' },
    });
  });

  it('passes an already-absolute image URL through unchanged', () => {
    const out = jsonLd.article({ ...article, image: img('https://cdn.example.org/x.png') }, ctx, { type: 'Article' });
    expect(out.image).toBe('https://cdn.example.org/x.png');
  });

  it('resolves ImageMetadata src', () => {
    const meta = { src: '/_astro/a.123.jpg', width: 1, height: 1, format: 'jpg' as const };
    const out = jsonLd.article({ ...article, image: { src: meta, alt: 'x' } }, ctx, { type: 'BlogPosting' });
    expect(out.image).toBe('https://example.com/_astro/a.123.jpg');
  });

  it('omits absent optional keys entirely', () => {
    const out = jsonLd.article({ title: 'T', datePublished: new Date(0) }, ctx, { type: 'Article' });
    for (const key of ['dateModified', 'author', 'image', 'description']) {
      expect(out).not.toHaveProperty(key);
    }
    expect(JSON.stringify(out)).not.toContain('undefined');
  });
});

describe('jsonLd.event', () => {
  it('maps dates and a string location to a Place', () => {
    const event: Event = {
      title: 'Turnier',
      description: 'Darts',
      startDate: new Date('2026-05-01T10:00:00Z'),
      endDate: new Date('2026-05-01T18:00:00Z'),
      location: 'Halle',
    };
    expect(jsonLd.event(event, ctx, { type: 'SportsEvent' })).toMatchObject({
      '@type': 'SportsEvent',
      name: 'Turnier',
      startDate: '2026-05-01T10:00:00.000Z',
      endDate: '2026-05-01T18:00:00.000Z',
      location: { '@type': 'Place', name: 'Halle' },
    });
  });

  it('omits endDate and location when absent', () => {
    const out = jsonLd.event({ title: 'E', startDate: new Date(0) }, ctx, { type: 'Event' });
    expect(out).not.toHaveProperty('endDate');
    expect(out).not.toHaveProperty('location');
    expect(out).not.toHaveProperty('image');
  });
});

describe('jsonLd.organization', () => {
  it('maps name, logo, url and description', () => {
    const org: Organization = { name: 'TV', logo: img('/logo.svg'), url: 'https://tv.example', description: 'Club' };
    expect(jsonLd.organization(org, ctx, { type: 'SportsOrganization' })).toMatchObject({
      '@type': 'SportsOrganization',
      name: 'TV',
      logo: 'https://example.com/logo.svg',
      url: 'https://tv.example/',
      description: 'Club',
    });
  });

  it('omits url and description when absent', () => {
    const out = jsonLd.organization({ name: 'TV', logo: img('/l.svg') }, ctx, { type: 'Organization' });
    expect(out).not.toHaveProperty('url');
    expect(out).not.toHaveProperty('description');
  });
});

describe('jsonLd.person', () => {
  it('maps role to description, image and email', () => {
    const person: Person = { name: 'Ada', role: 'Trainer', image: img('/ada.jpg'), email: 'a@example.com' };
    expect(jsonLd.person(person, ctx)).toMatchObject({
      '@type': 'Person',
      name: 'Ada',
      description: 'Trainer',
      image: 'https://example.com/ada.jpg',
      email: 'a@example.com',
    });
  });

  it('omits optional keys', () => {
    const out = jsonLd.person({ name: 'Ada' }, ctx);
    for (const key of ['description', 'image', 'email']) expect(out).not.toHaveProperty(key);
  });
});

describe('jsonLd.product', () => {
  const product: Product = { title: 'Road King', description: 'Bike', image: img('/rk.jpg') };

  it('maps a Motorcycle', () => {
    expect(jsonLd.product(product, ctx, { type: 'Motorcycle' })).toEqual({
      '@context': 'https://schema.org',
      '@type': 'Motorcycle',
      name: 'Road King',
      description: 'Bike',
      image: 'https://example.com/rk.jpg',
      url: 'https://example.com/kontakt/',
      inLanguage: 'de',
    });
  });

  it.each(['Product', 'Motorcycle'] as const)('keeps explicit schema-org %s output unchanged', (type) => {
    const out = jsonLd.product(product, ctx, { type, profile: 'schema-org' });
    expect(out).toEqual(jsonLd.product(product, ctx, { type }));
    for (const key of ['profile', 'offers', 'review', 'aggregateRating']) expect(out).not.toHaveProperty(key);
  });

  it('emits a supplied offer, including a real zero price, without inventing ratings', () => {
    const offers = { '@type': 'Offer' as const, price: 0, priceCurrency: 'EUR' };
    const out = jsonLd.product(product, ctx, { type: 'Product', profile: 'google-product-snippet', offers });
    expect(out).toEqual({ ...jsonLd.product(product, ctx, { type: 'Product' }), offers });
    expect(out).not.toHaveProperty('review');
    expect(out).not.toHaveProperty('aggregateRating');
  });

  it('accepts a review alone and preserves an explicitly supplied rating scale', () => {
    const review = {
      '@type': 'Review' as const,
      author: { '@type': 'Person' as const, name: 'Ada' },
      reviewRating: { '@type': 'Rating' as const, ratingValue: 8, worstRating: 0, bestRating: 10 },
      reviewBody: 'A real published review.',
    };
    const out = jsonLd.product(product, ctx, { type: 'Product', profile: 'google-product-snippet', review });
    expect(out.review).toEqual(review);
    expect(out).not.toHaveProperty('offers');
    expect(out).not.toHaveProperty('aggregateRating');
  });

  it('accepts a review author name shorter than 100 characters', () => {
    const review = {
      '@type': 'Review' as const,
      author: { '@type': 'Person' as const, name: 'A'.repeat(99) },
      reviewRating: { '@type': 'Rating' as const, ratingValue: 4 },
    };
    expect(jsonLd.product(product, ctx, { type: 'Product', profile: 'google-product-snippet', review }).review)
      .toEqual(review);
  });

  it.each(['ratingCount', 'reviewCount'] as const)('accepts aggregate ratings alone with %s', (count) => {
    const aggregateRating = { '@type': 'AggregateRating' as const, ratingValue: 4.5, [count]: 12 };
    const out = jsonLd.product(product, ctx, {
      type: 'Product', profile: 'google-product-snippet', aggregateRating,
    });
    expect(out.aggregateRating).toEqual(aggregateRating);
    expect(out).not.toHaveProperty('offers');
    expect(out).not.toHaveProperty('review');
  });

  it('preserves multiple supplied evidence branches', () => {
    const offers = { '@type': 'Offer' as const, price: 99.95, priceCurrency: 'USD' };
    const aggregateRating = { '@type': 'AggregateRating' as const, ratingValue: 5, reviewCount: 1 };
    expect(jsonLd.product(product, ctx, {
      type: 'Product', profile: 'google-product-snippet', offers, aggregateRating,
    })).toMatchObject({ offers, aggregateRating });
  });

  const invalidData = [
    {},
    { offers: null },
    { offers: {} },
    { offers: { '@type': 'Offer', price: -1 } },
    { offers: { '@type': 'Offer', price: Number.NaN } },
    { offers: { '@type': 'Offer', price: Infinity } },
    { offers: { '@type': 'Offer', price: '10' } },
    { offers: { '@type': 'Offer', price: 10, priceCurrency: 'ZZZ' } },
    { review: { '@type': 'Review', reviewRating: { '@type': 'Rating', ratingValue: 4 } } },
    { review: { '@type': 'Review', author: { '@type': 'Person', name: ' ' }, reviewRating: { '@type': 'Rating', ratingValue: 4 } } },
    { review: { '@type': 'Review', author: { '@type': 'Person', name: 'A'.repeat(100) }, reviewRating: { '@type': 'Rating', ratingValue: 4 } } },
    { aggregateRating: { '@type': 'AggregateRating', ratingValue: 4 } },
    { aggregateRating: { '@type': 'AggregateRating', ratingValue: 6, reviewCount: 1 } },
    { aggregateRating: { '@type': 'AggregateRating', ratingValue: 4, reviewCount: 0 } },
    { aggregateRating: { '@type': 'AggregateRating', ratingValue: 4, ratingCount: 1.5 } },
    { aggregateRating: { '@type': 'AggregateRating', ratingValue: 4, worstRating: 5, bestRating: 1, reviewCount: 1 } },
    { offers: { '@type': 'Offer', price: 10 }, aggregateRating: {} },
  ];
  it.each(invalidData)('rejects incomplete or invalid snippet evidence %#', (data) => {
    expect(() => Reflect.apply(jsonLd.product, undefined, [
      product, ctx, { type: 'Product', profile: 'google-product-snippet', ...data },
    ])).toThrow();
  });

  it('rejects a blank name in the snippet profile', () => {
    expect(() => jsonLd.product({ ...product, title: ' ' }, ctx, {
      type: 'Product', profile: 'google-product-snippet', offers: { '@type': 'Offer', price: 10 },
    })).toThrow(/name/);
  });

  it('rejects unsupported profiles and snippet types instead of silently emitting generic markup', () => {
    for (const options of [
      { type: 'Product', profile: 'typo', offers: { '@type': 'Offer', price: 10 } },
      { type: 'Motorcycle', profile: 'google-product-snippet', offers: { '@type': 'Offer', price: 10 } },
    ]) {
      expect(() => Reflect.apply(jsonLd.product, undefined, [product, ctx, options])).toThrow();
    }
  });
});
