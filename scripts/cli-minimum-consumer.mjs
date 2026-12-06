import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, mkdir, readFile, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { delimiter, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const repository = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const pnpm = process.env.npm_execpath;
assert(pnpm?.includes('pnpm'), 'Run with pnpm compat:cli-minimum');
assert(Number(process.versions.node.split('.')[0]) >= 24, 'CLI consumers require Node >=24');
const environment = {
  ...process.env,
  PATH: `${dirname(process.execPath)}${delimiter}${process.env.PATH}`,
  CI: 'true',
  ASTRO_TELEMETRY_DISABLED: '1',
  GIT_AUTHOR_NAME: 'CLI Minimum Consumer',
  GIT_AUTHOR_EMAIL: 'cli-minimum@example.invalid',
  GIT_COMMITTER_NAME: 'CLI Minimum Consumer',
  GIT_COMMITTER_EMAIL: 'cli-minimum@example.invalid',
};

function run(cwd, executable, args) {
  return new Promise((done, fail) => {
    const child = spawn(executable, args, { cwd, env: environment, stdio: ['ignore', 'pipe', 'pipe'] });
    let output = '';
    child.stdout.on('data', (chunk) => { output += chunk; });
    child.stderr.on('data', (chunk) => { output += chunk; });
    const timer = setTimeout(() => {
      child.kill();
      fail(new Error(`${executable} ${args.join(' ')} timed out\n${output}`));
    }, 180_000);
    child.once('error', (error) => { clearTimeout(timer); fail(error); });
    child.once('close', (code) => {
      clearTimeout(timer);
      if (code === 0) done(output);
      else fail(new Error(`${executable} ${args.join(' ')} exited ${code}\n${output}`));
    });
  });
}

const readJson = async (path) => JSON.parse(await readFile(path, 'utf8'));
const writeJson = (path, value) => writeFile(path, `${JSON.stringify(value, null, 2)}\n`);
const install = (cwd) => run(cwd, process.execPath, [pnpm, 'install', '--ignore-workspace', '--no-frozen-lockfile']);

async function installedPackage(consumer, name, version) {
  const root = join(consumer, 'node_modules', ...name.split('/'));
  assert.equal((await readJson(join(root, 'package.json'))).version, version, `${name} minimum runtime`);
  const location = relative(repository, await realpath(root));
  assert(isAbsolute(location) || location.startsWith(`..${sep}`), `${name} must not resolve into the repository`);
  return root;
}

async function generator(root) {
  const archives = join(root, 'archives');
  await mkdir(archives);
  const dependencies = {};
  const versions = {};
  for (const directory of ['core', 'easy-web-cms-adapters', 'auth', 'easy-web-cli']) {
    const packageRoot = join(repository, 'packages', directory);
    const manifest = await readJson(join(packageRoot, 'package.json'));
    await run(packageRoot, process.execPath, [pnpm, 'pack', '--pack-destination', archives]);
    dependencies[manifest.name] = `file:${join(archives, `${manifest.name.replace('@', '').replace('/', '-')}-${manifest.version}.tgz`).replaceAll('\\', '/')}`;
    versions[manifest.name] = manifest.version;
  }
  const tool = join(root, 'generator');
  await mkdir(tool);
  // Packed workspace packages must resolve their first-party dependencies to these same archives.
  await writeJson(join(tool, 'package.json'), {
    private: true, type: 'module', dependencies, pnpm: { overrides: dependencies },
  });
  await install(tool);
  for (const [name, version] of Object.entries(versions)) await installedPackage(tool, name, version);
  const cli = join(tool, 'node_modules', '@easy-web', 'cli', 'dist', 'bin.js');
  return { cli, tool, archives, versions };
}

const backend = {
  repo: 'EXAMPLE/LOCAL-TRIAL/NOT-A-LIVE-REPOSITORY',
  tenantId: 'PLACEHOLDER_TENANT', appId: 'PLACEHOLDER_APP', branch: 'main',
};
const profiles = [
  { name: 'content-photos', core: '1.6.0', content: true, photos: true, noIndex: false },
  { name: 'cms-photos', core: '1.9.0', content: true, cms: true, photos: true, noIndex: false },
  { name: 'shell', core: '1.5.0', noIndex: false },
  { name: 'content-basic', core: '1.6.0', content: true, noIndex: false },
  { name: 'content-images', core: '1.6.0', content: true, images: true, noIndex: true },
  { name: 'content-optional-images', core: '1.6.0', content: true, images: true, optionalImages: true, noIndex: false },
  { name: 'content-schedule', core: '1.6.0', content: true, schedule: true, noIndex: false },
  { name: 'content-schedule-order', core: '1.6.0', content: true, schedule: true, scheduleOrder: true, noIndex: false },
  { name: 'cms-basic', core: '1.9.0', content: true, cms: true, noIndex: false },
  { name: 'cms-images', core: '1.9.0', content: true, cms: true, images: true, noIndex: true },
  { name: 'cms-schedule', core: '1.9.0', content: true, cms: true, schedule: true, noIndex: false },
  { name: 'cms-schedule-order', core: '1.9.0', content: true, cms: true, schedule: true, scheduleOrder: true, noIndex: false },
  { name: 'cms-schedule-numeric-order', core: '1.10.0', cmsVersion: '1.10.0', content: true, cms: true, schedule: true, scheduleOrder: true, numericOrder: true, noIndex: false },
];

async function consume(root, cli, profile) {
  const config = {
    target: join(root, profile.name),
    recipes: {
      shell: { siteName: 'Synthetic motorcycle catalogue', defaultLocale: 'de', noIndex: profile.noIndex },
      ...(profile.cms ? { cms: { backend, mediaRoots: ['src/assets/images'], uiLocale: 'de' } } : {}),
    },
    ...(profile.content ? { composition: {
      contentLocales: ['de'],
      contentTypes: [{
        id: 'bikes', primary: true, labels: { de: 'Motorcycles' }, routes: { de: '/bikes/' },
        traits: ['title', 'slug', 'body', ...(profile.images ? ['summary', 'image'] : []), ...(profile.schedule ? ['schedule'] : []), ...(profile.photos ? ['photos'] : []), ...(profile.numericOrder ? ['order'] : [])],
        ...(profile.optionalImages ? { imageOptional: true } : {}),
        ...(profile.scheduleOrder ? { listOrder: 'schedule-start' } : {}),
        bindings: ['list', 'detail', 'navigation', ...(profile.cms ? ['cms-admin'] : [])],
      }],
    } } : {}),
  };
  const configPath = join(root, `${profile.name}.json`);
  await writeJson(configPath, config);
  const result = JSON.parse(await run(root, process.execPath, [cli, 'create', '--config', configPath, '--no-install', '--json']));
  assert.equal(result.schemaVersion, 1);
  const target = result.target;
  const manifestPath = join(target, 'package.json');
  const manifest = await readJson(manifestPath);
  assert.equal(manifest.dependencies['@easy-web/core'], `^${profile.core}`);
  assert.equal(manifest.dependencies['@easy-web/cms-adapters'], profile.cms ? `^${profile.cmsVersion ?? '1.9.0'}` : undefined);
  assert.equal(manifest.dependencies.sharp, profile.images || profile.photos || profile.cms ? '^0.35.0' : undefined);
  assert.equal(manifest.pnpm, undefined, 'Generated sites must not bypass dependency policies');
  const workspace = await readFile(join(target, 'pnpm-workspace.yaml'), 'utf8');
  assert.equal(workspace, 'allowBuilds:\n  esbuild: true\n  sharp: true\n');
  // Pin only first-party runtime floors for this test; normal generation retains caret ranges.
  manifest.dependencies['@easy-web/core'] = profile.core;
  if (profile.cms) manifest.dependencies['@easy-web/cms-adapters'] = profile.cmsVersion ?? '1.9.0';
  await writeJson(manifestPath, manifest);
  if (profile.cms && profile.images) {
    const entryPath = join(target, 'src', 'content', 'bikes', 'example.md');
    await writeFile(entryPath, (await readFile(entryPath, 'utf8'))
      .replace('../../assets/images/content-example.svg', '/src/assets/images/content-example.svg')
      + '\n![CMS body image](/src/assets/images/content-example.svg)\n');
  }
  if (profile.photos) {
    const folder = join(target, 'src', 'content', 'bikes');
    await writeFile(join(folder, 'empty.md'), '---\ntitle: Empty\nslug: empty\nphotos: []\n---\n\nEmpty gallery.\n');
    await writeFile(join(folder, 'missing.md'), '---\ntitle: Missing\nslug: missing\n---\n\nMissing gallery.\n');
    await writeFile(join(folder, 'cleared.md'), '---\ntitle: Cleared\nslug: cleared\nphotos: null\n---\n\nCleared gallery.\n');
    const entry = join(folder, 'example.md');
    const markdown = await readFile(entry, 'utf8');
    const end = markdown.indexOf('\n---\n', 4);
    const data = JSON.parse(markdown.slice(4, end));
    if (profile.cms) data.photos[0].src = '/src/assets/images/content-example.svg';
    data.photos.push({ src: data.photos[0].src, alt: 'Second synthetic photo' });
    await writeFile(entry, `---\n${JSON.stringify(data, null, 2)}${markdown.slice(end)}`);
  }
  if (profile.optionalImages) {
    const folder = join(target, 'src', 'content', 'bikes');
    await writeFile(join(folder, 'missing.md'), '---\ntitle: Missing\nslug: missing\nsummary: No cover\n---\n\nNo image.\n');
    await writeFile(join(folder, 'editor.md'), '---\ntitle: Editor\nslug: editor\nsummary: Editor cover\nimage:\n  - src: ../../assets/content-example.svg\n    alt: Editor cover\n---\n\nEditor image.\n');
  }
  if (profile.scheduleOrder) {
    const folder = join(target, 'src', 'content', 'bikes');
    await writeFile(join(folder, 'z-early.md'), '---\ntitle: Early\nslug: z-early\nstartDate: "2020-01-01"\n---\n\nEarly.\n');
    await writeFile(join(folder, 'a-late.md'), `---\ntitle: Late\nslug: a-late\nstartDate: "2040-01-01"\n${profile.numericOrder ? 'order: 0\n' : ''}---\n\nLate.\n`);
  }
  await install(target);
  const core = await installedPackage(target, '@easy-web/core', profile.core);
  if (profile.content) {
    const traits = await readFile(join(core, 'dist', 'contracts', 'traits.js'), 'utf8');
    assert(traits.includes('titleTraitSchema') && traits.includes('slugTraitSchema'));
    if (profile.schedule) assert(traits.includes('scheduleTraitSchema'));
    if (profile.photos) assert(traits.includes('photosTraitSchema'));
  }
  if (profile.cms) {
    const cms = await installedPackage(target, '@easy-web/cms-adapters', profile.cmsVersion ?? '1.9.0');
    assert((await readFile(join(cms, 'dist', 'index.js'), 'utf8')).includes('buildContentCompositionDecapConfig'));
  }
  const check = await run(target, process.execPath, [pnpm, 'typecheck']);
  assert(check.includes('0 errors'), check);
  await run(target, process.execPath, [pnpm, 'build']);
  const output = (...parts) => readFile(join(target, 'dist', ...parts), 'utf8');
  const home = await output('index.html');
  assert(home.includes('<html lang="de"'));
  const robots = await output('robots.txt');
  assert.equal(robots.includes('Disallow: /\n'), profile.noIndex);
  assert.equal(robots.includes('Sitemap:'), !profile.noIndex);
  if (profile.content) {
    const list = await output('bikes', 'index.html');
    const detail = await output('bikes', 'example', 'index.html');
    assert(list.includes('href="/bikes/example/"'));
    if (profile.scheduleOrder) {
      const positions = (profile.numericOrder ? ['a-late', 'z-early', 'example'] : ['z-early', 'example', 'a-late'])
        .map((slug) => list.indexOf(`href="/bikes/${slug}/"`));
      assert(positions.every((position) => position >= 0));
      assert.deepEqual(positions, [...positions].sort((a, b) => a - b));
    }
    assert(detail.includes('Ersetze diesen Beispielinhalt'));
    assert(detail.includes('https://replace-with-your-domain.example/bikes/example/'));
    if (profile.schedule) {
      for (const page of [list, detail]) {
        assert(page.includes('<time datetime="2030-06-15">'), 'Start date is rendered');
        assert(page.includes('<time datetime="2030-06-16">'), 'End date is rendered');
      }
    }
    for (const page of [home, list, detail]) {
      assert(page.includes('href="/bikes/"'));
      assert.equal(/name="robots" content="noindex, nofollow"/.test(page), profile.noIndex);
    }
    if (profile.images) assert.match(detail, /src="\/_astro\/content-example[^"]*\.svg"/);
    if (profile.optionalImages) {
      const missing = await output('bikes', 'missing', 'index.html');
      assert(!missing.includes('<img') && !missing.includes('og:image'));
      assert((await output('bikes', 'editor', 'index.html')).includes('alt="Editor cover"'));
      assert(list.includes('href="/bikes/missing/"'));
    }
    if (profile.photos) {
      assert.match(detail, /src="\/_astro\/content-example[^"]*\.svg"/);
      assert(detail.includes('alt="Kreis auf dunklem Hintergrund"'));
      assert(detail.indexOf('alt="Kreis auf dunklem Hintergrund"') < detail.indexOf('alt="Second synthetic photo"'));
      assert(detail.includes('ew-gallery-grid'));
      assert(!list.includes('content-example'), 'Photos do not become card covers');
      for (const slug of ['empty', 'missing', 'cleared']) {
        assert(!(await output('bikes', slug, 'index.html')).includes('ew-gallery-grid'));
      }
    }
    if (profile.cms) {
      const admin = await output('admin', 'index.html');
      assert(admin.includes('name="robots" content="noindex"'));
      assert(admin.includes('window.CMS_MANUAL_INIT = true'));
      assert(!admin.includes('MsalProvider'));
      const match = admin.match(/window\.initCMS\(\{ config: ([\s\S]*?) \}\);/);
      assert(match, 'Built CMS configuration is required');
      const editor = JSON.parse(match[1]);
      assert.equal(editor.locale, 'de');
      assert.equal(editor.collections[0].folder, 'src/content/bikes');
      assert.deepEqual(editor.collections[0].fields.map(({ name }) => name),
        ['title', 'slug', ...(profile.images ? ['summary', 'image'] : []), ...(profile.schedule ? ['startDate', 'endDate'] : []), ...(profile.photos ? ['photos'] : []), ...(profile.numericOrder ? ['order'] : []), 'body']);
      if (profile.photos) {
        const photos = editor.collections[0].fields.find(({ name }) => name === 'photos');
        assert.equal(photos.widget, 'list');
        assert.equal(photos.required, false);
        assert.deepEqual(photos.fields.map(({ name }) => name), ['src', 'alt']);
        assert(photos.fields.every(({ required }) => required));
        assert.equal(photos.fields[0].public_folder ?? editor.public_folder, '/src/assets/images');
      }
      if (profile.schedule) {
        const fields = editor.collections[0].fields;
        for (const [name, required] of [['startDate', true], ['endDate', false]]) {
          const field = fields.find((entry) => entry.name === name);
          assert.equal(field.widget, 'datetime');
          assert.equal(field.required, required);
          assert.equal(field.format, 'YYYY-MM-DD');
          assert.equal(field.time_format, false);
          assert.equal(field.picker_utc, true);
        }
      }
      assert.equal(editor.public_folder, '/src/assets/images');
      if (profile.images) {
        assert((await output('src', 'assets', 'images', 'content-example.svg')).includes('<svg'));
        assert(detail.includes('alt="CMS body image"'));
        assert(!detail.includes('src="/src/assets'));
      }
      if (!profile.noIndex) assert(!(await output('sitemap-0.xml')).includes('/admin'));
    }
  }
  if (profile.photos) {
    await writeFile(join(target, 'src', 'content', 'bikes', 'invalid.md'),
      '---\ntitle: Invalid\nslug: invalid\nphotos:\n  - src: ../../assets/images/content-example.svg\n    alt: "   "\n---\n\nInvalid photo.\n');
    await assert.rejects(run(target, process.execPath, [pnpm, 'build']), /alt|photos/i);
  }
  process.stdout.write(`${profile.name}: packed CLI -> registry core ${profile.core}${profile.cms ? ` / CMS ${profile.cmsVersion ?? '1.9.0'}` : ''}; typecheck/build and output assertions passed\n`);
}

async function consumeMediaRecipe(root, tool) {
  const target = join(root, 'standalone-media');
  await mkdir(target);
  const generated = JSON.parse(await run(tool, process.execPath, ['--input-type=module', '-e', `
    import { cmsMediaRecipe } from '@easy-web/cms-adapters';
    const options = cmsMediaRecipe.optionsSchema.parse({
      composition: { contentLocales: ['en'], contentTypes: [{
        id: 'bikes', labels: { en: 'Motorcycles' }, routes: { en: '/bikes/' },
        traits: ['title', 'slug', 'body', 'image'], bindings: ['list', 'detail', 'cms-admin'],
      }] },
      backend: ${JSON.stringify(backend)}, mediaRoots: ['src/assets/images'], uiLocale: 'en',
    });
    console.log(JSON.stringify(await cmsMediaRecipe.generate({ options, capabilities: [], contributions: [] })));
  `]));
  for (const file of generated.files) {
    const path = join(target, file.path);
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, file.content);
  }
  const manifestPath = join(target, 'package.json');
  const manifest = await readJson(manifestPath);
  assert.equal(manifest.dependencies['@easy-web/core'], '^1.6.0');
  assert.equal(manifest.dependencies['@easy-web/cms-adapters'], '^1.6.0');
  assert.equal(manifest.dependencies['@astrojs/markdown-remark'], '^7.3.1');
  manifest.dependencies['@easy-web/core'] = '1.6.0';
  manifest.dependencies['@easy-web/cms-adapters'] = '1.6.0';
  await writeJson(manifestPath, {
    ...manifest, private: true, type: 'module',
    devDependencies: { '@astrojs/check': '^0.9.4', typescript: '^5.5.0' },
    scripts: { typecheck: 'astro check', build: 'astro build' },
  });
  await writeJson(join(target, 'tsconfig.json'), { extends: 'astro/tsconfigs/strict' });
  await mkdir(join(target, 'src', 'pages'), { recursive: true });
  await mkdir(join(target, 'src', 'content', 'bikes'), { recursive: true });
  await mkdir(join(target, 'src', 'assets', 'images'), { recursive: true });
  await writeFile(join(target, 'src', 'assets', 'images', 'example.svg'),
    '<svg xmlns="http://www.w3.org/2000/svg" width="2" height="2"/>');
  await writeFile(join(target, 'src', 'content', 'bikes', 'example.md'),
    '---\ntitle: Example\nslug: example\nimage:\n  src: /src/assets/images/example.svg\n  alt: Example\n---\n\n![Body image](/src/assets/images/example.svg)\n');
  await writeFile(join(target, 'src', 'pages', 'index.astro'),
    '---\nimport { getCollection, render } from "astro:content";\nconst [entry] = await getCollection("bikes");\nconst { Content } = await render(entry);\n---\n<html><body><Content /></body></html>');
  await install(target);
  await installedPackage(target, '@easy-web/core', '1.6.0');
  await installedPackage(target, '@easy-web/cms-adapters', '1.6.0');
  const check = await run(target, process.execPath, [pnpm, 'typecheck']);
  assert(check.includes('0 errors'), check);
  await run(target, process.execPath, [pnpm, 'build']);
  assert((await readFile(join(target, 'dist', 'src', 'assets', 'images', 'example.svg'), 'utf8')).includes('<svg'));
  process.stdout.write('standalone-media: packed recipe -> registry core/CMS 1.6.0; typecheck/build and media preview passed\n');
}

async function installPackedFeatureConsumer(target, manifest, archives, versions) {
  const dependencies = {};
  for (const name of ['@easy-web/core', '@easy-web/cms-adapters']) {
    dependencies[name] = `file:${join(archives, `${name.replace('@', '').replace('/', '-')}-${versions[name]}.tgz`).replaceAll('\\', '/')}`;
  }
  await writeJson(join(target, 'package.json'), {
    ...manifest,
    private: true,
    type: 'module',
    dependencies: { ...manifest.dependencies, ...dependencies },
    pnpm: { overrides: dependencies },
  });
  await install(target);
  const core = await installedPackage(target, '@easy-web/core', versions['@easy-web/core']);
  const cms = await installedPackage(target, '@easy-web/cms-adapters', versions['@easy-web/cms-adapters']);
  const cmsCore = await run(await realpath(cms), process.execPath,
    ['--input-type=module', '-e', "console.log(import.meta.resolve('@easy-web/core/contracts'))"]);
  assert.equal(await realpath(fileURLToPath(cmsCore.trim())),
    await realpath(join(core, 'dist', 'contracts', 'index.js')),
    'CMS must resolve the same packed core as the generated site');
  return core;
}

async function consumeOptionalImagesWithCms(root, cli, archives, versions) {
  const config = {
    target: join(root, 'optional-images-cms'),
    recipes: {
      shell: { siteName: 'Synthetic catalogue', defaultLocale: 'en' },
      cms: { backend, mediaRoots: ['src/assets/images'], uiLocale: 'en' },
    },
    composition: {
      contentLocales: ['en'],
      contentTypes: [{
        id: 'entries', labels: { en: 'Entries' }, routes: { en: '/entries/' },
        traits: ['title', 'slug', 'image', 'body'], imageOptional: true,
        bindings: ['list', 'detail', 'cms-admin'],
      }],
    },
  };
  const configPath = join(root, 'optional-images-cms.json');
  await writeJson(configPath, config);
  const result = JSON.parse(await run(root, process.execPath, [cli, 'create', '--config', configPath, '--no-install', '--json']));
  const target = result.target;
  const manifest = await readJson(join(target, 'package.json'));
  assert.equal(manifest.dependencies['@easy-web/core'], '^1.14.0');
  assert.equal(manifest.dependencies['@easy-web/cms-adapters'], '^1.14.0');
  await writeFile(join(target, 'src', 'content', 'entries', 'missing.md'),
    '---\ntitle: Missing\nslug: missing\n---\n\nNo image.\n');
  // The new floor is not published yet; exercise the current packed implementation, not a registry claim.
  await installPackedFeatureConsumer(target, manifest, archives, versions);
  const check = await run(target, process.execPath, [pnpm, 'typecheck']);
  assert(check.includes('0 errors'), check);
  await run(target, process.execPath, [pnpm, 'build']);
  const missing = await readFile(join(target, 'dist', 'entries', 'missing', 'index.html'), 'utf8');
  assert(!missing.includes('<img') && !missing.includes('og:image'));
  const admin = await readFile(join(target, 'dist', 'admin', 'index.html'), 'utf8');
  const match = admin.match(/window\.initCMS\(\{ config: ([\s\S]*?) \}\);/);
  assert(match, 'Built CMS configuration is required');
  const image = JSON.parse(match[1]).collections[0].fields.find((field) => field.name === 'image');
  assert.equal(image.widget, 'list');
  assert.equal(image.max, 1);
  assert.equal(image.fields.find((field) => field.name === 'alt').required, true);
  process.stdout.write(`optional-images-cms: packed local core/CMS ${versions['@easy-web/core']}; future 1.14.0 registry floor not yet available\n`);
}

async function consumeOrderedContent(root, cli, archives, versions) {
  const config = {
    target: join(root, 'ordered-content'),
    recipes: {
      shell: { siteName: 'Synthetic ordered catalogue', defaultLocale: 'en' },
      cms: { backend, mediaRoots: ['src/assets/images'], uiLocale: 'en' },
    },
    composition: {
      contentLocales: ['en'],
      contentTypes: [{
        id: 'bikes', primary: true, labels: { en: 'Bikes' }, routes: { en: '/bikes/' },
        traits: ['title', 'slug', 'body', 'order'],
        bindings: ['list', 'detail', 'cms-admin'],
      }],
    },
  };
  const configPath = join(root, 'ordered-content.json');
  await writeJson(configPath, config);
  const result = JSON.parse(await run(root, process.execPath, [cli, 'create', '--config', configPath, '--no-install', '--json']));
  const target = result.target;
  const manifestPath = join(target, 'package.json');
  const manifest = await readJson(manifestPath);
  assert.equal(manifest.dependencies['@easy-web/core'], '^1.10.0');
  assert.equal(manifest.dependencies['@easy-web/cms-adapters'], '^1.10.0');
  const documents = [
    { name: 'missing', slug: 'missing' },
    { name: 'positive', slug: 'positive', order: 10 },
    { name: 'tie-z', slug: 'tie-z', order: 0 },
    { name: 'negative', slug: 'negative', order: -10 },
    { name: 'tie-a', slug: 'tie-a', order: 0 },
  ];
  for (const document of documents) {
    const frontmatter = [
      '---',
      `title: ${document.slug}`,
      `slug: ${document.slug}`,
      ...(document.order === undefined ? [] : [`order: ${document.order}`]),
      '---',
      '',
      `Synthetic ${document.slug} content.`,
      '',
    ].join('\n');
    await writeFile(join(target, 'src', 'content', 'bikes', `${document.name}.md`), frontmatter);
  }

  await installPackedFeatureConsumer(target, manifest, archives, versions);
  const check = await run(target, process.execPath, [pnpm, 'typecheck']);
  assert(check.includes('0 errors'), check);
  await run(target, process.execPath, [pnpm, 'build']);

  const list = await readFile(join(target, 'dist', 'bikes', 'index.html'), 'utf8');
  const orderedLinks = ['negative', 'tie-a', 'tie-z', 'positive', 'missing']
    .map((slug) => list.indexOf(`href="/bikes/${slug}/"`));
  assert(orderedLinks.every((position) => position >= 0), 'Every ordered content card appears in the rendered list');
  assert.deepEqual(orderedLinks, [...orderedLinks].sort((left, right) => left - right),
    'The rendered list sorts by numeric order, slug, then missing values');

  const admin = await readFile(join(target, 'dist', 'admin', 'index.html'), 'utf8');
  const match = admin.match(/window\.initCMS\(\{ config: ([\s\S]*?) \}\);/);
  assert(match, 'Built CMS configuration is required');
  const editor = JSON.parse(match[1]);
  const orderField = editor.collections[0].fields.find(({ name }) => name === 'order');
  assert(orderField, 'CMS form exposes the order trait');
  assert.equal(orderField.required, false);
  assert.equal(orderField.value_type, 'int');
  assert.equal(orderField.min, undefined);
  assert.equal(orderField.max, undefined);

  await writeFile(join(target, 'src', 'content', 'bikes', 'invalid.md'),
    '---\ntitle: invalid\nslug: invalid\norder: .nan\n---\n\nInvalid numeric content.\n');
  await assert.rejects(run(target, process.execPath, [pnpm, 'build']), /order|expected|NaN/i);
  process.stdout.write(`ordered-content: packed local CLI/core/CMS ${versions['@easy-web/core']}; build output order and CMS form asserted; invalid NaN rejected\n`);
}

async function consumeBilingualOrderedContent(root, cli, archives, versions) {
  const config = {
    target: join(root, 'bilingual-ordered-content'),
    recipes: {
      shell: { siteName: 'Synthetic bilingual catalogue', defaultLocale: 'de' },
      cms: { backend, mediaRoots: ['src/assets/images'], uiLocale: 'en' },
    },
    composition: {
      contentLocales: ['de', 'en'],
      contentTypes: [{
        id: 'bikes', primary: true,
        labels: { de: 'Fahrraeder', en: 'Bikes' },
        routes: { de: '/fahrraeder/', en: '/bikes/' },
        traits: ['title', 'slug', 'body', 'order', 'photos'],
        bindings: ['list', 'detail', 'navigation', 'cms-admin'],
      }],
    },
  };
  const configPath = join(root, 'bilingual-ordered-content.json');
  await writeJson(configPath, config);
  const { target } = JSON.parse(await run(root, process.execPath, [cli, 'create', '--config', configPath, '--no-install', '--json']));
  const manifestPath = join(target, 'package.json');
  const manifest = await readJson(manifestPath);
  assert.equal(manifest.dependencies['@easy-web/core'], '^1.10.0');
  assert.equal(manifest.dependencies['@easy-web/cms-adapters'], '^1.10.0');
  const entries = [
    { key: 'negative', de: ['d-neg', -5], en: ['e-neg', 5] },
    { key: 'tie-a', de: ['d-a', 0], en: ['e-a', 0] },
    { key: 'tie-z', de: ['d-z', 0], en: ['e-z', -10] },
    { key: 'positive', de: ['d-positive', 10], en: ['e-positive', 2] },
    { key: 'missing', de: ['d-missing'], en: ['e-missing'] },
  ];
  for (const entry of entries) {
    for (const locale of ['de', 'en']) {
      const [slug, order] = entry[locale];
      const data = { title: slug, slug, locale, translationKey: entry.key, ...(order === undefined ? {} : { order }) };
      await writeFile(join(target, 'src', 'content', 'bikes', locale, `${slug}.md`),
        `---\n${JSON.stringify(data, null, 2)}\n---\n\nSynthetic ${locale} content.\n`);
    }
  }
  const core = await installPackedFeatureConsumer(target, manifest, archives, versions);
  assert((await readFile(join(core, 'dist', 'contracts', 'index.js'), 'utf8')).includes('./ordering.js'));
  assert((await readFile(join(core, 'dist', 'contracts', 'traits.js'), 'utf8')).includes('optionalOrderTraitSchema'));
  const check = await run(target, process.execPath, [pnpm, 'typecheck']);
  assert(check.includes('0 errors'), check);
  await run(target, process.execPath, [pnpm, 'build']);
  const output = (...path) => readFile(join(target, 'dist', ...path), 'utf8');

  for (const [route, expected, foreign] of [
    ['fahrraeder', ['d-neg', 'd-a', 'd-z', 'd-positive', 'd-missing', 'example'], '/bikes/e-'],
    ['bikes', ['e-z', 'e-a', 'e-positive', 'e-neg', 'e-missing', 'example'], '/fahrraeder/d-'],
  ]) {
    const html = await output(route, 'index.html');
    const positions = expected.map((slug) => html.indexOf(`href="/${route}/${slug}/"`));
    assert(positions.every((position) => position >= 0), `${route} cards all present`);
    assert.deepEqual(positions, [...positions].sort((a, b) => a - b), `${route} localized numeric card ordering`);
    assert(!html.includes(`href="${foreign}`), `${route} excludes other-locale entries`);
    assert(html.includes('hreflang="de"') && html.includes('hreflang="en"'));
  }
  const admin = await output('admin', 'index.html');
  const match = admin.match(/window\.initCMS\(\{ config: ([\s\S]*?) \}\);/);
  assert(match, 'Built CMS configuration is required');
  const editor = JSON.parse(match[1]);
  assert.deepEqual(editor.collections.map(({ name, label, folder }) => [name, label, folder]), [
    ['bikes_de', 'Fahrraeder (DE)', 'src/content/bikes/de'],
    ['bikes_en', 'Bikes (EN)', 'src/content/bikes/en'],
  ]);
  for (const [index, collection] of editor.collections.entries()) {
    const fields = collection.fields;
    assert.deepEqual(fields.map(({ name }) => name), ['title', 'slug', 'order', 'photos', 'locale', 'translationKey', 'body']);
    const order = fields.find(({ name }) => name === 'order');
    assert.equal(order.widget, 'number');
    assert.equal(order.required, false);
    assert.equal(order.value_type, 'int');
    assert.equal(order.min, undefined);
    assert.equal(order.max, undefined);
    const locale = fields.find(({ name }) => name === 'locale');
    assert.equal(locale.widget, 'hidden');
    assert.equal(locale.default, ['de', 'en'][index]);
    assert.equal(fields.find(({ name }) => name === 'translationKey').required, true);
  }

  const de = await output('fahrraeder', 'd-neg', 'index.html');
  const en = await output('bikes', 'e-neg', 'index.html');
  assert((await output('fahrraeder', 'example', 'index.html')).includes('alt="Kreis auf dunklem Hintergrund"'));
  assert((await output('bikes', 'example', 'index.html')).includes('alt="Circle on a dark background"'));
  const site = 'https://replace-with-your-domain.example';
  for (const [html, canonical] of [[de, '/fahrraeder/d-neg/'], [en, '/bikes/e-neg/']]) {
    const links = html.match(/<link\b[^>]*>/g) ?? [];
    assert(links.some((link) => link.includes('rel="canonical"') && link.includes(`href="${site}${canonical}"`)));
    for (const [locale, path] of [['de', '/fahrraeder/d-neg/'], ['en', '/bikes/e-neg/']]) {
      assert(links.some((link) => link.includes('rel="alternate"') &&
        link.includes(`hreflang="${locale}"`) && link.includes(`href="${site}${path}"`)));
    }
  }
  const sitemap = await output('sitemap-0.xml');
  const sitemapBlocks = [...sitemap.matchAll(/<url>[\s\S]*?<\/url>/g)].map(([block]) => block);
  for (const route of ['/fahrraeder/d-neg/', '/bikes/e-neg/']) {
    const block = sitemapBlocks.find((entry) => entry.includes(`<loc>${site}${route}</loc>`));
    assert(block, `Sitemap entry for ${route}`);
    assert(block.includes('hreflang="de"') && block.includes('hreflang="en"'));
    assert(block.includes(`${site}/fahrraeder/d-neg/`) && block.includes(`${site}/bikes/e-neg/`));
  }
  process.stdout.write(`bilingual-ordered-content: packed local CLI/core/CMS ${versions['@easy-web/core']}; localized ordering, CMS and SEO asserted\n`);
}

async function consumeEditableWithoutCms(root, cli, archives, versions, lightbox) {
  const target = join(root, lightbox ? 'editable-lightbox' : 'editable-shell');
  const config = {
    target, recipes: {
      shell: { editablePages: true },
      ...(lightbox ? { content: { presentation: { entries: { photosLayout: 'lightbox' } } } } : {}),
    },
    ...(lightbox ? { composition: { contentLocales: ['en'], contentTypes: [{
      id: 'entries', labels: { en: 'Entries' }, routes: { en: '/entries/' },
      traits: ['title', 'slug', 'photos', 'body'], bindings: ['list', 'detail'],
    }] } } : {}),
  };
  const configPath = join(root, `${lightbox ? 'editable-lightbox' : 'editable-shell'}.json`);
  await writeJson(configPath, config);
  await run(root, process.execPath, [cli, 'create', '--config', configPath, '--no-install', '--json']);
  const manifest = await readJson(join(target, 'package.json'));
  assert.equal(manifest.dependencies['@easy-web/core'], '^1.16.0');
  assert.equal(manifest.dependencies['@easy-web/cms-adapters'], undefined);
  const archive = `file:${join(archives, `easy-web-core-${versions['@easy-web/core']}.tgz`).replaceAll('\\', '/')}`;
  await writeJson(join(target, 'package.json'), {
    ...manifest, dependencies: { ...manifest.dependencies, '@easy-web/core': archive },
    pnpm: { overrides: { '@easy-web/core': archive } },
  });
  await install(target);
  await installedPackage(target, '@easy-web/core', versions['@easy-web/core']);
  assert((await run(target, process.execPath, [pnpm, 'typecheck'])).includes('0 errors'));
  await run(target, process.execPath, [pnpm, 'build']);
  assert((await readFile(join(target, 'dist', 'example', 'index.html'), 'utf8')).includes('Example page'));
  if (lightbox) {
    assert((await readFile(join(target, 'dist', 'entries', 'example', 'index.html'), 'utf8')).includes('data-lightbox-root'));
  }
  process.stdout.write(`editable${lightbox ? '-lightbox' : '-shell'}: declared core floor1.16.0; isolated packed candidate ${versions['@easy-web/core']} without CMS passed (1.16.0 not published)\n`);
}

const root = await mkdtemp(join(tmpdir(), 'easy-web-cli-minimum-'));
try {
  process.stdout.write(`CLI minimum-runtime consumers on Node ${process.versions.node}\n`);
  const { cli, tool, archives, versions } = await generator(root);
  if (process.argv.includes('--editable-only')) {
    await consumeEditableWithoutCms(root, cli, archives, versions, false);
    await consumeEditableWithoutCms(root, cli, archives, versions, true);
  } else {
    for (const profile of profiles) await consume(root, cli, profile);
    await consumeMediaRecipe(root, tool);
    await consumeOptionalImagesWithCms(root, cli, archives, versions);
    await consumeOrderedContent(root, cli, archives, versions);
    await consumeBilingualOrderedContent(root, cli, archives, versions);
    await consumeEditableWithoutCms(root, cli, archives, versions, false);
    await consumeEditableWithoutCms(root, cli, archives, versions, true);
  }
} finally {
  await rm(root, { recursive: true, force: true });
}
