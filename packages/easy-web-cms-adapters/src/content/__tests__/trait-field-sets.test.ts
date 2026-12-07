import { describe, expect, it } from 'vitest';
import { fieldsForTraits } from '../index.js';

describe('trait field sets', () => {
    it.each([
        ['title', ['title']],
        ['slug', ['slug']],
        ['summary', ['summary']],
        ['body', ['body']],
        ['image', ['image']],
        ['photos', ['photos']],
        ['order', ['order']],
        ['taxonomy', ['taxonomy']],
        ['publication', ['publishDate', 'modifiedDate']],
        ['schedule', ['startDate', 'endDate']],
        ['location', ['location']],
        ['cta', ['cta']],
        ['money', ['amount', 'currency']],
        ['featured', ['featured']],
    ] as const)('maps the %s trait to canonical fields', (trait, expected) => {
        // Given / When
        const result = fieldsForTraits([trait], { publicFolder: '/images' });

        // Then
        expect(result.map((entry) => entry.name)).toEqual(expected);
    });

    it('preserves selected trait order for CMS forms', () => {
        // Given / When
        const result = fieldsForTraits(['title', 'schedule', 'location']);

        // Then
        expect(result.map((entry) => entry.name)).toEqual(['title', 'startDate', 'endDate', 'location']);
    });

    it.each([
        ['en', 'Changing the slug changes the page URL. Navigation and other links are maintained separately and are not updated automatically.'],
        ['de', 'Eine Änderung des Slugs ändert die Seiten-URL. Navigation und andere Links werden separat gepflegt und nicht automatisch aktualisiert.'],
    ] as const)('explains independent link maintenance in %s without changing slug validation', (locale, hint) => {
        const [slug] = fieldsForTraits(['slug'], { uiLocale: locale });

        expect(slug?.decap.hint).toBe(hint);
        const pattern = new RegExp(slug!.decap.pattern![0]);
        expect(pattern.test('example-page')).toBe(true);
        expect(pattern.test('Example Page')).toBe(false);
        expect(pattern.test('   ')).toBe(false);
    });

    it('uses the ISO currency catalog for money fields', () => {
        // Given / When
        const result = fieldsForTraits(['money']);
        const currency = result.find((entry) => entry.name === 'currency');

        // Then
        expect(currency?.kind).toBe('select');
        expect(currency?.decap.options).toContain('EUR');
        expect(currency?.decap.options).not.toContain('ZZZ');
    });

    it('makes ordering optional and unbounded while retaining integer CMS input', () => {
        const [order] = fieldsForTraits(['order']);

        expect(order).toMatchObject({
            name: 'order',
            kind: 'number',
            required: false,
            decap: { name: 'order', widget: 'number', required: false, value_type: 'int' },
        });
        expect(order?.decap.min).toBeUndefined();
        expect(order?.decap.max).toBeUndefined();
    });
});
