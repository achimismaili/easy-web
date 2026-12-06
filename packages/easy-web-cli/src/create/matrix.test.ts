// Generated-project matrix (plan todo 15).
//
// Drives the REAL createSite pipeline (compose -> stage -> commit) with a mocked install runner.
// Only profiles that are composable today are exercised; everything else is an explicit
// it.skip / documented gap, never fabricated coverage:
//   - legacy standalone cms + shell still conflicts; the composition-aware CMS path is covered.
//   - money: no recipe consumes the `money` trait.
//   - bilingual DE/EN: generated content and CMS localization are exercised below.
//   - legal enabled/disabled: shell has no legal toggle.
//   - axe: no axe package is available in the monorepo, and none was added (documented gap).
// Real astro check + astro build ARE run on createSite output. A generated target has no
// node_modules, so its files are copied (minus .git) under packages/auth or apps/contract-fixture,
// which own the relevant test dependencies. Astro runs under the test runner's Node version without an installer.
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { cp, mkdtemp, mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { authRecipe } from '@easy-web/auth/recipe';
import { composeRecipes, outputPath } from './compose.js';
import { parseCreateConfig, selectionsFor } from './config.js';
import type { RecipeSelection } from './config.js';
import { createSite } from './run.js';
import { git } from './git.js';
import { listFiles } from './stage.js';
import type { InstallRunner } from './install.js';

vi.setConfig({ testTimeout: 60_000 });

let root: string;
beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'easy-web-matrix-'));
    vi.stubEnv('GIT_AUTHOR_NAME', 'Matrix Test');
    vi.stubEnv('GIT_AUTHOR_EMAIL', 'matrix@example.invalid');
    vi.stubEnv('GIT_COMMITTER_NAME', 'Matrix Test');
    vi.stubEnv('GIT_COMMITTER_EMAIL', 'matrix@example.invalid');
});
afterEach(async () => {
    vi.unstubAllEnvs();
    await rm(root, { recursive: true, force: true });
});

const cmsOptions = {
    composition: { contentLocales: ['en'], contentTypes: [], reservedRoutes: [] },
    backend: { repo: 'org/project/repo', tenantId: 'PLACEHOLDER', appId: 'PLACEHOLDER' },
    mediaRoots: ['src/assets/images'],
};

interface Profile {
    readonly name: string;
    readonly recipes: Record<string, unknown>;
    readonly auth: boolean;
}

const validProfiles: readonly Profile[] = [
    { name: 'minimal (shell only)', recipes: { shell: { siteName: 'Matrix Site' } }, auth: false },
    { name: 'minimal, de default locale + theme/brand name', recipes: { shell: { siteName: 'Marke', defaultLocale: 'de' } }, auth: false },
    { name: 'shell + auth', recipes: { shell: { siteName: 'Matrix Site' }, auth: {} }, auth: true },
];

async function walk(directory: string, prefix = ''): Promise<string[]> {
    const out: string[] = [];
    for (const entry of await readdir(directory, { withFileTypes: true })) {
        if (entry.name === '.git') continue;
        const relative = prefix ? `${prefix}/${entry.name}` : entry.name;
        if (entry.isDirectory()) out.push(...await walk(join(directory, entry.name), relative));
        else out.push(relative);
    }
    return out.sort();
}

describe('generated-project matrix: valid profiles', () => {
    for (const profile of validProfiles) {
        describe(profile.name, () => {
            it('creates one commit, emits graphs, has structural routes and the right auth island count', async () => {
                // Given
                const target = join(root, 'site');
                const runner = vi.fn<InstallRunner>();
                const config = parseCreateConfig({ target, recipes: profile.recipes });
                // When
                const result = await createSite(config, undefined, { install: false, runner });
                // Then: one commit, clean tree, no install spawned
                expect(await git(target, ['rev-list', '--count', 'HEAD'])).toBe('1');
                expect(await git(target, ['status', '--porcelain'])).toBe('');
                expect(runner).not.toHaveBeenCalled();
                // graphs
                expect(result.graphJson.length).toBeGreaterThan(0);
                expect(result.graphMermaid.length).toBeGreaterThan(0);
                expect(JSON.parse(result.graphJson)).toBeTypeOf('object');
                expect(result.graphJson).toContain('site.shell');
                expect(result.graphMermaid).toContain('site.shell');
                expect(result.graphJson.includes('auth.single-island')).toBe(profile.auth);
                // structural routes: every declared contribution exists as a file
                const files = await walk(target);
                const declared = selectionsFor(config).flatMap(({ recipe }) => recipe.outputContributions.map(outputPath));
                for (const path of declared) expect(files, `missing ${path}`).toContain(path);
                expect(files).toContain('src/pages/index.astro');
                expect(files).toContain('src/pages/404.astro');
                expect(files).toContain('pnpm-lock.yaml');
                // structural single-island rule: exactly one client island directive iff auth selected
                let islands = 0;
                const leaks: string[] = [];
                for (const path of files.filter((file) => /\.(astro|tsx|ts|mjs|json)$/.test(file))) {
                    const text = await readFile(join(target, path), 'utf8');
                    islands += (text.match(/client:(?:only|load|idle|visible)/g) ?? []).length;
                    if (/\[object Object\]|\bundefined\b(?=["'<])|NaN</.test(text)) leaks.push(path);
                }
                expect(islands).toBe(profile.auth ? 1 : 0);
                expect(leaks).toEqual([]);
                expect(files.includes('src/components/AuthMount.astro')).toBe(profile.auth);
                // default locale flows into the generated layout
                if (profile.name.includes('de default')) {
                    expect(await readFile(join(target, 'src/layouts/Base.astro'), 'utf8')).toContain('const currentLang = "de"');
                }
            });

            it('is deterministic: two independent creations give identical graph JSON, Mermaid and file bytes', async () => {
                // Given
                const first = join(root, 'a');
                const second = join(root, 'b');
                const opts = { install: false } as const;
                // When
                const one = await createSite(parseCreateConfig({ target: first, recipes: profile.recipes }), undefined, opts);
                const two = await createSite(parseCreateConfig({ target: second, recipes: profile.recipes }), undefined, opts);
                // Then
                expect(two.graphJson).toBe(one.graphJson);
                expect(two.graphMermaid).toBe(one.graphMermaid);
                const names = await listFiles(first);
                expect(await listFiles(second)).toEqual(names);
                for (const name of names) {
                    expect(await readFile(join(second, name), 'utf8')).toBe(await readFile(join(first, name), 'utf8'));
                }
            });
        });
    }

    it('mocked installer runs only on explicit install, after the commit, offline', async () => {
        // Given
        const target = join(root, 'site');
        const runner = vi.fn<InstallRunner>(async (cwd) => {
            expect(await git(cwd, ['rev-list', '--count', 'HEAD'])).toBe('1');
        });
        // When
        await createSite(parseCreateConfig({ target, recipes: { auth: {} } }), undefined, { install: true, runner });
        // Then
        expect(runner).toHaveBeenCalledOnce();
    });
});

const here = dirname(fileURLToPath(import.meta.url));
const authPackage = resolve(here, '..', '..', '..', 'auth');
const contentPackage = resolve(authPackage, '..', '..', 'apps', 'contract-fixture');
const authSource = join(authPackage, 'src', 'index.ts').replaceAll('\\', '/');
const astroPackage = join(authPackage, 'node_modules', 'astro');
const astroBin = resolve(astroPackage, JSON.parse(readFileSync(join(astroPackage, 'package.json'), 'utf8')).bin.astro);

function runAstro(command: 'check' | 'build', root: string): Promise<string> {
    return new Promise((done, fail) => {
        const child = spawn(process.execPath, [astroBin, command, '--root', root], {
            cwd: root, env: { ...process.env, CI: 'true', NO_COLOR: '1' },
        });
        let output = '';
        child.stdout.on('data', (chunk) => { output += String(chunk); });
        child.stderr.on('data', (chunk) => { output += String(chunk); });
        const timer = setTimeout(() => { child.kill(); fail(new Error(`astro ${command} timed out\n${output}`)); }, 120_000);
        child.on('error', (error) => { clearTimeout(timer); fail(error); });
        child.on('close', (code) => {
            clearTimeout(timer);
            if (code === 0) done(output); else fail(new Error(`astro ${command} exit ${code}\n${output}`));
        });
    });
}

async function readDevPage(root: string, route: string): Promise<string> {
    // Astro disables its development request handler when VITEST is set.
    const child = spawn(process.execPath, [astroBin, 'dev', '--root', root, '--host', '127.0.0.1', '--port', '0'], {
        cwd: root, env: { ...process.env, VITEST: undefined, NODE_ENV: 'development', CI: 'true', NO_COLOR: '1' },
    });
    let serverOutput = '';
    try {
        const origin = await new Promise<string>((done, fail) => {
            let output = '';
            const timer = setTimeout(() => fail(new Error(`astro dev timed out\n${output}`)), 30_000);
            const read = (chunk: Buffer) => {
                output += String(chunk);
                serverOutput += String(chunk);
                const match = output.match(/http:\/\/127\.0\.0\.1:\d+\//);
                if (match) { clearTimeout(timer); done(match[0]); }
            };
            child.stdout.on('data', read);
            child.stderr.on('data', read);
            child.on('error', (error) => { clearTimeout(timer); fail(error); });
            child.on('close', (code) => { clearTimeout(timer); fail(new Error(`astro dev exited ${code}\n${output}`)); });
        });
        const response = await fetch(new URL(route, origin));
        if (!response.ok) throw new Error(`astro dev returned ${response.status} for ${origin}${route}: ${await response.text()}\n${serverOutput}`);
        return await response.text();
    } finally {
        if (child.exitCode === null && child.signalCode === null) {
            const stopped = new Promise<void>((done) => child.once('close', () => done()));
            child.kill();
            await stopped;
        }
    }
}

describe('generated-project matrix: real astro check + build on createSite output', () => {
    const contentComposition = {
        contentLocales: ['en'],
        contentTypes: [{
            id: 'entries', primary: true, labels: { en: 'Entries' }, routes: { en: '/library/entries/' },
            traits: ['title', 'slug', 'summary', 'image', 'body'], bindings: ['list', 'detail', 'navigation'],
        }, {
            id: 'example-note', labels: { en: 'Notes' }, routes: { en: '/notes/' },
            traits: ['title', 'slug', 'body'], bindings: ['list', 'detail'],
        }],
    };
    const cmsComposition = {
        ...contentComposition, contentTypes: contentComposition.contentTypes.map((type, index) => ({
            ...type, bindings: [...type.bindings, ...(index === 0 ? ['cms-admin'] : [])],
        })),
    };
    const editorOptions = {
        backend: cmsOptions.backend, mediaRoots: ['src/assets/images'], uiLocale: 'en',
    };

    it.each([false, true])('renders optional covers and photo lightboxes with fallback=%s', async (fallback) => {
        const target = join(root, 'optional-images');
        const composition = {
            contentLocales: ['en'],
            contentTypes: [{
                id: 'entries', labels: { en: 'Entries' }, routes: { en: '/entries/' },
                traits: ['title', 'slug', 'image', 'photos', 'body'], imageOptional: true,
                bindings: ['list', 'detail', 'cms-admin'],
            }],
        };
        await createSite(parseCreateConfig({ target, composition, recipes: {
            cms: editorOptions,
            ...(fallback ? { content: { presentation: { entries: { photosLayout: 'lightbox', imageFallback: 'first-photo' } } } } : {}),
        } }), undefined, { install: false });
        const fixture = await mkdtemp(join(contentPackage, '.matrix-fixture-'));
        try {
            for (const entry of await readdir(target)) {
                if (entry !== '.git') await cp(join(target, entry), join(fixture, entry), { recursive: true });
            }
            const folder = join(fixture, 'src', 'content', 'entries');
            const document = (slug: string, image: unknown, photos?: unknown) =>
                `---\n${JSON.stringify({ title: slug, slug, ...(image === undefined ? {} : { image }), ...(photos === undefined ? {} : { photos }) })}\n---\n\nSynthetic content.\n`;
            const cover = { src: '../../assets/images/content-example.svg', alt: 'Synthetic cover' };
            const photo = { src: cover.src, alt: 'Gallery only' };
            for (const [slug, image, photos] of [
                ['missing', undefined, [photo]], ['empty', [], undefined], ['cleared', null, undefined],
                ['object', cover, [photo]], ['editor', [cover], undefined],
            ] as const) {
                await writeFile(join(folder, `${slug}.md`), document(slug, image, photos));
            }
            expect(await runAstro('check', fixture)).toContain('0 errors');
            await runAstro('build', fixture);
            const list = await readFile(join(fixture, 'dist', 'entries', 'index.html'), 'utf8');
            expect(list).toContain('alt="Synthetic cover"');
            expect(list.includes('alt="Gallery only"')).toBe(fallback);
            const missing = await readFile(join(fixture, 'dist', 'entries', 'missing', 'index.html'), 'utf8');
            expect(missing).toContain('alt="Gallery only"');
            expect(missing.includes('og:image')).toBe(fallback);
            expect(missing.includes('data-lightbox-root')).toBe(fallback);
            expect(missing).not.toContain('[object Object]');
            for (const slug of ['empty', 'cleared']) {
                const detail = await readFile(join(fixture, 'dist', 'entries', slug, 'index.html'), 'utf8');
                expect(detail).not.toContain('<img');
                expect(detail).not.toContain('og:image');
            }
            for (const slug of ['object', 'editor']) {
                expect(await readFile(join(fixture, 'dist', 'entries', slug, 'index.html'), 'utf8')).toContain('alt="Synthetic cover"');
            }
            const admin = await readFile(join(fixture, 'dist', 'admin', 'index.html'), 'utf8');
            const match = admin.match(/window\.initCMS\(\{ config: ([\s\S]*?) \}\);/);
            if (!match) throw new Error('Missing built Decap configuration');
            const image = JSON.parse(match[1]).collections[0].fields.find((field: { name: string }) => field.name === 'image');
            expect(image).toMatchObject({ widget: 'list', required: false, max: 1 });
            expect(image.fields.find((field: { name: string }) => field.name === 'alt').required).toBe(true);
            const invalid = join(folder, 'invalid.md');
            for (const value of [[{ src: cover.src }], [{ ...cover, alt: ' ' }], [cover, cover]]) {
                await writeFile(invalid, document('invalid', value));
                await expect(runAstro('build', fixture)).rejects.toThrow(/image|alt/i);
            }
        } finally {
            await rm(fixture, { recursive: true, force: true });
        }
    }, 120_000);
    it.each([
        { name: 'standalone with regional locale', cms: false, bilingual: false },
        { name: 'standalone CMS', cms: true, bilingual: false },
        { name: 'bilingual CMS with collections', cms: true, bilingual: true },
    ])('builds edited homepage, pages and navigation: $name', async ({ cms, bilingual }) => {
        const target = join(root, 'editable');
        const locales = bilingual ? ['de', 'en'] : [cms ? 'en' : 'en-US'];
        const headerVariant = bilingual ? 'flyout' : cms ? 'hide-on-scroll' : 'centered';
        const composition = bilingual ? {
            contentLocales: locales,
            contentTypes: [{
                id: 'entries', labels: { de: 'Eintraege', en: 'Entries' },
                routes: { de: '/beitraege/', en: '/entries/' },
                traits: ['title', 'slug', 'body'], bindings: ['list', 'detail', 'cms-admin'],
            }],
        } : undefined;
        await createSite(parseCreateConfig({
            target, composition, recipes: {
                shell: {
                    editablePages: true, defaultLocale: locales[0], siteUrl: 'https://example.test',
                    headerVariant,
                    theme: { light: { primary: '#123abc' }, dark: { primary: '#cba321' }, fonts: { sans: ['Example Sans', 'system-ui'] } },
                },
                ...(cms ? { cms: editorOptions } : {}),
            },
        }), undefined, { install: false });
        const fixture = await mkdtemp(join(contentPackage, '.matrix-fixture-'));
        try {
            for (const entry of await readdir(target)) {
                if (entry !== '.git') await cp(join(target, entry), join(fixture, entry), { recursive: true });
            }
            const configPath = join(fixture, 'astro.config.mjs');
            await writeFile(configPath, (await readFile(configPath, 'utf8')).replace('site: "https://example.test",', 'site: "https://example.test",\n  base: "/preview",'));
            const siteFolder = join(fixture, 'src', 'site-content');
            if (cms && !bilingual) {
                const schemasPath = join(fixture, 'src', 'content', 'site.ts');
                const source = await readFile(schemasPath, 'utf8');
                await writeFile(schemasPath, source.replace('export const siteSchemas =', 'const baseSchemas =')
                    .replace('export const siteCollections =', `export const siteSchemas = {
  ...baseSchemas,
  page: baseSchemas.page.extend({
    capacity: z.number().int().min(0).max(1000).optional(),
    tagline: z.string().min(1).refine(value => value === 'Approved', 'Tagline must be Approved'),
    visitDate: z.iso.date().optional(),
  }),
};
export const siteCollections =`));
                await writeFile(join(fixture, 'src', 'config', 'site-editor.ts'), `import { field } from '@easy-web/cms-adapters';
export const siteEditorFields = { page: [
  field.number('capacity', { label: 'Capacity', required: false }),
  field.string('tagline', { label: 'Tagline' }),
  field.date('visitDate', { label: 'Visit date', required: false }),
] };
`);
                const pagePath = join(fixture, 'src', 'pages', '[slug].astro');
                await writeFile(pagePath, (await readFile(pagePath, 'utf8')).replace('<Prose>', '<Prose><p data-extension>{entry.data.capacity} {entry.data.tagline} {entry.data.visitDate}</p>'));
            }
            await writeFile(join(siteFolder, 'settings', 'site.json'), JSON.stringify({ kind: 'site', siteName: 'Edited site name' }));
            const mainNav = Object.fromEntries(locales.map((locale) => [locale, [
                { label: 'Second link', href: 'https://example.test/elsewhere', order: 2 },
                { label: 'Edited navigation', href: locale === 'en' && bilingual ? '/en/contact-en/' : '/contact/', order: 1 },
                ...(bilingual ? [{ label: 'Edited parent', href: '/parent/', order: 3, children: [{ label: 'Edited child', href: '/child/' }] }] : []),
            ]]));
            await writeFile(join(siteFolder, 'settings', 'navigation.json'), JSON.stringify({
                kind: 'navigation', mainNav,
                legalNav: Object.fromEntries(locales.map((locale) => [locale, [{ label: 'Owner legal page', href: '/legal/' }]])),
                ...(bilingual ? { skipLabel: { de: 'Skip edited content', en: 'Skip edited content' } } : {}),
            }));
            for (const locale of locales) {
                await writeFile(join(siteFolder, 'home', `${locale}.md`), '---\n{"title":"Edited homepage","summary":"Home summary"}\n---\n\nOwner-authored homepage.\n');
                const pageFolder = join(siteFolder, 'pages', ...(bilingual ? [locale] : []));
                await writeFile(join(pageFolder, 'example.md'), `---\n${JSON.stringify({
                    title: 'Edited page', summary: 'Page summary', slug: locale === 'en' && bilingual ? 'contact-en' : 'contact',
                    ...(bilingual ? { locale, translationKey: 'contact' } : {}),
                    ...(cms && !bilingual ? { capacity: 42, tagline: 'Approved', visitDate: '2026-12-06' } : {}),
                })}\n---\n\nOwner-authored page.\n`);
            }
            expect(await runAstro('check', fixture)).toContain('0 errors');
            await runAstro('build', fixture);
            const home = await readFile(join(fixture, 'dist', 'index.html'), 'utf8');
            const page = await readFile(join(fixture, 'dist', 'contact', 'index.html'), 'utf8');
            expect(home).toContain('Owner-authored homepage.');
            expect(page).toContain('Owner-authored page.');
            if (cms && !bilingual) expect(page).toMatch(/data-extension[^>]*>42 Approved 2026-12-06<\/p>/);
            expect(page).toContain('Edited site name');
            expect(page).toContain('href="/preview/contact/"');
            expect(page).toContain('href="/preview/legal/"');
            expect(page).toContain('href="https://example.test/elsewhere"');
            expect(page.indexOf('Edited navigation')).toBeLessThan(page.indexOf('Second link'));
            expect(page).toContain('https://example.test/preview/contact/');
            expect(home).toContain(`href="/preview/" class="ew-header-${headerVariant}__brand"`);
            const assets = await walk(join(fixture, 'dist'));
            const css = (await Promise.all(assets.filter((path) => path.endsWith('.css')).map((path) => readFile(join(fixture, 'dist', path), 'utf8')))).join('\n');
            expect(css).toMatch(/--ew-primary:\s*#123abc/);
            expect(css).toMatch(/--ew-primary:\s*#cba321/);
            expect(css).toContain('Example Sans');
            if (bilingual) {
                expect(page).toContain('hreflang="en"');
                expect(page).toContain('href="/preview/child/"');
                expect(page).toContain('Skip edited content');
                const english = await readFile(join(fixture, 'dist', 'en', 'contact-en', 'index.html'), 'utf8');
                expect(english).toContain('href="/preview/en/contact-en/"');
            }
            if (cms) {
                const admin = await readFile(join(fixture, 'dist', 'admin', 'index.html'), 'utf8');
                const match = admin.match(/window\.initCMS\(\{ config: ([\s\S]*?) \}\);/);
                if (!match) throw new Error('Missing built Decap configuration');
                const config = JSON.parse(match[1]);
                expect(config.collections.find((collection: { name: string }) => collection.name === (bilingual ? 'site_pages_de' : 'site_pages')).folder).toBe(`src/site-content/pages${bilingual ? '/de' : ''}`);
                const settings = config.collections.find((collection: { name: string }) => collection.name === 'site_config');
                expect(settings.files.map((file: { file: string }) => file.file)).toContain(`src/site-content/home/${locales[0]}.md`);
                expect(settings.files.find((file: { name: string }) => file.name === 'navigation').fields.some((field: { name: string }) => field.name === 'mainNav')).toBe(true);
                if (!bilingual) {
                    const pages = config.collections.find((collection: { name: string }) => collection.name === 'site_pages');
                    expect(pages.fields.find((field: { name: string }) => field.name === 'capacity')).toMatchObject({ min: 0, max: 1000, value_type: 'int' });
                    expect(pages.fields.find((field: { name: string }) => field.name === 'visitDate')).toMatchObject({ format: 'YYYY-MM-DD', time_format: false });
                    const entryPath = join(siteFolder, 'pages', 'example.md');
                    const valid = await readFile(entryPath, 'utf8');
                    for (const [from, to, error] of [
                        ['"capacity":42', '"capacity":1.5', 'capacity'],
                        ['"capacity":42', '"capacity":1001', 'capacity'],
                        ['"tagline":"Approved"', '"tagline":"Invalid"', 'Tagline must be Approved'],
                        ['"visitDate":"2026-12-06"', '"visitDate":null', 'visitDate'],
                    ]) {
                        await writeFile(entryPath, valid.replace(from, to));
                        await expect(runAstro('build', fixture)).rejects.toThrow(error);
                    }
                    await writeFile(entryPath, valid);
                }
            }
            const pageFolder = join(siteFolder, 'pages', ...(bilingual ? ['de'] : []));
            const existing = await readFile(join(pageFolder, 'example.md'), 'utf8');
            const invalid = join(pageFolder, 'invalid.md');
            await writeFile(invalid, existing);
            await expect(runAstro('build', fixture)).rejects.toThrow('Duplicate or reserved editable page route');
            await writeFile(invalid, existing.replace('"slug":"contact"', `"slug":"${bilingual ? 'beitraege' : 'admin'}"`));
            await expect(runAstro('build', fixture)).rejects.toThrow('Duplicate or reserved editable page route');
            if (bilingual) {
                await writeFile(invalid, existing.replace('"slug":"contact"', '"slug":"different"'));
                await expect(runAstro('build', fixture)).rejects.toThrow('Duplicate page translationKey');
            }
            await rm(invalid);
            if (cms && !bilingual) {
                const schemaPath = join(fixture, 'src', 'content', 'site.ts');
                const retainedSchema = await readFile(schemaPath, 'utf8');
                await rm(join(fixture, 'src', 'pages', 'admin.astro'));
                await rm(join(fixture, 'src', 'config', 'cms.ts'));
                await rm(join(fixture, 'src', 'config', 'site-editor.ts'));
                await writeFile(configPath, (await readFile(configPath, 'utf8'))
                    .replace(/import \{ easyWebCmsPreviewAssets \} from '@easy-web\/cms-adapters';\r?\n/, '')
                    .replace(/ {4}easyWebCmsPreviewAssets\([^\n]*\),\r?\n/, ''));
                expect(await runAstro('check', fixture)).toContain('0 errors');
                await runAstro('build', fixture);
                expect(await readFile(schemaPath, 'utf8')).toBe(retainedSchema);
                expect(await readFile(join(fixture, 'dist', 'contact', 'index.html'), 'utf8')).toMatch(/data-extension[^>]*>42 Approved 2026-12-06<\/p>/);
            }
            await rm(join(siteFolder, 'settings', 'site.json'));
            await expect(runAstro('build', fixture)).rejects.toThrow('Site and navigation settings are required');
        } finally {
            await rm(fixture, { recursive: true, force: true });
        }
    }, 120_000);
    const realProfiles: readonly { readonly name: string; readonly recipes: Record<string, unknown>; readonly auth: boolean; readonly composition?: unknown; readonly noIndex?: boolean; readonly locale?: string; readonly cms?: boolean; readonly bilingual?: boolean; readonly basePath?: string }[] = [
        { name: 'minimal (shell only)', recipes: { shell: { siteName: 'Matrix Site' } }, auth: false },
        { name: 'shell + auth', recipes: { shell: { siteName: 'Matrix Site' }, auth: {} }, auth: true },
        { name: 'content, public SEO', recipes: { shell: { siteName: 'Content Site', siteUrl: 'https://example.test' } }, composition: contentComposition, auth: false },
        { name: 'content, noIndex SEO', recipes: { shell: { siteName: 'Content Site', noIndex: true } }, composition: contentComposition, noIndex: true, auth: false },
        { name: 'CMS, public SEO', recipes: { cms: editorOptions }, composition: cmsComposition, cms: true, auth: false },
        { name: 'CMS, noIndex SEO', recipes: { shell: { noIndex: true }, cms: editorOptions }, composition: cmsComposition, cms: true, noIndex: true, auth: false },
        { name: 'CMS, de without images or summaries', recipes: { shell: { defaultLocale: 'de', noIndex: true }, cms: { ...editorOptions, uiLocale: 'de' } }, composition: {
            contentLocales: ['de'], contentTypes: [{
                id: 'entries', labels: { de: 'Eintraege' }, routes: { de: '/library/entries/' },
                traits: ['title', 'slug', 'body'], bindings: ['list', 'detail', 'navigation', 'cms-admin'],
            }],
        }, locale: 'de', cms: true, noIndex: true, auth: false },
        { name: 'content, de without images or summaries', recipes: { shell: { siteName: 'Inhalte', defaultLocale: 'de' } }, composition: {
            contentLocales: ['de'], contentTypes: [{
                id: 'entries', labels: { de: 'Eintraege' }, routes: { de: '/library/entries/' },
                traits: ['title', 'slug', 'body'], bindings: ['list', 'detail', 'navigation'],
            }],
        }, locale: 'de', auth: false },
        { name: 'bilingual DE/EN content and localized CMS', recipes: { shell: { siteName: 'Bilingual Content', defaultLocale: 'de' }, cms: { ...editorOptions, uiLocale: 'en' } }, composition: {
            contentLocales: ['de', 'en'], contentTypes: [{
                id: 'entries', primary: true,
                labels: { de: 'Beiträge', en: 'Entries' },
                routes: { de: '/beitraege/', en: '/entries/' },
                traits: ['title', 'slug', 'summary', 'body'],
                bindings: ['list', 'detail', 'navigation', 'cms-admin'],
            }],
        }, locale: 'de', cms: true, bilingual: true, basePath: '/docs', auth: false },
    ];
    for (const profile of realProfiles) {
        it(`${profile.name}: astro check and astro build exit 0 and emit structural pages`, async () => {
            // Given: a real committed createSite target (installer mocked)
            const target = join(root, 'site');
            const runner = vi.fn<InstallRunner>();
            await createSite(parseCreateConfig({ target, recipes: profile.recipes, ...(profile.composition ? { composition: profile.composition } : {}) }), undefined, { install: false, runner });
            const fixture = await mkdtemp(join(profile.composition ? contentPackage : authPackage, '.matrix-fixture-'));
            try {
                for (const entry of await readdir(target)) {
                    if (entry !== '.git') await cp(join(target, entry), join(fixture, entry), { recursive: true });
                }
                if (profile.basePath) {
                    const configPath = join(fixture, 'astro.config.mjs');
                    const config = await readFile(configPath, 'utf8');
                    await writeFile(configPath, config.replace(/(site: "[^"]+",)/, `$1\n  base: '${profile.basePath}',`));
                }
                if (profile.auth) {
                    const config = JSON.parse(await readFile(join(fixture, 'tsconfig.json'), 'utf8'));
                    await writeFile(join(fixture, 'tsconfig.json'), `${JSON.stringify({
                        ...config, compilerOptions: { baseUrl: '.', paths: { '@easy-web/auth': [authSource] } },
                    }, null, 2)}\n`);
                }
                if (profile.cms && !profile.locale) {
                    const entryPath = join(fixture, 'src', 'content', 'entries', 'example.md');
                    const entry = await readFile(entryPath, 'utf8');
                    await writeFile(entryPath, entry.replace('../../assets/images/content-example.svg', '/src/assets/images/content-example.svg')
                        + '\n![CMS body image](/src/assets/images/content-example.svg)\n');
                }
                if (profile.bilingual) {
                    const englishEntry = join(fixture, 'src', 'content', 'entries', 'en', 'example.md');
                    const source = await readFile(englishEntry, 'utf8');
                    await writeFile(englishEntry, source.replace('"slug": "example"', '"slug": "sample-entry"'));
                    const germanEntry = join(fixture, 'src', 'content', 'entries', 'de', 'example.md');
                    const germanSource = await readFile(germanEntry, 'utf8');
                    await writeFile(join(fixture, 'src', 'content', 'entries', 'de', 'untranslated.md'),
                        germanSource.replace('"slug": "example"', '"slug": "only-in-de"')
                            .replace('"translationKey": "example"', '"translationKey": "untranslated-de"'));
                }
                // When
                const check = await runAstro('check', fixture);
                const build = await runAstro('build', fixture);
                // Then
                expect(check).toContain('0 errors');
                expect(build).toContain('Complete!');
                const dist = await walk(join(fixture, 'dist'));
                expect(dist).toContain('index.html');
                expect(dist).toContain('404.html');
                expect(dist.includes('sitemap-index.xml')).toBe(!profile.noIndex);
                const robots = await readFile(join(fixture, 'dist', 'robots.txt'), 'utf8');
                expect(robots).toContain(profile.noIndex ? 'Disallow: /\n' : 'Sitemap:');
                if (profile.noIndex) {
                    expect(dist.filter((path) => /sitemap.*\.xml$/.test(path))).toEqual([]);
                    expect(robots).not.toContain('Sitemap:');
                }
                const html = await readFile(join(fixture, 'dist', 'index.html'), 'utf8');
                const siteUrl = (profile.recipes.shell as { siteUrl?: string } | undefined)?.siteUrl;
                if (siteUrl) {
                    expect(html).toContain(`rel="canonical" href="${siteUrl}/"`);
                    expect(robots).toContain(`Sitemap: ${siteUrl}/sitemap-index.xml`);
                    expect(await readFile(join(fixture, 'dist', 'sitemap-0.xml'), 'utf8')).toContain(`${siteUrl}/library/entries/example/`);
                    expect(html).not.toContain('replace-with-your-domain.example');
                }
                expect(html).toContain(`<html lang="${profile.locale ?? 'en'}"`);
                expect(html).not.toMatch(/\[object Object\]/);
                if (profile.cms) {
                    const admin = await readFile(join(fixture, 'dist', 'admin', 'index.html'), 'utf8');
                    expect(admin).toContain('name="robots" content="noindex"');
                    expect(admin).toContain('decap-cms@3.16.3');
                    expect(admin).toContain('window.CMS_MANUAL_INIT = true');
                    expect(admin).not.toContain('MsalProvider');
                    const match = admin.match(/window\.initCMS\(\{ config: ([\s\S]*?) \}\);/);
                    if (!match) throw new Error('Missing built Decap configuration');
                    const editor = JSON.parse(match[1]);
                    expect(editor.locale).toBe(profile.bilingual ? 'en' : profile.locale ?? 'en');
                    expect(editor.collections).toHaveLength(profile.bilingual ? 2 : 1);
                    if (profile.bilingual) {
                        expect(editor.collections.map(({ name, label, folder }: { name: string; label: string; folder: string }) => [name, label, folder])).toEqual([
                            ['entries_de', 'Beiträge (DE)', 'src/content/entries/de'],
                            ['entries_en', 'Entries (EN)', 'src/content/entries/en'],
                        ]);
                        for (const collection of editor.collections) {
                            expect(collection.fields.map(({ name }: { name: string }) => name)).toEqual([
                                'title', 'slug', 'summary', 'locale', 'translationKey', 'body',
                            ]);
                        }
                    } else {
                        expect(editor.collections[0].folder).toBe('src/content/entries');
                        expect(editor.collections[0].fields.map(({ name }: { name: string }) => name)).toEqual(
                            profile.locale ? ['title', 'slug', 'body'] : ['title', 'slug', 'summary', 'image', 'body']);
                    }
                    if (!profile.locale) {
                        expect(editor.collections[0].fields.find(({ name }: { name: string }) => name === 'image').fields)
                            .toEqual(expect.arrayContaining([expect.objectContaining({ name: 'alt', required: true })]));
                        expect(dist).toContain('src/assets/images/content-example.svg');
                        const detail = await readFile(join(fixture, 'dist', 'library', 'entries', 'example', 'index.html'), 'utf8');
                        expect(detail).toContain('alt="CMS body image"');
                        expect(detail).not.toContain('src="/src/assets');
                    }
                    expect(editor.public_folder).toBe('/src/assets/images');
                    expect(editor.backend.branch).toBe('main');
                    expect(editor.publish_mode).toBeUndefined();
                    expect(dist).not.toContain('admin/config.yml');
                    if (!profile.noIndex) expect(await readFile(join(fixture, 'dist', 'sitemap-0.xml'), 'utf8')).not.toContain('/admin');
                }
                if (profile.composition) {
                    const listRoute = profile.bilingual ? 'beitraege' : 'library/entries';
                    const detail = await readFile(join(fixture, 'dist', listRoute, 'example', 'index.html'), 'utf8');
                    const list = await readFile(join(fixture, 'dist', listRoute, 'index.html'), 'utf8');
                    expect(list).toContain(`href="${profile.basePath ?? ''}/${listRoute}/example/"`);
                    expect(detail).toContain(profile.locale === 'de' ? 'Ersetze diesen Beispielinhalt' : 'Replace this example content');
                    expect(detail).toContain(`${siteUrl ?? 'https://replace-with-your-domain.example'}${profile.basePath ?? ''}/${listRoute}/example/`);
                    for (const page of [html, list, detail]) {
                        expect(page).toContain(`href="${profile.basePath ?? ''}/${listRoute}/"`);
                        expect(/name="robots" content="noindex, nofollow"/.test(page)).toBe(!!profile.noIndex);
                    }
                    if (!profile.locale) {
                        expect(list).toContain('alt="Circle on a dark background"');
                        expect(detail).toContain('alt="Circle on a dark background"');
                        expect(detail).toMatch(/src="\/_astro\/content-example[^"]*\.svg"/);
                        expect(detail).not.toContain('../../assets');
                        expect(dist).toContain('notes/example/index.html');
                        const note = await readFile(join(fixture, 'dist', 'notes', 'example', 'index.html'), 'utf8');
                        expect(note).toContain('Notes - Example');
                        expect(note).not.toContain('href="/notes/"');
                    }
                    if (!profile.noIndex) {
                        const sitemap = await readFile(join(fixture, 'dist', 'sitemap-0.xml'), 'utf8');
                        expect(sitemap).toContain(`/${listRoute}/example/`);
                        if (profile.bilingual) {
                            const englishList = await readFile(join(fixture, 'dist', 'entries', 'index.html'), 'utf8');
                            const englishDetail = await readFile(join(fixture, 'dist', 'entries', 'sample-entry', 'index.html'), 'utf8');
                            expect(englishList).toContain('<html lang="en">');
                            expect(englishList).toContain('hreflang="de"');
                            expect(englishList).toContain('hreflang="en"');
                            expect(englishDetail).toContain('<html lang="en">');
                            expect(englishDetail).toContain(`href="https://replace-with-your-domain.example${profile.basePath ?? ''}/entries/sample-entry/"`);
                            expect(englishDetail).toContain('hreflang="de"');
                            expect(englishDetail).toContain(`https://replace-with-your-domain.example${profile.basePath ?? ''}/beitraege/example/`);
                            expect(sitemap).toContain('hreflang="de"');
                            expect(sitemap).toContain('hreflang="en"');
                            expect(sitemap).toContain(`https://replace-with-your-domain.example${profile.basePath ?? ''}/entries/sample-entry/`);
                            expect(sitemap).toContain(`https://replace-with-your-domain.example${profile.basePath ?? ''}/beitraege/example/`);
                            expect(html).toContain(`https://replace-with-your-domain.example${profile.basePath ?? ''}/en/`);
                            expect(list).toContain(`href="${profile.basePath ?? ''}/entries/"`);
                            const untranslated = await readFile(join(fixture, 'dist', 'beitraege', 'only-in-de', 'index.html'), 'utf8');
                            expect(untranslated).toContain(`href="${profile.basePath ?? ''}/entries/"`);
                            expect(untranslated).not.toMatch(/<link rel="alternate" hreflang=/);
                            const untranslatedSitemapEntry = [...sitemap.matchAll(/<url>[\s\S]*?<\/url>/g)]
                                .map(([block]) => block).find((block) => block.includes('/only-in-de/'));
                            expect(untranslatedSitemapEntry).toBeDefined();
                            expect(untranslatedSitemapEntry).not.toContain('<xhtml:link');
                        }
                    }
                    if (profile.name === 'content, public SEO' || profile.name === 'CMS, public SEO') {
                        const entryPath = join(fixture, 'src', 'content', 'entries', 'example.md');
                        const original = await readFile(entryPath, 'utf8');
                        await writeFile(entryPath, original.replace('"alt": "Circle on a dark background"', '"alt": ""'));
                        await expect(runAstro('build', fixture)).rejects.toThrow(/alt/);
                        await writeFile(entryPath, original);
                        if (profile.cms) {
                            await writeFile(entryPath, original.replace(/ {2}"summary": [^\n]+\n/, ''));
                            await expect(runAstro('build', fixture)).rejects.toThrow(/summary/);
                            await writeFile(entryPath, original.replace('"slug": "example"', '"slug": "Invalid Slug"'));
                            await expect(runAstro('build', fixture)).rejects.toThrow(/slug/);
                            await writeFile(entryPath, original);
                        }
                        await writeFile(join(fixture, 'src', 'content', 'entries', 'duplicate.md'), original);
                        await expect(runAstro('build', fixture)).rejects.toThrow('Duplicate content slug: example');
                        await rm(join(fixture, 'src', 'content', 'entries', 'duplicate.md'));
                        const adapterPath = join(fixture, 'src', 'lib', 'content', 'entries.ts');
                        const adapter = await readFile(adapterPath, 'utf8');
                        await writeFile(adapterPath, adapter.replace('title: data.title', 'title: 123'));
                        await expect(runAstro('check', fixture)).rejects.toThrow(/not assignable/);
                    }
                }
                // Rendered island count. FINDING: the shell+auth recipe output never mounts AuthMount (the Base layout
                // and index page do not reference it), so the built page has 0 islands even with auth selected.
                // Pinned deliberately so that wiring auth into the shell flips this to 1 on purpose.
                expect(html.match(/<astro-island\b/g) ?? []).toHaveLength(0);
                expect(await readFile(join(target, 'src/layouts/Base.astro'), 'utf8')).not.toContain('AuthMount');
            } finally {
                await rm(fixture, { recursive: true, force: true });
            }
        }, 300_000);
    }
});

describe('generated schedules', () => {
    it('builds localized schedule lists with opt-in ordering and unchanged defaults', async () => {
        const composition = {
            contentLocales: ['de', 'en'],
            contentTypes: [{
                id: 'sessions', labels: { de: 'Termine', en: 'Sessions' },
                routes: { de: '/termine/', en: '/sessions/' },
                traits: ['title', 'slug', 'body', 'schedule', 'order'],
                bindings: ['list', 'detail', 'cms-admin'],
            }, {
                id: 'notes', labels: { de: 'Notizen', en: 'Notes' },
                routes: { de: '/notizen/', en: '/notes/' },
                traits: ['title', 'slug', 'body'], bindings: ['list', 'detail'],
            }, {
                id: 'talks', labels: { de: 'Vorträge', en: 'Talks' },
                routes: { de: '/vortraege/', en: '/talks/' },
                traits: ['title', 'slug', 'body', 'schedule', 'order'], bindings: ['list', 'detail'],
                listOrder: 'schedule-start',
                publish: 'missing-date-means-published',
            }],
        };
        const target = join(root, 'site');
        await createSite(parseCreateConfig({
            target, composition, recipes: {
                shell: { defaultLocale: 'de' },
                cms: { backend: cmsOptions.backend, mediaRoots: cmsOptions.mediaRoots, uiLocale: 'en' },
            },
        }));
        const fixture = await mkdtemp(join(contentPackage, '.matrix-fixture-'));
        try {
            for (const entry of await readdir(target)) {
                if (entry !== '.git') await cp(join(target, entry), join(fixture, entry), { recursive: true });
            }
            const dir = join(fixture, 'src', 'content', 'sessions', 'de');
            await writeFile(join(dir, 'first.md'), '---\ntitle: First\nslug: first\nlocale: de\ntranslationKey: first\nstartDate: 2031-02-03\nendDate: null\norder: -1\n---\n\nBody.\n');
            await writeFile(join(dir, 'last.md'), '---\ntitle: Last\nslug: last\nlocale: de\ntranslationKey: last\nstartDate: "2020-01-02"\nendDate: ""\norder: 1\n---\n\nBody.\n');
            const talksDir = join(fixture, 'src', 'content', 'talks', 'en');
            await writeFile(join(talksDir, 'alpha.md'), '---\ntitle: Alpha\nslug: alpha\nlocale: en\ntranslationKey: alpha\nstartDate: "2099-01-01"\n---\n\nBody.\n');
            await writeFile(join(talksDir, 'hidden.md'), '---\ntitle: Hidden\nslug: hidden\nlocale: en\ntranslationKey: hidden\nstartDate: "2001-01-01"\npublishDate: "2999-01-01"\n---\n\nBody.\n');
            await writeFile(join(talksDir, 'early.md'), '---\ntitle: Early\nslug: early\nlocale: en\ntranslationKey: early\nstartDate: "2020-01-01"\n---\n\nBody.\n');
            await writeFile(join(talksDir, 'later.md'), '---\ntitle: Later\nslug: later\nlocale: en\ntranslationKey: later\nstartDate: "2020-01-01"\n---\n\nBody.\n');
            await writeFile(join(talksDir, 'manual.md'), '---\ntitle: Manual\nslug: manual\nlocale: en\ntranslationKey: manual\nstartDate: "2098-01-01"\norder: 0\n---\n\nBody.\n');
            await writeFile(join(talksDir, 'manual-earlier.md'), '---\ntitle: Manual earlier\nslug: manual-earlier\nlocale: en\ntranslationKey: manual-earlier\nstartDate: "2025-01-01"\norder: 0\n---\n\nBody.\n');
            const germanTalks = join(fixture, 'src', 'content', 'talks', 'de');
            await writeFile(join(germanTalks, 'frueh.md'), '---\ntitle: Früh\nslug: frueh\nlocale: de\ntranslationKey: frueh\nstartDate: "2020-01-01"\n---\n\nBody.\n');
            vi.stubEnv('TZ', 'America/Los_Angeles');
            expect(await runAstro('check', fixture)).toContain('0 errors');
            await runAstro('build', fixture);
            const list = await readFile(join(fixture, 'dist', 'termine', 'index.html'), 'utf8');
            expect(list.indexOf('/termine/first/')).toBeLessThan(list.indexOf('/termine/example/'));
            expect(list.indexOf('/termine/last/')).toBeLessThan(list.indexOf('/termine/example/'));
            expect(list).toContain('<time datetime="2031-02-03">');
            expect(list).toContain(new Intl.DateTimeFormat('de', { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date('2031-02-03')));
            expect(list).toContain('Beginn');
            const detail = await readFile(join(fixture, 'dist', 'sessions', 'example', 'index.html'), 'utf8');
            expect(detail).toContain('<time datetime="2030-06-15">');
            expect(detail).toContain('<time datetime="2030-06-16">');
            expect(detail).toContain('Start:');
            expect(detail).toContain(new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date('2030-06-15')));
            const talks = await readFile(join(fixture, 'dist', 'talks', 'index.html'), 'utf8');
            const orderedTalks = ['manual-earlier', 'manual', 'early', 'later', 'example', 'alpha'];
            const positions = orderedTalks.map((slug) => talks.indexOf(`/talks/${slug}/`));
            expect(positions.every((position) => position >= 0)).toBe(true);
            expect(positions).toEqual([...positions].sort((a, b) => a - b));
            expect(talks).not.toContain('/talks/hidden/');
            expect(talks).not.toContain('/talks/frueh/');
            expect(talks).toContain('<time datetime="2099-01-01">');
            const germanList = await readFile(join(fixture, 'dist', 'vortraege', 'index.html'), 'utf8');
            expect(germanList.indexOf('/vortraege/frueh/')).toBeGreaterThan(-1);
            expect(germanList.indexOf('/vortraege/frueh/')).toBeLessThan(germanList.indexOf('/vortraege/example/'));
            expect(germanList).not.toContain('/vortraege/manual/');
            const optionalEnd = await readFile(join(fixture, 'dist', 'termine', 'first', 'index.html'), 'utf8');
            expect(optionalEnd).not.toContain('Ende:');
            const notes = await readFile(join(fixture, 'dist', 'notizen', 'example', 'index.html'), 'utf8');
            expect(notes).not.toContain('<time ');
            const admin = await readFile(join(fixture, 'dist', 'admin', 'index.html'), 'utf8');
            const match = admin.match(/window\.initCMS\(\{ config: ([\s\S]*?) \}\);/);
            if (!match) throw new Error('Missing built Decap configuration');
            const editor = JSON.parse(match[1]);
            for (const collection of editor.collections) {
                expect(collection.fields).toEqual(expect.arrayContaining([
                    expect.objectContaining({ name: 'startDate', required: true, format: 'YYYY-MM-DD', time_format: false, picker_utc: true }),
                    expect.objectContaining({ name: 'endDate', required: false, format: 'YYYY-MM-DD', time_format: false, picker_utc: true }),
                ]));
            }
            const invalid = join(dir, 'invalid.md');
            for (const [frontmatter, error] of [
                ['', /startDate/],
                ['startDate: "2030-02-30"\n', /startDate/],
                ['startDate: "2030-01-01"\nendDate: "2029-12-31"\n', /End date must not precede start date/],
                ['startDate: "2030-01-01T10:00:00Z"\n', /startDate/],
            ] as const) {
                await writeFile(invalid, `---\ntitle: Invalid\nslug: invalid\nlocale: de\ntranslationKey: invalid\n${frontmatter}---\n\nBody.\n`);
                await expect(runAstro('build', fixture)).rejects.toThrow(error);
            }
        } finally {
            await rm(fixture, { recursive: true, force: true });
        }
    }, 300_000);
});

describe('generated publication gating', () => {
    it('filters lists, routes, translations and sitemap independently per type', async () => {
        const composition = {
            contentLocales: ['de', 'en'],
            contentTypes: [{
                id: 'entries', labels: { de: 'Beiträge', en: 'Entries' },
                routes: { de: '/beitraege/', en: '/entries/' },
                traits: ['title', 'slug', 'body'], bindings: ['list', 'detail', 'cms-admin'],
                publish: 'missing-date-means-draft',
            }, {
                id: 'notes', labels: { de: 'Notizen', en: 'Notes' },
                routes: { de: '/notizen/', en: '/notes/' },
                traits: ['title', 'slug', 'body'], bindings: ['list', 'detail'],
                publish: 'missing-date-means-published',
            }, {
                id: 'other', labels: { de: 'Andere', en: 'Other' },
                routes: { de: '/andere/', en: '/other/' },
                traits: ['title', 'slug', 'body'], bindings: ['list', 'detail'],
            }],
        };
        const target = join(root, 'site');
        await createSite(parseCreateConfig({
            target, composition, recipes: {
                shell: { defaultLocale: 'de' },
                cms: { backend: cmsOptions.backend, mediaRoots: cmsOptions.mediaRoots, uiLocale: 'en' },
            },
        }));
        const fixture = await mkdtemp(join(contentPackage, '.matrix-fixture-'));
        try {
            for (const entry of await readdir(target)) {
                if (entry !== '.git') await cp(join(target, entry), join(fixture, entry), { recursive: true });
            }
            const writeEntry = async (type: string, locale: string, slug: string, key: string, date?: string | null) => {
                const data = { title: `Synthetic ${slug}`, slug, locale, translationKey: key,
                    ...(date !== undefined ? { publishDate: date } : {}) };
                await writeFile(join(fixture, 'src', 'content', type, locale, `${slug}.md`),
                    `---\n${JSON.stringify(data, null, 2)}\n---\n\nSynthetic body.\n`);
            };
            await writeEntry('entries', 'de', 'published', 'published-pair', '2001-01-01');
            await writeEntry('entries', 'en', 'published-en', 'published-pair', '2001-01-01');
            await writeEntry('entries', 'de', 'partial', 'partial-pair', '2001-01-01');
            await writeEntry('entries', 'en', 'future-translation', 'partial-pair', '2999-01-01');
            await writeEntry('entries', 'de', 'future', 'future', '2999-01-01');
            await writeEntry('entries', 'de', 'empty', 'empty', '');
            await writeEntry('entries', 'de', 'null-date', 'null-date', null);
            await writeEntry('notes', 'de', 'future-note', 'future-note', '2999-01-01');
            const yamlDatePath = join(fixture, 'src', 'content', 'entries', 'de', 'yaml-date.md');
            await writeFile(yamlDatePath, '---\ntitle: YAML date\nslug: yaml-date\nlocale: de\ntranslationKey: yaml-date\npublishDate: 2001-01-01\n---\n\nSynthetic body.\n');
            expect(await runAstro('check', fixture)).toContain('0 errors');
            expect(await runAstro('build', fixture)).toContain('Complete!');
            const dist = await walk(join(fixture, 'dist'));
            expect(dist).toEqual(expect.arrayContaining([
                'beitraege/published/index.html', 'entries/published-en/index.html',
                'beitraege/yaml-date/index.html', 'notizen/example/index.html', 'andere/example/index.html',
            ]));
            for (const route of ['beitraege/example/', 'beitraege/future/', 'beitraege/empty/', 'beitraege/null-date/',
                'entries/future-translation/', 'notizen/future-note/']) {
                expect(dist).not.toContain(`${route}index.html`);
            }
            const list = await readFile(join(fixture, 'dist', 'beitraege', 'index.html'), 'utf8');
            expect(list).toContain('/beitraege/published/');
            for (const slug of ['future', 'empty', 'null-date', 'example']) expect(list).not.toContain(`/beitraege/${slug}/`);
            const paired = await readFile(join(fixture, 'dist', 'beitraege', 'published', 'index.html'), 'utf8');
            expect(paired).toContain('/entries/published-en/');
            expect(paired).toContain('hreflang="en"');
            const detail = await readFile(join(fixture, 'dist', 'beitraege', 'partial', 'index.html'), 'utf8');
            expect(detail).not.toContain('/entries/future-translation/');
            expect(detail).not.toMatch(/<link rel="alternate" hreflang=/);
            expect(detail).toContain('href="/entries/"');
            const sitemap = await readFile(join(fixture, 'dist', 'sitemap-0.xml'), 'utf8');
            expect(sitemap).toContain('/beitraege/published/');
            expect(sitemap).not.toContain('/entries/future-translation/');
            expect(sitemap).not.toContain('/beitraege/future/');
            const admin = await readFile(join(fixture, 'dist', 'admin', 'index.html'), 'utf8');
            expect(admin).toContain('"name":"publishDate"');

            const configPath = join(fixture, 'astro.config.mjs');
            const config = await readFile(configPath, 'utf8');
            expect(config).toContain("command === 'build' ? Date.now() : null");
            // Both snapshots predate the real clock, so per-read Date.now() cannot pass this boundary test.
            const setBuildInstant = (instant: string) => writeFile(configPath, config.replace(
                "command === 'build' ? Date.now() : null",
                `command === 'build' ? Date.parse(${JSON.stringify(instant)}) : null`,
            ));
            await setBuildInstant('2000-12-31T23:59:59.999Z');
            await runAstro('build', fixture);
            let boundaryDist = await walk(join(fixture, 'dist'));
            expect(boundaryDist).not.toContain('beitraege/published/index.html');
            expect(boundaryDist).not.toContain('entries/published-en/index.html');
            expect(await readFile(join(fixture, 'dist', 'beitraege', 'index.html'), 'utf8')).not.toContain('/beitraege/published/');
            await setBuildInstant('2001-01-01T00:00:00.000Z');
            await runAstro('build', fixture);
            boundaryDist = await walk(join(fixture, 'dist'));
            expect(boundaryDist).toEqual(expect.arrayContaining(['beitraege/published/index.html', 'entries/published-en/index.html']));
            expect(await readFile(join(fixture, 'dist', 'beitraege', 'index.html'), 'utf8')).toContain('/beitraege/published/');
            expect(await readFile(join(fixture, 'dist', 'beitraege', 'published', 'index.html'), 'utf8')).toContain('/entries/published-en/');
            await writeFile(configPath, config);
            const devList = await readDevPage(fixture, '/beitraege/');
            expect(devList).toContain('/beitraege/published/');
            expect(devList).not.toContain('/beitraege/future/');
            await writeEntry('entries', 'de', 'invalid', 'invalid', 'not-a-date');
            await expect(runAstro('build', fixture)).rejects.toThrow(/publishDate/);
            const invalidPath = join(fixture, 'src', 'content', 'entries', 'de', 'invalid.md');
            for (const value of ['false', '0']) {
                await writeFile(invalidPath, `---\ntitle: Invalid\nslug: invalid\nlocale: de\ntranslationKey: invalid\npublishDate: ${value}\n---\n\nSynthetic body.\n`);
                await expect(runAstro('build', fixture), `publishDate: ${value}`).rejects.toThrow(/publishDate/);
            }
        } finally {
            await rm(fixture, { recursive: true, force: true });
        }
    }, 300_000);
});

const binPath = join(here, '..', '..', 'dist', 'bin.js');

describe('generated-project matrix: invalid / conflict profiles', () => {
    const conflicting = (recipeId: string, claim: string): RecipeSelection => ({
        options: {},
        recipe: { ...authRecipe, id: recipeId, provides: [recipeId], conflicts: [claim], outputContributions: [], validators: [], generate: async () => ({ files: [] }), order: { priority: 77, key: recipeId } },
    });

    it.each([
        ['shell + cms', { cms: cmsOptions }],
        ['shell + cms + auth', { cms: cmsOptions, auth: {} }],
    ])('%s: astro.config.mjs collision rejects with INVALID_INPUT and leaves no commit (fresh target)', async (_name, recipes) => {
        // Given
        const target = join(root, 'site');
        // When
        await expect(createSite(parseCreateConfig({ target, recipes }))).rejects.toMatchObject({
            code: 'INVALID_INPUT',
            message: expect.stringContaining('multi-recipe astro.config.mjs merge not yet supported in Phase 1'),
        });
        // Then
        expect(existsSync(target)).toBe(false);
        expect(await readdir(root)).toEqual([]);
    });

    it('shell + cms in a Git-backed target: HEAD unchanged, no extra branch, no worktree files', async () => {
        // Given
        const target = join(root, 'caller');
        await mkdir(target);
        await git(target, ['init', '--initial-branch=main', '--template=']);
        await git(target, ['commit', '--allow-empty', '-m', 'Empty base']);
        const head = await git(target, ['rev-parse', 'HEAD']);
        // When
        await expect(createSite(parseCreateConfig({ target, recipes: { cms: cmsOptions } }))).rejects.toMatchObject({ code: 'INVALID_INPUT' });
        // Then
        expect(await git(target, ['rev-parse', 'HEAD'])).toBe(head);
        expect(await git(target, ['rev-list', '--count', 'HEAD'])).toBe('1');
        expect(await git(target, ['branch', '--format=%(refname:short)'])).toBe('main');
        expect(await readdir(target)).toEqual(['.git']);
        expect(await readdir(root)).toEqual(['caller']);
    });

    it('hand-built conflicting recipe against auth is rejected as conflicting-capability with no commit', async () => {
        // Given
        const target = join(root, 'site');
        const config = parseCreateConfig({ target, recipes: { auth: {} } });
        const selections = [...selectionsFor(config), conflicting('test.no-auth', 'auth.single-island')];
        // When
        await expect(createSite(config, selections)).rejects.toMatchObject({
            code: 'INVALID_INPUT',
            message: expect.stringContaining('conflicting-capability'),
        });
        // Then
        expect(existsSync(target)).toBe(false);
        expect(await readdir(root)).toEqual([]);
    });

    it('hand-built conflicting recipe against the shell is rejected and composeRecipes alone also rejects', async () => {
        // Given
        const config = parseCreateConfig({ target: join(root, 'site') });
        const selections = [...selectionsFor(config), conflicting('test.no-shell', 'site.shell')];
        // When / Then
        await expect(composeRecipes(selections)).rejects.toMatchObject({ code: 'INVALID_INPUT', message: expect.stringContaining('conflicting-capability') });
        await expect(createSite(config, selections)).rejects.toMatchObject({ code: 'INVALID_INPUT' });
        expect(await readdir(root)).toEqual([]);
    });

    it('CLI bin maps the shell + cms conflict to exit code 3 with no target created', async () => {
        // Given
        if (!existsSync(binPath)) throw new Error(`dist/bin.js missing; run pnpm --filter @easy-web/cli build first: ${binPath}`);
        const target = join(root, 'site');
        const configPath = join(root, 'config.json');
        const { writeFile } = await import('node:fs/promises');
        await writeFile(configPath, JSON.stringify({ target, recipes: { cms: cmsOptions } }));
        // When
        const run = spawnSync(process.execPath, [binPath, 'create', '--config', configPath, '--json'], { encoding: 'utf8', timeout: 30_000, env: process.env });
        // Then
        expect(run.status).toBe(3);
        expect(JSON.parse(run.stderr.trim())).toMatchObject({ code: 'INVALID_INPUT', level: 'error', command: 'create' });
        expect(existsSync(target)).toBe(false);
    });
});

describe('generated-project matrix: documented gaps (skipped, not faked)', () => {
    it.skip('money profile - no recipe consumes the money trait', () => undefined);
    it.skip('legal enabled/disabled - shell has no legal toggle; legal links are unconditional', () => undefined);
    it.skip('legacy nested-composition CMS and application-auth composition - no single configuration owner', () => undefined);
    it.skip('axe accessibility scan - no axe package exists in the monorepo and none was added', () => undefined);
    it.skip('rendered auth island in shell+auth output - AuthMount is never mounted by the generated layout/page (pinned above as 0)', () => undefined);
});
