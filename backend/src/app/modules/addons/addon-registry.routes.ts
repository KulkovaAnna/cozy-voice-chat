import express, { type Router } from 'express';

import type AddonRegistry from './addon-registry.service';
import type { AddonDescriptor } from './addon.types';

/** Публичное описание аддона для GET /addons */
function describeAddon({ manifest }: AddonDescriptor) {
  return {
    id: manifest.id,
    name: manifest.name,
    icon: manifest.icon ?? null,
    version: manifest.version ?? null,
    description: manifest.description ?? null,
    permissions: manifest.permissions,
    slashCommands: manifest.slashCommands.map((command) => ({
      name: command.name,
      description: command.description,
      kind: command.kind,
    })),
  };
}

/**
 * HTTP-маршруты аддонов: GET /addons — список загруженных аддонов
 * (используется фронтендом и для диагностики).
 */
export default class AddonRegistryRoutes {
  static BASE_URL = '/addons';

  private router: Router;

  constructor(registry: AddonRegistry) {
    this.router = express.Router();
    this.setupRoutes(registry);
  }

  private setupRoutes(registry: AddonRegistry): void {
    this.router.get('/', (_req, res) => {
      res.json({ addons: registry.list().map(describeAddon) });
    });
  }

  getRouter(): Router {
    return this.router;
  }
}
