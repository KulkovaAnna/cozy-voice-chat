import express from 'express';
import * as http from 'http';
import cors from 'cors';
import helmet from 'helmet';
import * as path from 'path';
import * as fs from 'fs';

import config from './config';
import SignalingServer from './signaling-v2/SignalingServer';
import { SlashCommandRegistry } from './signaling-v2/SlashCommands';
import AuthMiddleware from './security/AuthMiddleware';
import Helpers from './utils/helpers';
import FileManagerRoutes from './app/modules/file-manager/file-manager.routes';
import FileManagerService from './app/modules/file-manager/file-manager.service';
import FileManagerController from './app/modules/file-manager/file-manager.controller';
import musicPlayerService from './app/modules/music-player/music-player.service';
import MusicPlayerRoutes from './app/modules/music-player/music-player.routes';
import AddonRegistry from './app/modules/addons/addon-registry.service';
import AddonRegistryRoutes from './app/modules/addons/addon-registry.routes';
import LobbyManager from './signaling-v2/LobbyManager';
import CallManager from './signaling-v2/CallManager';

export class VoiceChatServer {
  protected app: express.Express;
  protected server: http.Server;
  protected lobbyManager: LobbyManager;
  protected callManager: CallManager;
  protected fileManagerService: FileManagerService;
  protected fileManagerController: FileManagerController;
  protected fileManagerRoutes: FileManagerRoutes;
  protected musicPlayerService: typeof musicPlayerService;
  protected musicPlayerRoutes: MusicPlayerRoutes;
  protected signalingServer: SignalingServer;
  protected slashCommands: SlashCommandRegistry;
  protected addonRegistry: AddonRegistry;
  protected addonRegistryRoutes: AddonRegistryRoutes;

  constructor() {
    this.app = express();
    this.setupMiddleware();

    this.server = this.setupServer();
    this.lobbyManager = new LobbyManager();
    this.callManager = new CallManager(
      config.calls.maxMembers,
      config.calls.maxRooms,
    );
    this.fileManagerService = new FileManagerService(
      this.callManager,
      this.lobbyManager,
    );
    this.fileManagerController = new FileManagerController(
      this.fileManagerService,
    );
    this.fileManagerRoutes = new FileManagerRoutes(this.fileManagerController);
    this.musicPlayerService = musicPlayerService;
    this.musicPlayerRoutes = new MusicPlayerRoutes();
    this.slashCommands = new SlashCommandRegistry();
    this.addonRegistry = new AddonRegistry(config.addons.dirs);
    this.addonRegistry.loadAll();
    this.addonRegistry.registerCommandsInto(this.slashCommands);
    this.addonRegistryRoutes = new AddonRegistryRoutes(this.addonRegistry);
    this.signalingServer = new SignalingServer(
      this.server,
      this.lobbyManager,
      this.callManager,
      this.fileManagerService,
    );
    this.signalingServer.setSlashCommands(this.slashCommands);
    this.signalingServer.setAddons(this.addonRegistry);

    this.setupRoutes();
    this.start();
  }

  protected setupMiddleware(): void {
    // Security headers
    this.app.use(
      helmet({
        contentSecurityPolicy: false,
        crossOriginResourcePolicy: { policy: 'cross-origin' },
      }),
    );

    // CORS для локальной сети
    this.app.use(
      cors({
        origin: (origin, callback) => {
          if (
            !origin ||
            AuthMiddleware.validateOrigin({ headers: { origin } })
          ) {
            callback(null, true);
          } else {
            callback(new Error('Not allowed by CORS'));
          }
        },
        credentials: true,
        allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With'],
        methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      }),
    );

    // Статические файлы
    this.app.use(express.static(path.join(__dirname, '../public')));
  }

  protected setupServer(): http.Server {
    return http.createServer(this.app);
  }

  protected setupRoutes(): void {
    // Главная страница с инструкцией
    this.app.get('/', (_req, res) => {
      const template = fs.readFileSync(
        path.join(__dirname, '../public/index.html'),
        'utf8',
      );

      const ips = Helpers.getLocalIP();
      const rendered = template.replace('<%= ips %>', JSON.stringify(ips));

      res.send(rendered);
    });

    // Статистика сервера
    this.app.get('/stats', (req, res) => {
      if (!AuthMiddleware.authenticate(req)) {
        res.status(401).json({ error: 'Unauthorized' });
        return;
      }

      res.json(this.signalingServer.getStats());
    });

    // Проверка здоровья
    this.app.get('/health', (req, res) => {
      res.json({
        status: 'ok',
        uptime: process.uptime(),
        timestamp: new Date().toISOString(),
      });
    });

    // Поиск слэш-команд с пагинацией
    this.app.get('/slash-commands', (req, res) => {
      const q = typeof req.query.q === 'string' ? req.query.q : '';
      const page = Math.max(1, parseInt(String(req.query.page), 10) || 1);
      const limit = Math.min(
        50,
        Math.max(1, parseInt(String(req.query.limit), 10) || 10),
      );
      res.json(this.slashCommands.search(q, page, limit));
    });

    this.app.use(
      FileManagerRoutes.BASE_URL,
      this.fileManagerRoutes.getRouter(),
    );

    this.app.use(
      MusicPlayerRoutes.BASE_URL,
      this.musicPlayerRoutes.getRouter(),
    );

    this.app.use(
      AddonRegistryRoutes.BASE_URL,
      this.addonRegistryRoutes.getRouter(),
    );
  }

  protected getProtocol(): string {
    return 'http';
  }

  protected start(): void {
    this.server.listen(config.server.port, config.server.host, () => {
      const protocol = this.getProtocol();
      const wsProtocol = protocol === 'https' ? 'wss' : 'ws';
      console.log('='.repeat(50));
      console.log('Голосовой чат сервер запущен!');
      console.log('='.repeat(50));
      console.log(`Режим: ${config.server.environment}`);
      console.log(`Порт: ${config.server.port}`);
      console.log(`Хост: ${config.server.host}`);
      console.log('');
      console.log('Доступные адреса:');
      console.log(
        `  Локальный:  ${protocol}://localhost:${config.server.port}`,
      );
      Helpers.getLocalIP().forEach((ip) => {
        console.log(`  Сетевой:    ${protocol}://${ip}:${config.server.port}`);
      });
      console.log('');
      console.log('WebSocket:');
      Helpers.getLocalIP().forEach((ip) => {
        console.log(`  ${wsProtocol}://${ip}:${config.server.port}`);
      });
      console.log('');
      console.log(
        `Безопасность: ${config.security.requireAuth ? 'ВКЛЮЧЕНА' : 'ОТКЛЮЧЕНА'}`,
      );
      console.log(`Макс. подключений: ${config.websocket.maxClients}`);
      console.log('='.repeat(50));
    });
  }

  /** Graceful shutdown */
  stop(): void {
    console.info('Закрытие сервера...');
    this.signalingServer.shutdown();
    this.server.close(() => {
      console.info('HTTP-сервер закрыт');
      process.exit(0);
    });
  }
}

// Обработка ошибок
process.on('uncaughtException', (error) => {
  console.error('Необработанная ошибка:', error);
});

process.on('unhandledRejection', (reason) => {
  console.error('Необработанный промис:', reason);
});

// Запуск сервера
if (require.main === module) {
  const server = new VoiceChatServer();

  // Обработчики graceful shutdown
  process.on('SIGINT', () => {
    console.info('Получен SIGINT');
    server.stop();
  });
  process.on('SIGTERM', () => {
    console.info('Получен SIGTERM');
    server.stop();
  });
}

export default VoiceChatServer;
