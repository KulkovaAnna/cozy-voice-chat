import { afterEach, describe, expect, it } from 'vitest';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';

import AddonRegistry, {
  ADDON_MANIFEST_FILE,
} from '../../src/app/modules/addons/addon-registry.service';
import { SlashCommandRegistry } from '../../src/signaling-v2/SlashCommands';

function makeManifest(overrides: Record<string, unknown> = {}) {
  return {
    id: 'demo',
    name: 'Демо',
    icon: '🎈',
    slashCommands: [
      {
        name: 'demo',
        description: 'Запустить демо для всех в лобби',
        response: 'Демо запущено',
        invite: {
          title: '{{from}} запустил демо',
          description: 'Откроется в отдельном окне',
          launch: { port: 4190, query: ['name', 'id'] },
        },
      },
    ],
    ...overrides,
  };
}

function makeCommand(name: string, port: number, title = `Запуск ${name}`) {
  return {
    name,
    description: `Описание ${name}`,
    response: `Ответ ${name}`,
    invite: { title, launch: { port } },
  };
}

let tempRoots: string[] = [];

/** Создаёт временный корень, внутри которого будут папки-аддоны */
function createTempRoot(): string {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cvc-addons-'));
  tempRoots.push(root);
  return root;
}

/** Пишет папку аддона с addon.json (объект или сырой текст) */
function writeAddon(root: string, dirName: string, manifest: unknown): string {
  const dir = path.join(root, dirName);
  fs.mkdirSync(dir, { recursive: true });
  const raw = typeof manifest === 'string' ? manifest : JSON.stringify(manifest);
  fs.writeFileSync(path.join(dir, ADDON_MANIFEST_FILE), raw, 'utf8');
  return dir;
}

afterEach(() => {
  for (const root of tempRoots) {
    fs.rmSync(root, { recursive: true, force: true });
  }
  tempRoots = [];
});

describe('AddonRegistry', () => {
  describe('loadAll', () => {
    it('загружает манифесты из всех переданных папок', () => {
      const root = createTempRoot();
      const demoDir = writeAddon(root, 'demo', makeManifest());
      const chessDir = writeAddon(
        root,
        'chess',
        makeManifest({
          id: 'chess',
          name: 'Шахматы',
          slashCommands: [makeCommand('chess', 4200)],
        }),
      );

      const registry = new AddonRegistry([demoDir, chessDir]);
      registry.loadAll();

      expect(registry.list().map((a) => a.manifest.id).sort()).toEqual([
        'chess',
        'demo',
      ]);
      expect(registry.get('demo')?.manifest.name).toBe('Демо');
      expect(registry.get('missing')).toBeUndefined();
    });

    it('пропускает папку без манифеста, битый JSON и невалидный манифест', () => {
      const root = createTempRoot();
      const emptyDir = path.join(root, 'empty');
      fs.mkdirSync(emptyDir);
      const brokenDir = writeAddon(root, 'broken', '{ not json');
      const invalidDir = writeAddon(root, 'invalid', { id: 'BAD ID' });
      const validDir = writeAddon(root, 'demo', makeManifest());

      const registry = new AddonRegistry([
        emptyDir,
        brokenDir,
        invalidDir,
        validDir,
      ]);
      registry.loadAll();

      expect(registry.list().map((a) => a.manifest.id)).toEqual(['demo']);
    });

    it('пропускает аддон с уже занятым id', () => {
      const root = createTempRoot();
      const first = writeAddon(root, 'first', makeManifest());
      const second = writeAddon(
        root,
        'second',
        makeManifest({ name: 'Другое демо' }),
      );

      const registry = new AddonRegistry([first, second]);
      registry.loadAll();

      expect(registry.list()).toHaveLength(1);
      expect(registry.get('demo')?.manifest.name).toBe('Демо');
    });
  });

  describe('registerCommandsInto', () => {
    it('регистрирует команды аддона и возвращает действие-приглашение', async () => {
      const root = createTempRoot();
      const addonDir = writeAddon(root, 'demo', makeManifest());

      const registry = new AddonRegistry([addonDir]);
      registry.loadAll();

      const commands = new SlashCommandRegistry();
      expect(commands.has('demo')).toBe(false);
      registry.registerCommandsInto(commands);

      expect(commands.has('DEMO')).toBe(true);
      const result = await commands.execute('demo', '', 'user-1', 'call-1');
      expect(result).toEqual({
        text: 'Демо запущено',
        actions: [{ type: 'addon-invite', addonId: 'demo', command: 'demo' }],
      });
    });

    it('регистрирует несколько команд аддона', () => {
      const root = createTempRoot();
      const addonDir = writeAddon(
        root,
        'demo',
        makeManifest({
          slashCommands: [
            makeCommand('demo', 4190),
            makeCommand('demo-duel', 4191),
          ],
        }),
      );

      const registry = new AddonRegistry([addonDir]);
      registry.loadAll();

      const commands = new SlashCommandRegistry();
      registry.registerCommandsInto(commands);

      expect(commands.has('demo')).toBe(true);
      expect(commands.has('demo-duel')).toBe(true);
    });

    it('не перезаписывает команды ядра и других аддонов', () => {
      const root = createTempRoot();
      const first = writeAddon(root, 'first', makeManifest());
      const second = writeAddon(
        root,
        'second',
        makeManifest({
          id: 'other-demo',
          name: 'Другое демо',
          slashCommands: [
            makeCommand('demo', 4195),
            makeCommand('help', 4196),
          ],
        }),
      );

      const registry = new AddonRegistry([first, second]);
      registry.loadAll();

      const commands = new SlashCommandRegistry();
      registry.registerCommandsInto(commands);

      // /demo остался за первым аддоном (папка first идёт раньше)
      const demoCommands = commands.list().filter((c) => c.name === 'demo');
      expect(demoCommands).toHaveLength(1);
      expect(demoCommands[0].description).toBe(
        'Запустить демо для всех в лобби',
      );
      // /help принадлежит ядру, команда аддона с тем же именем пропущена
      expect(
        commands.list().find((c) => c.name === 'help')?.description,
      ).toBe('Показать список доступных команд');
      expect(commands.has('demo-duel')).toBe(false);
    });
  });

  describe('buildInvitePayload', () => {
    it('подставляет имя отправителя в заголовок и отдаёт параметры запуска', () => {
      const root = createTempRoot();
      const addonDir = writeAddon(root, 'demo', makeManifest());

      const registry = new AddonRegistry([addonDir]);
      registry.loadAll();

      const payload = registry.buildInvitePayload('demo', 'demo', {
        id: 'user-1',
        name: 'Alice',
      });

      expect(payload).toMatchObject({
        addonId: 'demo',
        icon: '🎈',
        title: 'Alice запустил демо',
        description: 'Откроется в отдельном окне',
        launch: { port: 4190, query: ['name', 'id'] },
        from: { id: 'user-1', name: 'Alice' },
      });
      expect(typeof payload?.timestamp).toBe('string');
    });

    it('берёт launch и заголовок именно вызванной команды', () => {
      const root = createTempRoot();
      const addonDir = writeAddon(
        root,
        'demo',
        makeManifest({
          slashCommands: [
            makeCommand('demo', 4190, '{{from}} запустил «Демо»'),
            makeCommand('demo-duel', 4191, '{{from}} запустил «Дуэль»'),
          ],
        }),
      );

      const registry = new AddonRegistry([addonDir]);
      registry.loadAll();

      const payload = registry.buildInvitePayload('demo', 'demo-duel', {
        id: 'user-1',
        name: 'Bob',
      });

      expect(payload?.title).toBe('Bob запустил «Дуэль»');
      expect(payload?.launch.port).toBe(4191);
    });

    it('подставляет имя как обычный текст, без спецсимволов replace', () => {
      const root = createTempRoot();
      const addonDir = writeAddon(root, 'demo', makeManifest());

      const registry = new AddonRegistry([addonDir]);
      registry.loadAll();

      const payload = registry.buildInvitePayload('demo', 'demo', {
        id: 'user-1',
        name: '$&',
      });

      expect(payload?.title).toBe('$& запустил демо');
    });

    it('использует заглушку, если имя отправителя не задано', () => {
      const root = createTempRoot();
      const addonDir = writeAddon(root, 'demo', makeManifest());

      const registry = new AddonRegistry([addonDir]);
      registry.loadAll();

      const payload = registry.buildInvitePayload('demo', 'demo', {
        id: 'user-1',
        name: null,
      });

      expect(payload?.title).toBe('Кто-то запустил демо');
      expect(payload?.from.name).toBeNull();
    });

    it('возвращает null для неизвестного аддона или команды', () => {
      const root = createTempRoot();
      const addonDir = writeAddon(root, 'demo', makeManifest());

      const registry = new AddonRegistry([addonDir]);
      registry.loadAll();

      const from = { id: 'user-1', name: 'Alice' };
      expect(registry.buildInvitePayload('ghost', 'demo', from)).toBeNull();
      expect(registry.buildInvitePayload('demo', 'ghost', from)).toBeNull();
    });
  });
});
