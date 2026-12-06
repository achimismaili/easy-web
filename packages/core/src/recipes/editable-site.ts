import type { NavItem } from '../contracts/types.js';
import type { ShellConfiguration, ShellRecipeOptions } from './shell-recipe.js';

export function editableSiteFiles(options: ShellRecipeOptions, navigation: readonly NavItem[], configuration: ShellConfiguration) {
    const locales = configuration.contentLocales ?? [options.defaultLocale];
    const roots = Object.fromEntries(locales.map((locale) => [locale, locale === options.defaultLocale ? '/' : `/${locale}/`]));
    const reserved = [...new Set(['/', '/404/', '/admin/', ...Object.values(roots), ...(configuration.reservedPageRoutes ?? [])])];
    const files = [
        { path: 'src/content/site.ts', content: `import { defineCollection } from 'astro:content';
import { z } from 'astro/zod';
import { glob } from 'astro/loaders';
import { createEditableSiteSchemas } from '@easy-web/core/contracts';

export const siteSchemas = createEditableSiteSchemas(${JSON.stringify(locales)} as const, ${JSON.stringify(options.defaultLocale)});
export const siteCollections = {
  sitePages: defineCollection({
    loader: glob({ pattern: '**/*.md', base: './src/site-content/pages', generateId: ({ entry }) => entry.replace(/\\.md$/, '') }),
    schema: siteSchemas.page,
  }),
  siteHome: defineCollection({
    loader: glob({ pattern: '*.md', base: './src/site-content/home', generateId: ({ entry }) => entry.replace(/\\.md$/, '') }),
    schema: siteSchemas.home,
  }),
  siteSettings: defineCollection({
    loader: glob({ pattern: '*.json', base: './src/site-content/settings' }),
    schema: z.discriminatedUnion('kind', [
      siteSchemas.site,
      siteSchemas.navigation,
    ]),
  }),
};
` },
        { path: 'src/lib/site.ts', content: `import { getEntry } from 'astro:content';
import { resolveEditableSiteSettings } from '@easy-web/core/contracts';

const configuredBasePath: unknown = import.meta.env.EASY_WEB_SITE_BASE;
if (typeof configuredBasePath !== 'string') throw new Error('Site base path is not configured');
export const siteBasePath = configuredBasePath;

export async function readSiteSettings(locale: string, basePath: string) {
  const site = await getEntry('siteSettings', 'site');
  const navigation = await getEntry('siteSettings', 'navigation');
  if (!site || site.data.kind !== 'site' || !navigation || navigation.data.kind !== 'navigation') {
    throw new Error('Site and navigation settings are required');
  }
  return resolveEditableSiteSettings(site.data, navigation.data, locale, basePath);
}
` },
        { path: 'src/site-content/settings/site.json', content: `${JSON.stringify({ kind: 'site', siteName: options.siteName }, null, 2)}\n` },
        { path: 'src/site-content/settings/navigation.json', content: `${JSON.stringify({
            kind: 'navigation',
            mainNav: Object.fromEntries(locales.map((locale) => [locale, [
                { label: locale === 'de' ? 'Startseite' : 'Home', href: roots[locale], order: 0 },
                ...(configuration.navigationByLocale?.[locale] ?? navigation),
                { label: locale === 'de' ? 'Beispielseite' : 'Example page', href: `${roots[locale]}example/` },
            ]])),
            legalNav: Object.fromEntries(locales.map((locale) => [locale, []])),
        }, null, 2)}\n` },
    ];
    if (!configuration.contentCollections) {
        files.push({ path: 'src/content.config.ts', content: "export { siteCollections as collections } from './content/site';\n" });
    }
    for (const locale of locales) {
        const localized = locales.length > 1;
        const pageFolder = localized ? `/${locale}` : '';
        files.push(
            { path: `src/site-content/home/${locale}.md`, content: `---\n${JSON.stringify({
                title: options.siteName, summary: locale === 'de' ? 'Ersetze diesen Beispielinhalt.' : 'Replace this example content.',
            }, null, 2)}\n---\n\n${locale === 'de' ? 'Willkommen' : 'Welcome'}\n` },
            { path: `src/site-content/pages${pageFolder}/example.md`, content: `---\n${JSON.stringify({
                title: locale === 'de' ? 'Beispielseite' : 'Example page', summary: locale === 'de' ? 'Dein Seiteninhalt.' : 'Your page content.',
                slug: 'example', ...(localized ? { locale, translationKey: 'example' } : {}),
            }, null, 2)}\n---\n\n${locale === 'de' ? 'Ersetze diesen Beispielinhalt.' : 'Replace this example content.'}\n` },
            { path: `src/pages${roots[locale]}[slug].astro`, content: `---
import { getCollection, render, type CollectionEntry } from 'astro:content';
import { getAlternateLinks, ambientTrailingSlash } from '@easy-web/core/i18n';
import { editablePagePaths } from '@easy-web/core/contracts';
import Base from '${locale === options.defaultLocale ? '../' : '../../'}layouts/Base.astro';
import Prose from '@easy-web/core/components/Prose.astro';
${localized ? `import { siteBasePath } from '${locale === options.defaultLocale ? '../' : '../../'}lib/site';` : ''}

interface Props { entry: CollectionEntry<'sitePages'>; localizedPaths?: Record<string, string> }
export async function getStaticPaths() {
  const entries = await getCollection('sitePages');
  return editablePagePaths(entries, ${JSON.stringify(locale)}, ${JSON.stringify(roots)}, ${JSON.stringify(reserved)});
}
const { entry${localized ? ', localizedPaths' : ''} } = Astro.props;
const { Content } = await render(entry);
${localized ? `const basePath = siteBasePath;
const alternates = getAlternateLinks({
  path: ${JSON.stringify(roots[locale])} + entry.data.slug + '/', locales: ${JSON.stringify(locales)},
  defaultLocale: ${JSON.stringify(options.defaultLocale)}, baseUrl: new URL(basePath + '/', Astro.site).toString(),
  localizedPaths: [localizedPaths!], trailingSlash: ambientTrailingSlash(),
});
const alternateHref = alternates.find(({ hreflang }) => hreflang !== ${JSON.stringify(locale)} && hreflang !== 'x-default')?.href;
` : ''}
---
<Base title={entry.data.title} description={entry.data.summary}${localized ? ` locale={${JSON.stringify(locale)}} basePath={basePath} alternates={alternates} alternateHref={alternateHref}` : ''}>
  <Prose><h1>{entry.data.title}</h1><Content /></Prose>
</Base>
` },
        );
    }
    return files;
}

export function editableHomePage(options: ShellRecipeOptions, locale: string, locales: readonly string[]): string {
    const localized = locales.length > 1;
    return `---
import { getEntry, render } from 'astro:content';
import Base from '${locale === options.defaultLocale ? '../' : '../../'}layouts/Base.astro';
import Prose from '@easy-web/core/components/Prose.astro';
${localized ? `import { siteBasePath } from '${locale === options.defaultLocale ? '../' : '../../'}lib/site';` : ''}
${localized ? "import { getAlternateLinks, ambientTrailingSlash } from '@easy-web/core/i18n';" : ''}

const entry = await getEntry('siteHome', ${JSON.stringify(locale)});
if (!entry) throw new Error('Missing homepage: ' + ${JSON.stringify(locale)});
const { Content } = await render(entry);
${localized ? `const basePath = siteBasePath;
const alternates = getAlternateLinks({
  path: ${JSON.stringify(locale === options.defaultLocale ? '/' : `/${locale}/`)}, locales: ${JSON.stringify(locales)},
  defaultLocale: ${JSON.stringify(options.defaultLocale)}, baseUrl: new URL(basePath + '/', Astro.site).toString(),
  localizedPaths: [${JSON.stringify(Object.fromEntries(locales.map((item) => [item, item === options.defaultLocale ? '/' : `/${item}/`]))) }],
  trailingSlash: ambientTrailingSlash(),
});
const alternateHref = alternates.find(({ hreflang }) => hreflang !== ${JSON.stringify(locale)} && hreflang !== 'x-default')?.href;
` : ''}
---
<Base title={entry.data.title} description={entry.data.summary}${localized ? ` locale={${JSON.stringify(locale)}} basePath={basePath} alternates={alternates} alternateHref={alternateHref}` : ''}>
  <Prose><h1>{entry.data.title}</h1><Content /></Prose>
</Base>
`;
}
