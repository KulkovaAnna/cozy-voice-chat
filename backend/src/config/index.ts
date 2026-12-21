import * as path from 'path';
import * as dotenv from 'dotenv';

dotenv.config({ path: path.join(__dirname, '../../.env') });

const toInt = (value: string | undefined): number | undefined =>
  value !== undefined ? parseInt(value, 10) : undefined;

/**
 * Корень репозитория (папка cozy-voice-chat): из него разрешаются
 * относительные пути ADDONS_DIRS (`addons` → <репозиторий>/addons).
 * Путь одинаков в src (dev) и dist.
 */
const REPO_ROOT = path.resolve(__dirname, '../../..');

/** Каталоги аддонов через запятую; относительные пути — от корня репозитория */
const parseAddonDirs = (value: string | undefined): string[] => {
  const raw = value ?? 'addons';
  return raw
    .split(',')
    .map((dir) => dir.trim())
    .filter((dir) => dir.length > 0)
    .map((dir) => path.resolve(REPO_ROOT, dir));
};

export interface AppConfig {
  server: {
    port: number;
    environment: string;
    host: string;
  };
  security: {
    allowedOrigins: Array<string | RegExp>;
    requireAuth: boolean;
    authToken: string;
    maxConnectionsPerIP: number;
    rateLimitWindowMs: number;
    rateLimitMaxRequests: number;
  };
  websocket: {
    maxMessageSize: number;
    heartbeatInterval: number;
    maxClients: number;
  };
  calls: {
    /** Максимум участников групповой комнаты (mesh WebRTC) */
    maxMembers: number;
    /** Максимум одновременных групповых комнат */
    maxRooms: number;
  };
  addons: {
    /** Каталоги с аддонами (addon.json); пути уже абсолютные */
    dirs: string[];
  };
}

const config: AppConfig = {
  server: {
    port: toInt(process.env.PORT) ?? 8080,
    environment: process.env.NODE_ENV || 'development',
    host: process.env.HOST || '0.0.0.0',
  },

  security: {
    allowedOrigins: process.env.ALLOWED_ORIGINS
      ? process.env.ALLOWED_ORIGINS.split(',')
      : [
          'http://localhost:*',
          'http://192.168.*',
          'https://192.168.*',
          // VPN поверх интернета: Radmin VPN выдаёт адреса 26.x.x.x,
          // Hamachi — 25.x.x.x. Для клиентов это обычная локальная сеть.
          'http://26.*',
          'https://26.*',
          'http://25.*',
          'https://25.*',
        ],

    requireAuth: process.env.REQUIRE_AUTH === 'true',
    authToken: process.env.AUTH_TOKEN || 'local_default_token',

    maxConnectionsPerIP: toInt(process.env.MAX_CONNECTIONS_PER_IP) ?? 5,
    rateLimitWindowMs: toInt(process.env.RATE_LIMIT_WINDOW_MS) ?? 60000,
    rateLimitMaxRequests: toInt(process.env.RATE_LIMIT_MAX_REQUESTS) ?? 100,
  },

  websocket: {
    maxMessageSize: toInt(process.env.MAX_MESSAGE_SIZE) ?? 16384,
    heartbeatInterval: toInt(process.env.HEARTBEAT_INTERVAL) ?? 30000,
    maxClients: toInt(process.env.MAX_CLIENTS) ?? 100,
  },

  calls: {
    maxMembers: toInt(process.env.MAX_CALL_MEMBERS) ?? 6,
    maxRooms: toInt(process.env.MAX_ROOMS) ?? 20,
  },

  addons: {
    dirs: parseAddonDirs(process.env.ADDONS_DIRS),
  },
};

// Validate local network IP patterns
config.security.allowedOrigins = config.security.allowedOrigins.map(
  (origin: string | RegExp) => {
    if (typeof origin === 'string' && origin.includes('*')) {
      return new RegExp(
        '^' + origin.replace(/\./g, '\\.').replace(/\*/g, '.*') + '$',
      );
    }
    return origin;
  },
);

export default config;
