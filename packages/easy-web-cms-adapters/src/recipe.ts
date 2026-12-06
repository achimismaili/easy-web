import { z } from 'astro/zod';
import {
  contentCompositionSchema,
  type ContentComposition,
} from '@easy-web/core/contracts';
import type { RecipeMetadata } from '@easy-web/core/recipes';
import { buildDecapConfig } from './content/decap-config.js';
import { defineContentType, defineSingleton } from './content/define.js';
import { fieldsForTraits } from './content/trait-field-sets.js';
import { field } from './content/fields.js';
import { fieldSets } from './content/field-sets.js';
import type { ContentTypeDef } from './content/types.js';
import type { FieldDef } from './content/types.js';
import { buildSchemaDecapConfig } from './content/schema-config.js';

export interface EditableSiteEditorSchemas {
  readonly page: z.ZodType;
  readonly home: z.ZodType;
  readonly site: z.ZodType;
  readonly navigation: z.ZodType;
}
export type EditableSiteEditorFields = Partial<Record<keyof EditableSiteEditorSchemas, readonly FieldDef[]>>;

/** Editor metadata is separate from the core/site schemas that validate stored content. */
export function buildEditableSiteDecapConfig(
  schemas: EditableSiteEditorSchemas, locales: readonly [string, ...string[]], rawOptions: unknown,
  extensions: EditableSiteEditorFields = {},
) {
  const options = cmsSiteOptionsSchema.parse(rawOptions);
  const en = options.uiLocale === 'en';
  const page = defineContentType({
    name: 'site_pages', label: en ? 'Pages' : 'Seiten', folder: 'src/site-content/pages',
    locales, slug: '{{slug}}', fields: [
      ...fieldsForTraits(['title', 'slug', 'summary', 'body'], { uiLocale: options.uiLocale }),
      ...(locales.length === 1 ? [field.hidden('locale', { default: locales[0] })] : []),
      ...(extensions.page ?? []),
    ],
  });
  return buildSchemaDecapConfig({
    backend: { name: 'azure', repo: options.backend.repo, tenant_id: options.backend.tenantId, app_id: options.backend.appId, branch: options.backend.branch },
    mediaFolder: options.mediaRoots[0]!, publicFolder: `/${options.mediaRoots[0]!}`, locale: options.uiLocale,
    contentTypes: [{ schema: schemas.page, definition: page }],
    singletons: [
      ...locales.map(locale => ({
        schema: schemas.home,
        definition: defineSingleton({
          name: `home_${locale}`, label: `${en ? 'Homepage' : 'Startseite'} (${locale.toUpperCase()})`,
          file: `src/site-content/home/${locale}.md`,
          fields: [...fieldsForTraits(['title', 'summary', 'body'], { uiLocale: options.uiLocale }), ...(extensions.home ?? [])],
        }),
      })),
      { schema: schemas.site, definition: defineSingleton({
        name: 'site', label: en ? 'Site settings' : 'Seiteneinstellungen', file: 'src/site-content/settings/site.json',
        fields: [field.hidden('kind', { default: 'site' }), ...fieldSets.siteSettings({ uiLocale: options.uiLocale }), ...(extensions.site ?? [])],
      }) },
      { schema: schemas.navigation, definition: defineSingleton({
        name: 'navigation', label: 'Navigation', file: 'src/site-content/settings/navigation.json',
        fields: [field.hidden('kind', { default: 'navigation' }), ...fieldSets.navigation(locales, { uiLocale: options.uiLocale }), ...(extensions.navigation ?? [])],
      }) },
    ],
    singletonsLabel: en ? 'Site settings' : 'Seiteneinstellungen',
  });
}

export const CMS_MEDIA_RECIPE_ID = 'cms.decap-media';
const cmsMediaRuntimeRange = '^1.6.0';
const cmsMediaOrderRuntimeRange = '^1.10.0';

const rootSchema = z.string().regex(/^src\/assets\/[a-z0-9]+(?:[/-][a-z0-9]+)*$/);
const cmsMediaRecipeOptionsSchema = z.strictObject({
  composition: contentCompositionSchema,
  backend: z.strictObject({
    repo: z.string().min(1),
    tenantId: z.string().min(1),
    appId: z.string().min(1),
    branch: z.string().min(1).default('main'),
  }),
  mediaRoots: z.array(rootSchema).min(1).max(20).superRefine((roots, context) => {
    const folded = new Set<string>();
    roots.forEach((root, index) => {
      const key = root.toLocaleLowerCase('en-US');
      if (folded.has(key)) context.addIssue({ code: z.ZodIssueCode.custom, path: [index], message: 'Media roots must not case-collide' });
      if ([...folded].some((previous) => key.startsWith(`${previous}/`) || previous.startsWith(`${key}/`))) {
        context.addIssue({ code: z.ZodIssueCode.custom, path: [index], message: 'Media roots must not overlap' });
      }
      folded.add(key);
    });
  }).readonly(),
  uiLocale: z.enum(['de', 'en']).default('de'),
});

export type CmsMediaRecipeOptions = z.infer<typeof cmsMediaRecipeOptionsSchema>;
export const cmsSiteOptionsSchema = cmsMediaRecipeOptionsSchema.omit({ composition: true });
export type CmsSiteOptions = z.infer<typeof cmsSiteOptionsSchema>;

function identifierTraits(traits: readonly string[]): readonly ('title' | 'slug')[] {
  if (traits.includes('title')) return ['title'];
  if (traits.includes('slug')) return ['slug'];
  return ['title'];
}

function runtimeDefinitions(options: CmsMediaRecipeOptions) {
  const mediaFolder = options.mediaRoots[0]!;
  const publicFolder = `/${mediaFolder}`;
  return options.composition.contentTypes.map((contentType) => {
    const traits = contentType.traits.includes('title') || contentType.traits.includes('slug')
      ? contentType.traits
      : [...identifierTraits(contentType.traits), ...contentType.traits];
    return defineContentType({
      name: contentType.id,
      label: contentType.labels[options.uiLocale] ?? Object.values(contentType.labels)[0] ?? contentType.id,
      folder: `src/content/${contentType.id}`,
      format: 'md',
      slug: '{{slug}}',
      locales: options.composition.contentLocales,
      ...(contentType.publish ? { publish: contentType.publish } : {}),
      mediaFolder,
      publicFolder,
      fields: fieldsForTraits(traits, { uiLocale: options.uiLocale, mediaFolder, publicFolder, optionalImage: contentType.imageOptional }),
    });
  });
}

/** Build the editor from the same trait selections as the page collections, without another schema owner. */
export function buildContentCompositionDecapConfig(rawComposition: unknown, rawOptions: unknown, siteEditing: { readonly editablePages?: boolean } = {}) {
  const composition = contentCompositionSchema.parse(rawComposition);
  const options = cmsSiteOptionsSchema.parse(rawOptions);
  const selected = composition.contentTypes.filter((type) => type.bindings.includes('cms-admin'));
  if (!selected.length && !siteEditing.editablePages) throw new Error('CMS generation requires at least one cms-admin content binding');
  const definitions: ContentTypeDef[] = runtimeDefinitions({ ...options, composition: { ...composition, contentTypes: selected } });
  const locales = composition.contentLocales;
  const en = options.uiLocale === 'en';
  const pageFields = fieldsForTraits(['title', 'slug', 'summary', 'body'], { uiLocale: options.uiLocale });
  const singletons = siteEditing.editablePages ? [
    ...locales.map((locale) => defineSingleton({
      name: `home_${locale}`, label: `${en ? 'Homepage' : 'Startseite'} (${locale.toUpperCase()})`,
      file: `src/site-content/home/${locale}.md`,
      fields: fieldsForTraits(['title', 'summary', 'body'], { uiLocale: options.uiLocale }),
    })),
    defineSingleton({
      name: 'site', label: en ? 'Site settings' : 'Seiteneinstellungen', file: 'src/site-content/settings/site.json',
      fields: [field.hidden('kind', { default: 'site' }), ...fieldSets.siteSettings({ uiLocale: options.uiLocale })],
    }),
    defineSingleton({
      name: 'navigation', label: 'Navigation', file: 'src/site-content/settings/navigation.json',
      fields: [field.hidden('kind', { default: 'navigation' }), ...fieldSets.navigation(locales, { uiLocale: options.uiLocale })],
    }),
  ] : [];
  if (siteEditing.editablePages) definitions.push(defineContentType({
    name: 'site_pages', label: en ? 'Pages' : 'Seiten', folder: 'src/site-content/pages',
    locales, slug: '{{slug}}', fields: pageFields,
  }));
  const config = buildDecapConfig({
    backend: { name: 'azure', repo: options.backend.repo, tenant_id: options.backend.tenantId, app_id: options.backend.appId, branch: options.backend.branch },
    mediaFolder: options.mediaRoots[0]!, publicFolder: `/${options.mediaRoots[0]!}`,
    locale: options.uiLocale, contentTypes: definitions, singletons,
    ...(siteEditing.editablePages ? { singletonsLabel: en ? 'Site settings' : 'Seiteneinstellungen' } : {}),
  });
  if (composition.contentLocales.length < 2) return config;
  return {
    ...config,
    collections: config.collections.map((collection) => {
        if (!('folder' in collection)) return collection;
        const type = selected.find((candidate) => collection.name.startsWith(`${candidate.id}_`));
        const locale = composition.contentLocales.find((candidate) => collection.name === `${type?.id}_${candidate}`);
        return type && locale
            ? { ...collection, label: `${type.labels[locale]} (${locale.toUpperCase()})` }
            : collection;
    }),
  };
}

function definitionsSource(composition: ContentComposition, mediaFolder: string, uiLocale: 'de' | 'en'): string {
  const definitions = composition.contentTypes.map((contentType) => {
    const traits = contentType.traits.includes('title') || contentType.traits.includes('slug')
      ? contentType.traits
      : [...identifierTraits(contentType.traits), ...contentType.traits];
    const label = contentType.labels[uiLocale] ?? Object.values(contentType.labels)[0] ?? contentType.id;
    return `export const ${contentType.id.replace(/-([a-z])/g, (_, letter: string) => letter.toUpperCase())} = defineContentType({\n`
      + `  name: ${JSON.stringify(contentType.id)}, label: ${JSON.stringify(label)}, folder: ${JSON.stringify(`src/content/${contentType.id}`)},\n`
      + `  format: 'md', slug: '{{slug}}', locales: contentLocales,\n`
      + (contentType.publish ? `  publish: ${JSON.stringify(contentType.publish)},\n` : '')
      + `  mediaFolder, publicFolder, fields: fieldsForTraits(${JSON.stringify(traits)}, { uiLocale: ${JSON.stringify(uiLocale)}, mediaFolder, publicFolder${contentType.imageOptional ? ', optionalImage: true' : ''} }),\n});`;
  });
  return `import { defineContentType, fieldsForTraits } from '@easy-web/cms-adapters';\n\n`
    + `export const contentLocales = ${JSON.stringify(composition.contentLocales)} as const;\n`
    + `export const mediaFolder = ${JSON.stringify(mediaFolder)};\nexport const publicFolder = ${JSON.stringify(`/${mediaFolder}`)};\n\n`
    + `${definitions.join('\n\n')}\n`;
}

function contentConfigSource(composition: ContentComposition): string {
  const imports = composition.contentTypes.map((contentType) => contentType.id.replace(/-([a-z])/g, (_, letter: string) => letter.toUpperCase()));
  const entries = composition.contentTypes.map((contentType, index) => {
    const name = imports[index]!;
    return `  ${JSON.stringify(contentType.id)}: defineCollection({ loader: glob({ pattern: '**/*.md', base: ${JSON.stringify(`./src/content/${contentType.id}`)} }), schema: toAstroSchema(${name}) }),`;
  });
  return `import { defineCollection } from 'astro:content';\nimport { glob } from 'astro/loaders';\nimport { toAstroSchema } from '@easy-web/cms-adapters';\nimport { ${imports.join(', ')} } from './content/definitions';\n\nexport const collections = {\n${entries.join('\n')}\n};\n`;
}

const adminHtml = `<!doctype html>\n<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Content Manager</title><link rel="cms-config-url" href="/admin/config.yml" type="text/yaml"></head><body><script src="https://unpkg.com/decap-cms@3.16.3/dist/decap-cms.js"></script></body></html>\n`;

export const cmsMediaRecipe = {
  id: CMS_MEDIA_RECIPE_ID,
  version: '1.5.0',
  protocolVersion: 1,
  compatibleCliRange: '^0.1.0 || ^0.2.0 || ^0.3.0',
  compatibleRuntimeRange: cmsMediaRuntimeRange,
  provides: ['cms.decap-media', 'content.typed-definitions', 'media.preview-copy'],
  requires: ['site.shell'],
  conflicts: [],
  order: { priority: 30, key: 'cms' },
  optionsSchema: cmsMediaRecipeOptionsSchema,
  outputContributions: [
    { kind: 'dependency', id: 'cms.dependencies', target: 'package.json' },
    { kind: 'file', id: 'cms.definitions', target: 'src/content/definitions.ts' },
    { kind: 'configuration', id: 'cms.schema', target: 'src/content.config.ts' },
    { kind: 'configuration', id: 'cms.decap-config', target: 'public/admin/config.yml' },
    { kind: 'route', id: 'cms.admin', target: 'public/admin/index.html' },
    { kind: 'configuration', id: 'cms.astro-markdown-preview', target: 'astro.config.mjs' },
  ],
  validators: [],
  generate: ({ options }) => {
    const parsed = cmsMediaRecipeOptionsSchema.parse(options);
    const cmsRuntimeRange = parsed.composition.contentTypes.some((type) => type.imageOptional)
      ? '^1.14.0'
      : parsed.composition.contentTypes.some((type) => type.publish)
      ? '^1.11.0'
      : parsed.composition.contentTypes.some((type) => type.traits.includes('order'))
      ? cmsMediaOrderRuntimeRange
      : cmsMediaRuntimeRange;
    const definitions = runtimeDefinitions(parsed);
    const config = buildDecapConfig({
      backend: { name: 'azure', repo: parsed.backend.repo, tenant_id: parsed.backend.tenantId, app_id: parsed.backend.appId, branch: parsed.backend.branch },
      mediaFolder: parsed.mediaRoots[0]!, publicFolder: `/${parsed.mediaRoots[0]!}`, locale: parsed.uiLocale,
      contentTypes: definitions,
    });
    const folders = parsed.mediaRoots.map((source) => ({ source, publicPath: `/${source}` }));
    return { files: [
      { path: 'package.json', content: `${JSON.stringify({ dependencies: { '@easy-web/core': cmsMediaRuntimeRange, '@easy-web/cms-adapters': cmsRuntimeRange, '@astrojs/markdown-remark': '^7.3.1', astro: '^7.3.5', sharp: '^0.35.0' } }, null, 2)}\n` },
      { path: 'src/content/definitions.ts', content: definitionsSource(parsed.composition, parsed.mediaRoots[0]!, parsed.uiLocale) },
      { path: 'src/content.config.ts', content: contentConfigSource(parsed.composition) },
      { path: 'public/admin/config.yml', content: `${JSON.stringify(config, null, 2)}\n` },
      { path: 'public/admin/index.html', content: adminHtml },
      { path: 'astro.config.mjs', content: `import { defineConfig } from 'astro/config';\nimport easyWebMarkdown from '@easy-web/core/markdown';\nimport { easyWebCmsPreviewAssets } from '@easy-web/cms-adapters';\n\nexport default defineConfig({ markdown: { remarkPlugins: [easyWebMarkdown] }, integrations: [easyWebCmsPreviewAssets({ folders: ${JSON.stringify(folders)} })] });\n` },
    ] };
  },
} satisfies RecipeMetadata<CmsMediaRecipeOptions>;

export default cmsMediaRecipe;
