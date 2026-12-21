import type {
  AddonCommandKind,
  AddonCommandManifest,
  AddonInviteConfig,
  AddonLaunch,
  AddonLaunchWindow,
  AddonManifest,
  AddonPermission,
} from './addon.types';

/** Результат разбора манифеста: либо манифест, либо список ошибок */
export type ManifestParseResult =
  | { ok: true; manifest: AddonManifest }
  | { ok: false; errors: string[] };

/** Допустимые имена аддонов и команд: латиница, цифры, дефис */
const NAME_RE = /^[a-z0-9][a-z0-9-]*$/;

const ALLOWED_KINDS: AddonCommandKind[] = ['invite'];
const ALLOWED_PERMISSIONS: AddonPermission[] = [
  'lobby:read',
  'call:read',
  'lobby:broadcast',
];
const ALLOWED_PROTOCOLS: Array<NonNullable<AddonLaunch['protocol']>> = [
  'inherit',
  'http',
  'https',
];
const ALLOWED_QUERY_KEYS: Array<'name' | 'id'> = ['name', 'id'];

const LIMITS = {
  id: 50,
  name: 80,
  icon: 16,
  version: 32,
  description: 300,
  commandName: 30,
  commandDescription: 120,
  response: 500,
  title: 200,
  path: 200,
  label: 30,
  windowName: 40,
  entry: 200,
} as const;

type RawRecord = Record<string, unknown>;

function asRecord(value: unknown): RawRecord | null {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? (value as RawRecord)
    : null;
}

/** Обязательная строка: непустая, не длиннее max */
function requireString(
  value: unknown,
  max: number,
  field: string,
  errors: string[],
): string | null {
  if (typeof value !== 'string' || value.trim().length === 0) {
    errors.push(`${field}: нужна непустая строка`);
    return null;
  }
  if (value.length > max) {
    errors.push(`${field}: длиннее ${max} символов`);
    return null;
  }
  return value;
}

/** Необязательная строка: null/undefined → undefined, не строка → ошибка */
function optionalString(
  value: unknown,
  max: number,
  field: string,
  errors: string[],
): string | undefined {
  if (value === undefined || value === null) return undefined;
  if (typeof value !== 'string') {
    errors.push(`${field}: нужна строка`);
    return undefined;
  }
  if (value.length > max) {
    errors.push(`${field}: длиннее ${max} символов`);
    return undefined;
  }
  return value;
}

/** Имя из латиницы, цифр и дефиса */
function parseName(
  value: unknown,
  max: number,
  field: string,
  errors: string[],
): string | null {
  const name = requireString(value, max, field, errors);
  if (name === null) return null;
  if (!NAME_RE.test(name)) {
    errors.push(`${field}: допускаются латиница, цифры и дефис`);
    return null;
  }
  return name;
}

function parseWindow(
  value: unknown,
  field: string,
  errors: string[],
): AddonLaunchWindow | undefined {
  if (value === undefined || value === null) return undefined;

  const raw = asRecord(value);
  if (!raw) {
    errors.push(`${field}: нужен объект`);
    return undefined;
  }

  const window: AddonLaunchWindow = {};

  if (raw.name !== undefined) {
    const name = requireString(
      raw.name,
      LIMITS.windowName,
      `${field}.name`,
      errors,
    );
    if (name !== null) window.name = name;
  }

  for (const key of ['width', 'height'] as const) {
    if (raw[key] === undefined) continue;
    const size = raw[key];
    if (
      typeof size !== 'number' ||
      !Number.isInteger(size) ||
      size < 200 ||
      size > 4000
    ) {
      errors.push(`${field}.${key}: целое число от 200 до 4000`);
      continue;
    }
    window[key] = size;
  }

  return window;
}

function parseLaunch(
  value: unknown,
  field: string,
  errors: string[],
): AddonLaunch | null {
  const raw = asRecord(value);
  if (!raw) {
    errors.push(`${field}: нужен объект`);
    return null;
  }

  const port = raw.port;
  if (
    typeof port !== 'number' ||
    !Number.isInteger(port) ||
    port < 1 ||
    port > 65535
  ) {
    errors.push(`${field}.port: целое число от 1 до 65535`);
  }

  const launch: AddonLaunch = { port: typeof port === 'number' ? port : 0 };

  if (raw.protocol !== undefined) {
    if (
      typeof raw.protocol !== 'string' ||
      !ALLOWED_PROTOCOLS.includes(raw.protocol as NonNullable<AddonLaunch['protocol']>)
    ) {
      errors.push(
        `${field}.protocol: один из ${ALLOWED_PROTOCOLS.join(', ')}`,
      );
    } else {
      launch.protocol = raw.protocol as AddonLaunch['protocol'];
    }
  }

  if (raw.path !== undefined) {
    const path = requireString(raw.path, LIMITS.path, `${field}.path`, errors);
    if (path !== null) {
      if (!path.startsWith('/')) {
        errors.push(`${field}.path: должен начинаться с /`);
      } else {
        launch.path = path;
      }
    }
  }

  if (raw.query !== undefined) {
    if (!Array.isArray(raw.query)) {
      errors.push(`${field}.query: нужен массив`);
    } else {
      const query: Array<'name' | 'id'> = [];
      for (const key of raw.query) {
        if (
          typeof key !== 'string' ||
          !ALLOWED_QUERY_KEYS.includes(key as 'name' | 'id')
        ) {
          errors.push(
            `${field}.query: допустимы только ${ALLOWED_QUERY_KEYS.join(', ')}`,
          );
          continue;
        }
        if (!query.includes(key as 'name' | 'id')) {
          query.push(key as 'name' | 'id');
        }
      }
      launch.query = query;
    }
  }

  if (raw.label !== undefined) {
    const label = requireString(
      raw.label,
      LIMITS.label,
      `${field}.label`,
      errors,
    );
    if (label !== null) launch.label = label;
  }

  const window = parseWindow(raw.window, `${field}.window`, errors);
  if (window) launch.window = window;

  return launch;
}

function parseInvite(
  value: unknown,
  field: string,
  errors: string[],
): AddonInviteConfig | undefined {
  if (value === undefined || value === null) return undefined;

  const raw = asRecord(value);
  if (!raw) {
    errors.push(`${field}: нужен объект`);
    return undefined;
  }

  const title = requireString(raw.title, LIMITS.title, `${field}.title`, errors);
  const description = optionalString(
    raw.description,
    LIMITS.description,
    `${field}.description`,
    errors,
  );
  const launch = parseLaunch(raw.launch, `${field}.launch`, errors);

  if (title === null || launch === null) return undefined;

  const invite: AddonInviteConfig = { title, launch };
  if (description !== undefined) invite.description = description;
  return invite;
}

function parseCommand(
  value: unknown,
  index: number,
  errors: string[],
): AddonCommandManifest | null {
  const field = `slashCommands[${index}]`;
  const raw = asRecord(value);
  if (!raw) {
    errors.push(`${field}: нужен объект`);
    return null;
  }

  const name = parseName(raw.name, LIMITS.commandName, `${field}.name`, errors);
  const description = requireString(
    raw.description,
    LIMITS.commandDescription,
    `${field}.description`,
    errors,
  );
  const response = requireString(
    raw.response,
    LIMITS.response,
    `${field}.response`,
    errors,
  );

  let kind: AddonCommandKind = 'invite';
  if (raw.kind !== undefined) {
    if (
      typeof raw.kind !== 'string' ||
      !ALLOWED_KINDS.includes(raw.kind as AddonCommandKind)
    ) {
      errors.push(
        `${field}.kind: поддерживаются виды ${ALLOWED_KINDS.join(', ')}`,
      );
    } else {
      kind = raw.kind as AddonCommandKind;
    }
  }

  const invite = parseInvite(raw.invite, `${field}.invite`, errors);

  if (kind === 'invite' && !invite) {
    errors.push(`${field}.invite: обязателен для kind "invite"`);
  }

  if (name === null || description === null || response === null) return null;

  const command: AddonCommandManifest = {
    name,
    description,
    kind,
    response,
  };
  if (invite) command.invite = invite;
  return command;
}

function parsePermissions(value: unknown, errors: string[]): AddonPermission[] {
  if (value === undefined || value === null) return [];

  if (!Array.isArray(value)) {
    errors.push('permissions: нужен массив');
    return [];
  }

  const permissions: AddonPermission[] = [];
  for (const item of value) {
    if (
      typeof item !== 'string' ||
      !ALLOWED_PERMISSIONS.includes(item as AddonPermission)
    ) {
      errors.push(
        `permissions: допустимы только ${ALLOWED_PERMISSIONS.join(', ')}`,
      );
      continue;
    }
    if (!permissions.includes(item as AddonPermission)) {
      permissions.push(item as AddonPermission);
    }
  }
  return permissions;
}

/**
 * Разбирает и валидирует манифест аддона (addon.json).
 * Неизвестные ключи отбрасываются, ошибки собираются в список.
 */
export function parseAddonManifest(raw: unknown): ManifestParseResult {
  const errors: string[] = [];
  const data = asRecord(raw);

  if (!data) {
    return { ok: false, errors: ['манифест: нужен JSON-объект'] };
  }

  const id = parseName(data.id, LIMITS.id, 'id', errors);
  const name = requireString(data.name, LIMITS.name, 'name', errors);
  const icon = optionalString(data.icon, LIMITS.icon, 'icon', errors);
  const version = optionalString(data.version, LIMITS.version, 'version', errors);
  const description = optionalString(
    data.description,
    LIMITS.description,
    'description',
    errors,
  );
  const permissions = parsePermissions(data.permissions, errors);

  const slashCommands: AddonCommandManifest[] = [];
  if (data.slashCommands !== undefined) {
    if (!Array.isArray(data.slashCommands)) {
      errors.push('slashCommands: нужен массив');
    } else {
      const seen = new Set<string>();
      data.slashCommands.forEach((item, index) => {
        const command = parseCommand(item, index, errors);
        if (!command) return;
        if (seen.has(command.name)) {
          errors.push(
            `slashCommands[${index}].name: команда /${command.name} уже объявлена`,
          );
          return;
        }
        seen.add(command.name);
        slashCommands.push(command);
      });
    }
  }

  let dev: AddonManifest['dev'];
  if (data.dev !== undefined) {
    const rawDev = asRecord(data.dev);
    if (!rawDev) {
      errors.push('dev: нужен объект');
    } else {
      const directory = requireString(
        rawDev.directory,
        LIMITS.path,
        'dev.directory',
        errors,
      );
      const script = requireString(
        rawDev.script,
        LIMITS.commandName,
        'dev.script',
        errors,
      );
      if (directory !== null && script !== null) dev = { directory, script };
    }
  }

  const entry = optionalString(data.entry, LIMITS.entry, 'entry', errors);

  if (id === null || name === null) {
    return { ok: false, errors };
  }

  const manifest: AddonManifest = {
    id,
    name,
    permissions,
    slashCommands,
  };
  if (icon !== undefined) manifest.icon = icon;
  if (version !== undefined) manifest.version = version;
  if (description !== undefined) manifest.description = description;
  if (dev) manifest.dev = dev;
  if (entry !== undefined) manifest.entry = entry;

  return errors.length > 0
    ? { ok: false, errors }
    : { ok: true, manifest };
}
