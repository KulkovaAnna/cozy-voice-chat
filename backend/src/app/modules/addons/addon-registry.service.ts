import * as fs from 'fs';
import * as path from 'path';

import { parseAddonManifest } from './addon-manifest';
import type {
  AddonDescriptor,
  AddonInvitePayload,
} from './addon.types';
import type { SlashCommandRegistry } from '../../../signaling-v2/SlashCommands';

/** Имя файла манифеста в папке аддона */
export const ADDON_MANIFEST_FILE = 'addon.json';

/** Подставляет значение в шаблон вместо {{key}} (без спецсимволов replace) */
function renderTemplate(template: string, key: string, value: string): string {
  return template.replace(new RegExp(`\\{\\{${key}\\}\\}`, 'g'), () => value);
}

/**
 * Реестр аддонов: читает манифесты addon.json из папок ADDONS_DIRS,
 * регистрирует их слэш-команды и собирает payload приглашений.
 *
 * Сейчас аддон — это внешний сервис с манифестом (уровень A). Позже сюда
 * добавится загрузка кода плагинов (поле entry) с тем же контекстом.
 */
export default class AddonRegistry {
  private addons = new Map<string, AddonDescriptor>();
  private dirs: string[];

  constructor(dirs: string[]) {
    this.dirs = dirs;
  }

  /** Сканирует папки аддонов и загружает манифесты */
  loadAll(): void {
    this.addons.clear();

    for (const dir of this.dirs) {
      this.loadDir(dir);
    }

    if (this.addons.size > 0) {
      console.log(`Аддоны загружены: ${Array.from(this.addons.keys()).join(', ')}`);
    }
  }

  private loadDir(dir: string): void {
    const manifestPath = path.join(dir, ADDON_MANIFEST_FILE);
    if (!fs.existsSync(manifestPath)) return;

    let raw: unknown;
    try {
      raw = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error);
      console.warn(`Аддон пропущен: не удалось прочитать ${manifestPath}: ${detail}`);
      return;
    }

    const parsed = parseAddonManifest(raw);
    if (!parsed.ok) {
      console.warn(
        `Аддон пропущен (${manifestPath}): ${parsed.errors.join('; ')}`,
      );
      return;
    }

    const { manifest } = parsed;
    if (this.addons.has(manifest.id)) {
      console.warn(`Аддон «${manifest.id}» уже загружен — ${manifestPath} пропущен`);
      return;
    }

    this.addons.set(manifest.id, {
      manifest,
      directory: path.resolve(dir),
    });
  }

  /**
   * Регистрирует команды аддонов в реестре слэш-команд.
   * Команды с именами, уже занятыми ядром или другим аддоном, пропускаются.
   */
  registerCommandsInto(registry: SlashCommandRegistry): void {
    for (const { manifest } of this.addons.values()) {
      for (const command of manifest.slashCommands) {
        if (registry.has(command.name)) {
          console.warn(
            `Команда /${command.name} аддона «${manifest.id}» пропущена: имя уже занято`,
          );
          continue;
        }

        registry.register({
          name: command.name,
          description: command.description,
          handler: () => ({
            text: command.response,
            actions: [
              {
                type: 'addon-invite',
                addonId: manifest.id,
                command: command.name,
              },
            ],
          }),
        });
      }
    }
  }

  list(): AddonDescriptor[] {
    return Array.from(this.addons.values());
  }

  get(id: string): AddonDescriptor | undefined {
    return this.addons.get(id);
  }

  /**
   * Собирает payload приглашения для рассылки all::lobby::addon-invite.
   * Возвращает null, если аддон или команда с приглашением не найдены.
   */
  buildInvitePayload(
    addonId: string,
    commandName: string,
    from: { id: string; name: string | null },
  ): AddonInvitePayload | null {
    const descriptor = this.addons.get(addonId);
    if (!descriptor) return null;

    const command = descriptor.manifest.slashCommands.find(
      (item) => item.name === commandName,
    );
    const invite = command?.invite;
    if (!invite) return null;

    const { manifest } = descriptor;
    return {
      addonId: manifest.id,
      icon: manifest.icon ?? null,
      title: renderTemplate(invite.title, 'from', from.name ?? 'Кто-то'),
      description: invite.description ?? null,
      launch: { ...invite.launch },
      from,
      timestamp: new Date().toISOString(),
    };
  }
}
