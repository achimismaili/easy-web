import { z } from 'astro/zod';
import { createContentSiteRecipes, createShellRecipe, shellRecipe, generatedContentCompositionSchema, validateContentPresentation } from '@easy-web/core/recipes';
import type { RecipeMetadata } from '@easy-web/core/recipes';
import { buildContentCompositionDecapConfig, cmsSiteOptionsSchema } from './recipe.js';
import type { CmsSiteOptions } from './recipe.js';
import { contentCompositionSchema, type ContentComposition } from '@easy-web/core/contracts';

const cmsContentRuntimeRange = '^1.9.0';
const cmsOrderedContentRuntimeRange = '^1.10.0';

/** Compose package-owned contributions before generation; never merge or rewrite generated JavaScript. */
export function createCmsContentSiteRecipes(rawComposition: unknown, rawOptions: unknown, rawShellOptions: unknown = {}, rawPresentation: unknown = {}) {
  const composition = generatedContentCompositionSchema.parse(rawComposition);
  const options = cmsSiteOptionsSchema.parse(rawOptions);
  const shellOptions = shellRecipe.optionsSchema.parse(rawShellOptions);
  const presentation = validateContentPresentation(composition, rawPresentation);
  const runtimeRange = shellOptions.editablePages || (shellOptions.headerVariant && shellOptions.headerVariant !== 'standard') ? '^1.16.0'
    : Object.values(presentation).some((type) => type.photosLayout) ? '^1.15.0'
    : composition.contentTypes.some((type) => type.imageOptional)
      ? '^1.14.0'
    : composition.contentTypes.some((type) => type.publish)
      ? '^1.11.0'
    : composition.contentLocales.length > 1 || composition.contentTypes.some((type) => type.traits.includes('order'))
      ? cmsOrderedContentRuntimeRange
      : cmsContentRuntimeRange;
  buildContentCompositionDecapConfig(composition, options, shellOptions);
  const contentSite = createContentSiteRecipes(composition, {
    mediaFolder: options.mediaRoots[0],
    shellOptions,
    presentation,
    shellConfiguration: cmsShellConfiguration(options),
  });
  return { ...contentSite, cms: cmsEditorRecipe(composition, options, runtimeRange, !!shellOptions.editablePages, true) };
}

function cmsShellConfiguration(options: CmsSiteOptions) {
  const folders = options.mediaRoots.map((source) => ({ source, publicPath: `/${source}` }));
  return {
    imports: [
      "import { unified } from '@astrojs/markdown-remark';",
      "import easyWebMarkdown from '@easy-web/core/markdown';",
      "import { easyWebCmsPreviewAssets } from '@easy-web/cms-adapters';",
    ],
    markdownProcessor: 'unified({ remarkPlugins: [easyWebMarkdown] })',
    integrations: [`easyWebCmsPreviewAssets({ folders: ${JSON.stringify(folders)} })`],
  };
}

function cmsEditorRecipe(composition: ContentComposition, options: CmsSiteOptions, runtimeRange: string, editablePages: boolean, content: boolean): RecipeMetadata {
  return {
    id: 'cms.decap-editor', version: '1.7.1', protocolVersion: 1,
    compatibleCliRange: '^0.1.0 || ^0.2.0 || ^0.3.0', compatibleRuntimeRange: runtimeRange,
    provides: ['cms.decap-editor', 'media.preview-copy'],
    requires: ['site.shell', ...(content ? ['content.typed-definitions'] : [])], conflicts: [],
    order: { priority: 30, key: 'cms' }, optionsSchema: z.strictObject({}),
    outputContributions: [
      { kind: 'dependency', id: 'cms.editor.dependencies', target: 'package.json' },
      { kind: 'configuration', id: 'cms.editor.options', target: 'src/config/cms.ts' },
      ...(editablePages ? [{ kind: 'configuration' as const, id: 'cms.editor.site-fields', target: 'src/config/site-editor.ts' }] : []),
      { kind: 'route', id: 'cms.editor.admin', target: '/admin' },
    ],
    validators: [],
    generate: () => ({ files: [
        { path: 'package.json', content: `${JSON.stringify({ dependencies: {
          '@easy-web/core': runtimeRange, '@easy-web/cms-adapters': runtimeRange,
          '@astrojs/markdown-remark': '^7.3.1', sharp: '^0.35.0',
        } }, null, 2)}\n` },
        { path: 'src/config/cms.ts', content: `export const cmsOptions = ${JSON.stringify(options, null, 2)} as const;\n` },
        ...(editablePages ? [{ path: 'src/config/site-editor.ts', content: `import type { EditableSiteEditorFields } from '@easy-web/cms-adapters';

export const siteEditorFields = {} satisfies EditableSiteEditorFields;
` }] : []),
        { path: 'src/pages/admin.astro', content: `---
import AdminPage from '@easy-web/cms-adapters/components/AdminPage.astro';
import { buildContentCompositionDecapConfig${editablePages ? ', buildEditableSiteDecapConfig' : ''} } from '@easy-web/cms-adapters';
${content ? "import { composition } from '../content/definitions';" : `const composition = ${JSON.stringify(composition)} as const;`}
import { cmsOptions } from '../config/cms';
${editablePages ? `import { siteSchemas } from '../content/site';
import { siteEditorFields } from '../config/site-editor';` : ''}

${content ? 'const contentConfig = buildContentCompositionDecapConfig(composition, cmsOptions);' : ''}
${editablePages ? `const siteConfig = buildEditableSiteDecapConfig(siteSchemas, ${JSON.stringify(composition.contentLocales)} as const, cmsOptions, siteEditorFields);
const config = { ...siteConfig, collections: [${content ? '...contentConfig.collections, ' : ''}...siteConfig.collections] };`
    : 'const config = contentConfig;'}
---
<AdminPage config={config} lang={cmsOptions.uiLocale} />
` },
      ] }),
  };
}

/** A page-editable shell needs no unrelated collection solely to enable its editor. */
export function createCmsShellRecipes(rawShellOptions: unknown, rawOptions: unknown) {
  const shellOptions = shellRecipe.optionsSchema.parse(rawShellOptions);
  if (!shellOptions.editablePages) throw new Error('A standalone CMS shell requires editablePages');
  const options = cmsSiteOptionsSchema.parse(rawOptions);
  const composition = contentCompositionSchema.parse({ contentLocales: [shellOptions.defaultLocale], contentTypes: [] });
  buildContentCompositionDecapConfig(composition, options, shellOptions);
  return {
    shell: createShellRecipe(shellOptions, [], cmsShellConfiguration(options)),
    cms: cmsEditorRecipe(composition, options, '^1.16.0', true, false),
  };
}
