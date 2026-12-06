import { chmod, mkdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, isAbsolute, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execa } from 'execa';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const packageRoot = join(dirname(fileURLToPath(import.meta.url)), '..');
const builtCli = join(packageRoot, 'dist', 'bin.js');

let packDirectory: string;
let packedCli: string;

beforeAll(async () => {
  packDirectory = join(tmpdir(), `easy-web-cli-pack-${process.pid}-${Date.now()}`);
  await mkdir(packDirectory, { recursive: true });

  const packed = await execa('pnpm', ['pack', '--pack-destination', packDirectory], {
    cwd: packageRoot,
  });
  const archiveName = packed.stdout.trim().split(/\r?\n/).at(-1);
  if (!archiveName) {
    throw new Error('pnpm pack did not report an archive path');
  }

  const archivePath = isAbsolute(archiveName) ? archiveName : join(packDirectory, archiveName);
  await execa('tar', ['-xf', archivePath, '-C', packDirectory]);
  packedCli = join(packDirectory, 'package', 'dist', 'bin.js');
});

afterAll(async () => {
  if (packDirectory) {
    await rm(packDirectory, { recursive: true, force: true });
  }
});

describe('easy-web built CLI', () => {
  it('prints help to stdout', async () => {
    const result = await execa(process.execPath, [builtCli, '--help'], { reject: false });

    expect(result.exitCode).toBe(0);
    expect(result.stdout).toContain('Usage:');
    expect(result.stdout).toContain('easy-web create');
    expect(result.stderr).toBe('');
  });

  it('prints the package version to stdout', async () => {
    const manifest = JSON.parse(
      await readFile(join(packageRoot, 'package.json'), 'utf8'),
    ) as { version: string };
    const result = await execa(process.execPath, [builtCli, '--version'], { reject: false });

    expect(result.exitCode).toBe(0);
    expect(result.stdout).toBe(manifest.version);
    expect(result.stderr).toBe('');
  });

  it.each(['init', 'upgrade', 'doctor', 'diff'])(
    'rejects unsupported command %s with invalid-input exit code',
    async (command) => {
      const result = await execa(process.execPath, [builtCli, command, '--json'], {
        reject: false,
      });

      expect(result.exitCode).toBe(3);
      expect(JSON.parse(result.stderr)).toEqual({
        schemaVersion: 1,
        level: 'error',
        code: 'INVALID_INPUT',
        message: `Unknown command: ${command}`,
        command,
      });
    },
  );

  it('requires config input for create', async () => {
    const result = await execa(process.execPath, [builtCli, 'create', '--json'], {
      reject: false,
    });

    expect(result.exitCode).toBe(3);
    expect(JSON.parse(result.stderr)).toEqual({
      schemaVersion: 1,
      level: 'error',
      code: 'INVALID_INPUT',
      message: 'create requires --config <file.json>',
      command: 'create',
    });
  });

  it('runs help from the packed built output', async () => {
    const result = await execa(process.execPath, [packedCli, '--help'], { reject: false });

    expect(result.exitCode).toBe(0);
    expect(result.stdout).toContain('easy-web create');
    expect(result.stderr).toBe('');
  });

  it('creates a committed site through the built config-driven command', async () => {
    const target = join(packDirectory, 'generated');
    const configPath = join(packDirectory, 'create.json');
    await writeFile(configPath, JSON.stringify({ target, recipes: { shell: { siteName: 'CLI Site', siteUrl: 'https://example.test' } } }));
    const result = await execa(process.execPath, [builtCli, 'create', '--config', configPath, '--json'], {
      reject: false,
      env: { GIT_AUTHOR_NAME: 'CLI Test', GIT_AUTHOR_EMAIL: 'cli@example.invalid', GIT_COMMITTER_NAME: 'CLI Test', GIT_COMMITTER_EMAIL: 'cli@example.invalid' },
    });
    expect(result.exitCode).toBe(0);
    expect(JSON.parse(result.stdout)).toMatchObject({ target, branch: 'main', schemaVersion: 1 });
    const history = await execa('git', ['rev-list', '--count', 'HEAD'], { cwd: target, env: { GIT_MASTER: '1' } });
    expect(history.stdout).toBe('1');
    expect(await readFile(join(target, 'astro.config.mjs'), 'utf8')).toContain('site: "https://example.test",');
    expect(await readFile(join(target, 'pnpm-lock.yaml'), 'utf8')).toContain("lockfileVersion: '9.0'");
  });

  it.each(['file:///tmp/site', 'https://user@example.test'])(
    'rejects site URL %s before creating a target',
    async (siteUrl) => {
      const target = join(packDirectory, siteUrl.startsWith('file:') ? 'invalid-protocol' : 'invalid-credentials');
      const configPath = `${target}.json`;
      await writeFile(configPath, JSON.stringify({ target, recipes: { shell: { siteUrl } } }));
      const result = await execa(process.execPath, [builtCli, 'create', '--config', configPath, '--json'], {
        reject: false,
      });
      expect(result.exitCode).toBe(3);
      expect(JSON.parse(result.stderr)).toMatchObject({ code: 'INVALID_INPUT', command: 'create' });
      expect(JSON.parse(result.stderr).message).toContain('siteUrl');
      await expect(stat(target)).rejects.toMatchObject({ code: 'ENOENT' });
    },
  );

  it('accepts --no-install as the explicit alias for default offline generation', async () => {
    const target = join(packDirectory, 'generated-no-install');
    const configPath = join(packDirectory, 'create-no-install.json');
    await writeFile(configPath, JSON.stringify({ target }));
    const result = await execa(process.execPath, [builtCli, 'create', '--config', configPath, '--no-install', '--json'], {
      reject: false,
      env: { GIT_AUTHOR_NAME: 'CLI Test', GIT_AUTHOR_EMAIL: 'cli@example.invalid', GIT_COMMITTER_NAME: 'CLI Test', GIT_COMMITTER_EMAIL: 'cli@example.invalid' },
    });
    expect(result.exitCode).toBe(0);
    expect(await readFile(join(target, 'pnpm-lock.yaml'), 'utf8')).toContain("lockfileVersion: '9.0'");
  });

  it.each([false, true])('generates content routes and graph bindings with CMS=%s through the built command', async (cms) => {
    const target = join(packDirectory, `generated-content-${cms}`);
    const configPath = join(packDirectory, `create-content-${cms}.json`);
    await writeFile(configPath, JSON.stringify({
      target, recipes: { shell: { noIndex: true }, ...(cms ? { cms: {
        backend: { repo: 'org/project/repo', tenantId: 'TENANT', appId: 'APP' }, mediaRoots: ['src/assets/images'], uiLocale: 'en',
      } } : {}) },
      composition: {
        contentLocales: ['en'],
        contentTypes: [{
          id: 'notes', labels: { en: 'Notes' }, routes: { en: '/notes/' },
          traits: ['title', 'slug', 'body'], bindings: ['list', 'detail', 'navigation', ...(cms ? ['cms-admin'] : [])],
        }],
      },
    }));
    const result = await execa(process.execPath, [builtCli, 'create', '--config', configPath, '--json'], {
      reject: false,
      env: { GIT_AUTHOR_NAME: 'CLI Test', GIT_AUTHOR_EMAIL: 'cli@example.invalid', GIT_COMMITTER_NAME: 'CLI Test', GIT_COMMITTER_EMAIL: 'cli@example.invalid' },
    });
    expect(result.exitCode, result.stderr).toBe(0);
    const graph = JSON.parse(JSON.parse(result.stdout).graphJson);
    expect(graph.contentTypes.additional[0].id).toBe('content.type.notes');
    expect(graph.bindings).toHaveLength(cms ? 4 : 3);
    if (cms) expect(await readFile(join(target, 'src/pages/admin.astro'), 'utf8')).toContain('buildContentCompositionDecapConfig(composition, cmsOptions)');
    expect(await readFile(join(target, 'src/pages/notes/[slug].astro'), 'utf8')).toContain('Rendered<Item & Linkable>');
    expect(await readFile(join(target, 'src/layouts/Base.astro'), 'utf8')).toContain('<SeoHead');
  });

  it.each([true, false])('reports the install failure cause when json=%s', async (json) => {
    const target = join(packDirectory, `generated-install-failure-${json}`);
    const configPath = join(packDirectory, `create-install-failure-${json}.json`);
    const binDirectory = join(packDirectory, `failing-pnpm-${json}`);
    const commandPath = join(binDirectory, process.platform === 'win32' ? 'pnpm.cmd' : 'pnpm');
    await mkdir(binDirectory);
    await writeFile(configPath, JSON.stringify({ target }));
    await writeFile(commandPath, process.platform === 'win32'
      ? '@echo off\necho injected install failure 1>&2\nexit /b 27\n'
      : '#!/bin/sh\necho "injected install failure" >&2\nexit 27\n');
    if (process.platform !== 'win32') await chmod(commandPath, 0o755);

    const arguments_ = [builtCli, 'create', '--config', configPath, '--install'];
    if (json) arguments_.push('--json');
    const result = await execa(process.execPath, arguments_, {
      reject: false,
      env: {
        PATH: `${binDirectory}${process.platform === 'win32' ? ';' : ':'}${process.env.PATH ?? ''}`,
        GIT_AUTHOR_NAME: 'CLI Test',
        GIT_AUTHOR_EMAIL: 'cli@example.invalid',
        GIT_COMMITTER_NAME: 'CLI Test',
        GIT_COMMITTER_EMAIL: 'cli@example.invalid',
      },
    });

    expect(result.exitCode).toBe(4);
    if (json) {
      expect(JSON.parse(result.stderr)).toMatchObject({
        code: 'CREATE_FAILED',
        message: 'Dependency installation failed',
        cause: expect.stringContaining('injected install failure'),
      });
    } else {
      expect(result.stderr).toContain('Dependency installation failed\nCause:');
      expect(result.stderr).toContain('injected install failure');
    }
  }, 15000);
});
