import { z } from 'astro/zod';
import type { AstroIntegration } from 'astro';
import { titleTraitSchema, slugTraitSchema, summaryTraitSchema } from './traits.js';
import { compareContentOrder } from './ordering.js';
import type { NavItem } from './types.js';

/** Extend these schemas explicitly; storage and UI never depend on an editor adapter. */
export function createEditableSiteSchemas<const L extends readonly [string, ...string[]]>(locales: L, defaultLocale: L[number]) {
    if (new Set(locales).size !== locales.length || !locales.includes(defaultLocale)) {
        throw new Error('Editable site locales must be unique and include the default locale');
    }
    const link = z.object({
        label: z.string().min(1),
        href: z.string().regex(/^(?:\/(?!\/)|https?:\/\/)[^\s\\]*$/),
        order: z.number().int().optional(),
    }).strict();
    const localized = <S extends z.ZodType>(schema: S) =>
        z.object(Object.fromEntries(locales.map(value => [value, schema]))).strict();
    const home = z.object({ ...titleTraitSchema.unwrap().shape, ...summaryTraitSchema.unwrap().shape }).strict();
    const basePage = home.extend({
        ...slugTraitSchema.unwrap().shape,
        locale: z.enum(locales).default(defaultLocale),
    }).strict();
    const page = locales.length > 1
        ? basePage.extend({ translationKey: z.string().min(1).regex(/\S/) }) : basePage;
    return {
        home, page,
        site: z.object({ kind: z.literal('site'), siteName: z.string().min(1) }).strict(),
        navigation: z.object({
            kind: z.literal('navigation'),
            mainNav: localized(z.array(link.extend({ children: z.array(link).optional() }))),
            legalNav: localized(z.array(link)),
            skipLabel: localized(z.string().min(1)).optional(),
        }).strict(),
    };
}

export function editableSiteIntegration(): AstroIntegration {
    return {
        name: 'easy-web-site-base',
        hooks: {
            'astro:config:setup': ({ config, updateConfig }) => {
                updateConfig({ vite: { define: { 'import.meta.env.EASY_WEB_SITE_BASE': JSON.stringify(config.base.replace(/\/$/, '')) } } });
            },
        },
    };
}

export function resolveEditableSiteSettings(
    site: { readonly kind: 'site'; readonly siteName: string } | undefined,
    navigation: {
        readonly kind: 'navigation';
        readonly mainNav: Readonly<Record<string, readonly NavItem[]>>;
        readonly legalNav: Readonly<Record<string, readonly NavItem[]>>;
        readonly skipLabel?: Readonly<Record<string, string>>;
    } | undefined,
    locale: string, basePath: string,
) {
    if (!site || !navigation) throw new Error('Site and navigation settings are required');
    const main = navigation.mainNav[locale];
    const legal = navigation.legalNav[locale];
    if (!main || !legal) throw new Error('Missing navigation locale: ' + locale);
    const links = (items: readonly NavItem[]): NavItem[] => [...items].sort((left, right) => compareContentOrder(
        { order: left.order, slug: left.href, id: left.href },
        { order: right.order, slug: right.href, id: right.href }, locale,
    )).map(item => ({
        ...item, href: item.href.startsWith('/') ? basePath + item.href : item.href,
        ...(item.children ? { children: links(item.children) } : {}),
    }));
    return { siteName: site.siteName, navItems: links(main), legalLinks: links(legal), skipLabel: navigation.skipLabel?.[locale] };
}

export function editablePagePaths<E extends {
    readonly data: { readonly locale: string; readonly slug: string; readonly translationKey?: string };
}>(entries: readonly E[], locale: string, roots: Readonly<Record<string, string>>, reservedRoutes: readonly string[]) {
    const normalize = (path: string) => path.replace(/\/+$/, '') || '/';
    const reserved = new Set(reservedRoutes.map(normalize));
    const seen = new Set<string>();
    const translations = new Map<string, Map<string, string>>();
    for (const entry of entries) {
        const root = roots[entry.data.locale];
        if (root === undefined) throw new Error('Missing editable page locale root: ' + entry.data.locale);
        const path = root + entry.data.slug + '/';
        if (reserved.has(normalize(path)) || seen.has(path)) throw new Error('Duplicate or reserved editable page route: ' + path);
        seen.add(path);
        if (entry.data.translationKey) {
            const group = translations.get(entry.data.translationKey) ?? new Map<string, string>();
            if (group.has(entry.data.locale)) throw new Error('Duplicate page translationKey: ' + entry.data.translationKey);
            group.set(entry.data.locale, path);
            translations.set(entry.data.translationKey, group);
        }
    }
    return entries.filter(entry => entry.data.locale === locale).map(entry => ({
        params: { slug: entry.data.slug },
        props: { entry, ...(entry.data.translationKey
            ? { localizedPaths: Object.fromEntries(translations.get(entry.data.translationKey)!) } : {}) },
    }));
}
