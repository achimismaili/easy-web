import { describe, expect, it } from 'vitest';
import corePackage from '../../../package.json' with { type: 'json' };
import { buildShellFiles, createShellRecipe, shellRecipe } from '../shell-recipe.js';

const CONTRIBUTION_FILE_PATH: Record<string, string> = {
    'shell.astro-config': 'astro.config.mjs',
    'shell.dependencies': 'package.json',
    'shell.pnpm-workspace': 'pnpm-workspace.yaml',
    'shell.base-layout': 'src/layouts/Base.astro',
    'shell.home': 'src/pages/index.astro',
    'shell.404': 'src/pages/404.astro',
    'shell.localized-paths': 'src/lib/localized-paths.ts',
    'shell.tsconfig': 'tsconfig.json',
    'shell.gitignore': '.gitignore',
};

describe('shell recipe', () => {
    it('generates a file for every declared contribution', () => {
        const files = buildShellFiles({});
        const filePaths = new Set(files.map((file) => file.path));

        for (const contribution of shellRecipe.outputContributions) {
            const expectedPath = CONTRIBUTION_FILE_PATH[contribution.id];
            expect(expectedPath, `missing file-path mapping for ${contribution.id}`).toBeDefined();
            expect(filePaths.has(expectedPath!), `missing generated file for ${contribution.id} at ${expectedPath}`).toBe(true);
        }
        expect(files.length).toBe(shellRecipe.outputContributions.length);
    });

    it('wires the SEO integration into astro.config.mjs', () => {
        const files = buildShellFiles({});
        const config = files.find((file) => file.path === 'astro.config.mjs')!;
        expect(config.content).toContain('easyWebSeo');
        expect(config.content).toContain('replace-with-your-domain.example');
    });

    it('sets noIndex true in config when the option is enabled', () => {
        const files = buildShellFiles({ noIndex: true });
        const config = files.find((file) => file.path === 'astro.config.mjs')!;
        expect(config.content).toContain('noIndex: true');
        expect(files.find((file) => file.path === 'src/layouts/Base.astro')!.content).toContain('<SeoHead');
        expect(files.some((file) => file.path === 'public/robots.txt')).toBe(false);
    });

    it.each(['https://example.test', 'http://example.test', 'https://example.test/preview/'])(
        'emits the supplied site URL %s',
        (siteUrl) => {
            const config = buildShellFiles({ siteUrl }).find(({ path }) => path === 'astro.config.mjs')!;
            expect(config.content).toContain(`site: ${JSON.stringify(siteUrl)},`);
            expect(config.content).not.toContain('replace-with-your-domain.example');
        },
    );

    it.each([
        '', 'not-a-url', '/preview', '//example.test', 'https://',
        'https:example.test', 'file:///tmp/site', 'ftp://example.test',
        'https://user@example.test', 'https://example.test/?q=preview', 'https://example.test/#preview',
    ])('rejects an invalid public site URL %s', (siteUrl) => {
        expect(shellRecipe.optionsSchema.safeParse({ siteUrl }).success).toBe(false);
    });

    it('never emits a real domain', () => {
        const files = buildShellFiles({});
        for (const file of files) {
            expect(file.content).not.toMatch(/ismaili\.de|harleyrentflorida|party200|tv-1927/);
        }
    });

    it('gitignores node_modules', () => {
        const files = buildShellFiles({});
        const gitignore = files.find((file) => file.path === '.gitignore')!;
        expect(gitignore.content).toContain('node_modules');
    });

    it('keeps the generated Astro range inside the core peer range', () => {
        const files = buildShellFiles({});
        const manifestFile = files.find((file) => file.path === 'package.json')!;
        const manifest = JSON.parse(manifestFile.content) as { dependencies: { astro: string } };
        const generatedMinimum = Number(/^\^(\d+)\./.exec(manifest.dependencies.astro)?.[1]);
        const peerBounds = /^>=(\d+)\.0\.0 <(\d+)\.0\.0$/.exec(corePackage.peerDependencies.astro);

        expect(peerBounds, 'core Astro peer range must retain explicit major bounds').not.toBeNull();
        expect(generatedMinimum).toBeGreaterThanOrEqual(Number(peerBounds![1]));
        expect(generatedMinimum).toBeLessThan(Number(peerBounds![2]));
        expect(manifest.dependencies.astro).toBe('^7.3.5');
    });

    it('allows required dependency builds under pnpm 11', () => {
        const files = buildShellFiles({});
        const workspace = files.find((file) => file.path === 'pnpm-workspace.yaml')!;

        expect(workspace.content).toBe('allowBuilds:\n  esbuild: true\n  sharp: true\n');
    });

    it('keeps the shell-only runtime floor independent of content generation', () => {
        const manifest = JSON.parse(buildShellFiles({}).find(({ path }) => path === 'package.json')!.content);
        expect(manifest.dependencies['@easy-web/core']).toBe('^1.5.0');
        expect(manifest.dependencies['@easy-web/cms-adapters']).toBeUndefined();
        expect(manifest.dependencies.sharp).toBeUndefined();
        expect(shellRecipe.compatibleRuntimeRange).toBe('^1.5.0');
    });

    it.each([undefined, ['de', 'en']])('initializes the document theme before rendering for locales %j', (contentLocales) => {
        const layout = buildShellFiles({ defaultLocale: 'de' }, [], { contentLocales })
            .find(({ path }) => path === 'src/layouts/Base.astro')!.content;

        expect(layout).toContain("import { noFlashScript } from '@easy-web/core/theme';");
        expect(layout.indexOf('<script is:inline set:html={noFlashScript}>')).toBeLessThan(layout.indexOf('<SeoHead'));
        expect(layout).toContain(`body {
    margin: 0;
    background: var(--ew-surface);
    color: var(--ew-on-surface);
    font-family: var(--ew-font-sans);
  }`);
    });

    it('declares editable content and top-level page routes only when requested', async () => {
        const options = shellRecipe.optionsSchema.parse({ editablePages: true });
        const recipe = createShellRecipe(options);
        const output = await recipe.generate({ options, capabilities: [], contributions: [] });
        const paths = output.files.map(({ path }) => path);
        expect(JSON.parse(String(output.files.find(({ path }) => path === 'package.json')?.content)).dependencies['@easy-web/core']).toBe('^1.16.0');
        expect(recipe.compatibleRuntimeRange).toBe('^1.16.0');
        expect(paths).toContain('src/pages/[slug].astro');
        expect(paths).toContain('src/site-content/home/en.md');
        expect(paths).toContain('src/site-content/settings/navigation.json');
        expect(new Set(recipe.outputContributions.map(({ id }) => id)).size).toBe(recipe.outputContributions.length);
        expect(output.files.find(({ path }) => path === 'src/layouts/Base.astro')?.content).toContain('await readSiteSettings');
        expect(output.files.find(({ path }) => path === 'src/pages/index.astro')?.content).toContain("getEntry('siteHome'");
        expect(buildShellFiles({}).some(({ path }) => path.startsWith('src/site-content'))).toBe(false);
    });

    it('configures only validated tokens, font families and existing header variants', () => {
        const files = buildShellFiles({
            headerVariant: 'centered',
            theme: { light: { primary: '#123abc' }, dark: { primary: '#cba321' }, fonts: { sans: ['Example Sans', 'SYSTEM-UI'] } },
        });
        expect(files.find(({ path }) => path === 'src/layouts/Base.astro')?.content).toContain('HeaderCentered.astro');
        const css = files.find(({ path }) => path === 'src/styles/site.css')!.content;
        expect(css).toContain('--ew-font-sans: "Example Sans", system-ui;');
        expect(css).toContain('@media (prefers-color-scheme: dark)');
        expect(css).toContain(':root[data-theme="dark"]');
        expect(buildShellFiles({}).some(({ path }) => path === 'src/styles/site.css')).toBe(false);
        for (const options of [
            { headerVariant: 'unknown' }, { theme: { light: { unknown: '#123abc' } } },
            { theme: { light: { primary: '#123abc; color: red' } } },
            { theme: { fonts: { sans: ['Example; } body { color: red'] } } },
        ]) expect(shellRecipe.optionsSchema.safeParse(options).success).toBe(false);
    });

    it('opts only localized content shells into manual routes and rendered sitemap alternates', () => {
        const files = buildShellFiles({ defaultLocale: 'de' }, [], {
            contentLocales: ['de', 'en'],
            navigationByLocale: { de: [{ label: 'Beiträge', href: '/beitraege/' }], en: [{ label: 'Entries', href: '/entries/' }] },
            localizedPaths: [{ de: '/', en: '/en/' }, { de: '/beitraege/', en: '/entries/' }],
        });
        const config = files.find(({ path }) => path === 'astro.config.mjs')!.content;
        const layout = files.find(({ path }) => path === 'src/layouts/Base.astro')!.content;
        const root = files.find(({ path }) => path === 'src/pages/index.astro')!.content;
        const englishHome = files.find(({ path }) => path === 'src/pages/en/index.astro')!.content;
        expect(config).toContain('i18n: { defaultLocale: "de", locales: ["de","en"] }');
        expect(config).toContain('"synchronizeRenderedAlternates":true');
        expect(config).toContain('"de":"de","en":"en"');
        expect(layout).toContain('<html lang={currentLang}>');
        expect(layout).toContain('navigationByLocale[currentLang]');
        expect(layout).toContain('alternates={alternates}');
        expect(layout).toContain('import.meta.env.BASE_URL');
        expect(root).toContain('Willkommen');
        expect(root).toContain('getAlternateLinks');
        expect(englishHome).toContain('Welcome');
        expect(files.find(({ path }) => path === 'src/lib/localized-paths.ts')?.content).toContain('"/beitraege/"');
    });
});
