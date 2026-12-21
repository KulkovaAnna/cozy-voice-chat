import { getBackendHost } from "@cvc/api/config";
import type { AddonLaunch } from "@cvc/types";

export type AddonUrlParams = {
  name?: string | null;
  id?: string | null;
};

const DEFAULT_PATH = "/";

/** Протокол: явный из манифеста или как у самого приложения (VITE_SSL) */
function resolveProtocol(launch: AddonLaunch): string {
  if (launch.protocol === "http") return "http";
  if (launch.protocol === "https") return "https";
  return import.meta.env.VITE_SSL === "true" ? "https" : "http";
}

/**
 * Ссылка на UI аддона: хост берётся из адреса страницы (как у backend и
 * PeerJS, поэтому один билд работает и в LAN, и через VPN), а порт, путь и
 * query-параметры — из манифеста аддона (приходят в приглашении).
 */
export function resolveAddonUrl(
  launch: AddonLaunch,
  params: AddonUrlParams = {},
): string {
  const protocol = resolveProtocol(launch);
  const origin = `${protocol}://${getBackendHost()}:${launch.port}`;

  const query = new URLSearchParams();
  for (const key of launch.query ?? []) {
    const value = params[key];
    if (value) query.set(key, value);
  }

  const search = query.toString();
  const path = launch.path ?? DEFAULT_PATH;
  const base = `${origin}${path.startsWith("/") ? path : `/${path}`}`;

  return search ? `${base}?${search}` : base;
}
