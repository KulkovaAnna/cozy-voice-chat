import { afterEach, describe, expect, it } from 'vitest';
import express from 'express';
import request from 'supertest';
import * as fs from 'fs';
import * as os from 'os';
import * as path from 'path';

import AddonRegistry from '../../src/app/modules/addons/addon-registry.service';
import AddonRegistryRoutes from '../../src/app/modules/addons/addon-registry.routes';

const DEMO_MANIFEST = {
  id: 'demo',
  name: 'Демо',
  icon: '🎈',
  version: '1.0.0',
  description: 'Тестовый аддон',
  permissions: ['lobby:read'],
  slashCommands: [
    {
      name: 'demo',
      description: 'Запустить демо для всех в лобби',
      response: 'Демо запущено',
      invite: {
        title: '{{from}} запустил демо',
        launch: { port: 4190, label: 'Открыть' },
      },
    },
  ],
};

let tempDirs: string[] = [];

function createAppWithAddons(): express.Express {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cvc-addon-route-'));
  tempDirs.push(dir);
  fs.writeFileSync(
    path.join(dir, 'addon.json'),
    JSON.stringify(DEMO_MANIFEST),
    'utf8',
  );

  const registry = new AddonRegistry([dir]);
  registry.loadAll();

  const app = express();
  app.use(
    AddonRegistryRoutes.BASE_URL,
    new AddonRegistryRoutes(registry).getRouter(),
  );
  return app;
}

afterEach(() => {
  for (const dir of tempDirs) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
  tempDirs = [];
});

describe('AddonRegistryRoutes (integration)', () => {
  describe('GET /addons', () => {
    it('should return loaded addons with commands', async () => {
      const res = await request(createAppWithAddons()).get('/addons');

      expect(res.status).toBe(200);
      expect(res.body.addons).toEqual([
        {
          id: 'demo',
          name: 'Демо',
          icon: '🎈',
          version: '1.0.0',
          description: 'Тестовый аддон',
          permissions: ['lobby:read'],
          slashCommands: [
            {
              name: 'demo',
              description: 'Запустить демо для всех в лобби',
              kind: 'invite',
            },
          ],
        },
      ]);
    });
  });
});
