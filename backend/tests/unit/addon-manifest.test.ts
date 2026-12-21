import { describe, expect, it } from 'vitest';

import {
  parseAddonManifest,
  type ManifestParseResult,
} from '../../src/app/modules/addons/addon-manifest';

/** Валидная команда-приглашение для тестовых манифестов */
function inviteCommand(overrides: Record<string, unknown> = {}) {
  return {
    name: 'demo',
    description: 'Запустить демо для всех в лобби',
    response: 'Демо запущено',
    invite: {
      title: '{{from}} запустил демо',
      launch: { port: 4190, query: ['name', 'id'] },
    },
    ...overrides,
  };
}

function baseManifest(overrides: Record<string, unknown> = {}) {
  return {
    id: 'demo',
    name: 'Демо',
    slashCommands: [inviteCommand()],
    ...overrides,
  };
}

/** Удобный доступ к ошибкам упавшего разбора */
function errorsOf(result: ManifestParseResult): string[] {
  return result.ok ? [] : result.errors;
}

describe('parseAddonManifest', () => {
  it('разбирает валидный манифест и подставляет значения по умолчанию', () => {
    const result = parseAddonManifest(baseManifest());

    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(result.manifest).toMatchObject({
      id: 'demo',
      name: 'Демо',
      permissions: [],
    });
    expect(result.manifest.slashCommands).toHaveLength(1);
    expect(result.manifest.slashCommands[0]).toMatchObject({
      name: 'demo',
      kind: 'invite',
      response: 'Демо запущено',
    });
    expect(result.manifest.slashCommands[0].invite?.launch).toEqual({
      port: 4190,
      query: ['name', 'id'],
    });
  });

  it('разбирает несколько команд, permissions, dev и entry', () => {
    const result = parseAddonManifest(
      baseManifest({
        icon: '🎈',
        version: '1.2.3',
        description: 'Описание аддона',
        permissions: ['lobby:read', 'call:read', 'lobby:read'],
        slashCommands: [
          inviteCommand(),
          inviteCommand({
            name: 'demo-duel',
            kind: 'invite',
            invite: {
              title: 'Дуэль «Демо»',
              description: 'Дуэль на двоих',
              launch: {
                port: 4191,
                protocol: 'https',
                path: '/duel',
                label: 'Дуэль',
                window: { name: 'cozy-duel', width: 800, height: 600 },
              },
            },
          }),
        ],
        dev: { directory: '../my-addon', script: 'start' },
        entry: './index.js',
      }),
    );

    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(result.manifest.permissions).toEqual(['lobby:read', 'call:read']);
    expect(result.manifest.slashCommands.map((c) => c.name)).toEqual([
      'demo',
      'demo-duel',
    ]);
    expect(result.manifest.slashCommands[1].invite?.launch).toEqual({
      port: 4191,
      protocol: 'https',
      path: '/duel',
      label: 'Дуэль',
      window: { name: 'cozy-duel', width: 800, height: 600 },
    });
    expect(result.manifest.dev).toEqual({
      directory: '../my-addon',
      script: 'start',
    });
    expect(result.manifest.entry).toBe('./index.js');
  });

  it('отбрасывает неизвестные ключи', () => {
    const result = parseAddonManifest(baseManifest({ unknown: true }));

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect('unknown' in result.manifest).toBe(false);
  });

  it('отклоняет не-объект', () => {
    expect(parseAddonManifest(null).ok).toBe(false);
    expect(parseAddonManifest([]).ok).toBe(false);
    expect(parseAddonManifest('demo').ok).toBe(false);
  });

  it('требует id и name в допустимом формате', () => {
    expect(parseAddonManifest({ name: 'Без id' }).ok).toBe(false);
    expect(parseAddonManifest({ id: 'demo' }).ok).toBe(false);
    expect(parseAddonManifest(baseManifest({ id: 'Demo_Game' })).ok).toBe(false);
    expect(parseAddonManifest(baseManifest({ id: '-demo' })).ok).toBe(false);
    expect(parseAddonManifest(baseManifest({ id: 'demo-game' })).ok).toBe(true);
  });

  it('проверяет permissions', () => {
    expect(
      parseAddonManifest(baseManifest({ permissions: ['lobby:read'] })).ok,
    ).toBe(true);
    expect(
      parseAddonManifest(baseManifest({ permissions: ['admin:all'] })).ok,
    ).toBe(false);
    expect(
      parseAddonManifest(baseManifest({ permissions: 'lobby:read' })).ok,
    ).toBe(false);
  });

  it('отклоняет неизвестный вид команды', () => {
    const result = parseAddonManifest(
      baseManifest({ slashCommands: [inviteCommand({ kind: 'forward' })] }),
    );

    expect(result.ok).toBe(false);
    expect(errorsOf(result).join('\n')).toContain('kind');
  });

  it('требует invite для команды вида invite', () => {
    const command = inviteCommand();
    delete (command as { invite?: unknown }).invite;
    const result = parseAddonManifest(
      baseManifest({ slashCommands: [command] }),
    );

    expect(result.ok).toBe(false);
    expect(errorsOf(result).join('\n')).toContain('invite');
  });

  it('отклоняет дубли имён команд внутри манифеста', () => {
    const result = parseAddonManifest(
      baseManifest({ slashCommands: [inviteCommand(), inviteCommand()] }),
    );

    expect(result.ok).toBe(false);
    expect(errorsOf(result).join('\n')).toContain('уже объявлена');
  });

  it('проверяет launch: порт, протокол, путь, query', () => {
    const withLaunch = (launch: Record<string, unknown>) =>
      parseAddonManifest(
        baseManifest({
          slashCommands: [
            inviteCommand({
              invite: { title: 'Заголовок', launch },
            }),
          ],
        }),
      );

    expect(withLaunch({ port: 0 }).ok).toBe(false);
    expect(withLaunch({ port: 70000 }).ok).toBe(false);
    expect(withLaunch({ port: '4190' }).ok).toBe(false);
    expect(withLaunch({ port: 4190, protocol: 'ftp' }).ok).toBe(false);
    expect(withLaunch({ port: 4190, path: 'play' }).ok).toBe(false);
    expect(withLaunch({ port: 4190, query: ['name', 'token'] }).ok).toBe(false);
    expect(withLaunch({ port: 4190, query: ['id', 'id'] }).ok).toBe(true);
  });

  it('проверяет размеры окна', () => {
    const withWindow = (window: Record<string, unknown>) =>
      parseAddonManifest(
        baseManifest({
          slashCommands: [
            inviteCommand({
              invite: { title: 'Заголовок', launch: { port: 4190, window } },
            }),
          ],
        }),
      );

    expect(withWindow({ width: 1200, height: 820 }).ok).toBe(true);
    expect(withWindow({ width: 50 }).ok).toBe(false);
    expect(withWindow({ height: 5000 }).ok).toBe(false);
    expect(withWindow({ name: 'cozy-game' }).ok).toBe(true);
  });

  it('проверяет необязательные строки и dev', () => {
    expect(parseAddonManifest(baseManifest({ icon: 'x'.repeat(17) })).ok).toBe(
      false,
    );
    expect(
      parseAddonManifest(baseManifest({ dev: { directory: '.' } })).ok,
    ).toBe(false);
    expect(
      parseAddonManifest(
        baseManifest({ dev: { directory: '.', script: 'start' } }),
      ).ok,
    ).toBe(true);
  });
});
