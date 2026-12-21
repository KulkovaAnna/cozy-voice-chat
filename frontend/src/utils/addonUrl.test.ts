import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@cvc/api/config", () => ({
  getBackendHost: () => "10.0.0.5",
}));

import type { AddonLaunch } from "@cvc/types";

import { resolveAddonUrl } from "./addonUrl";

const addonLaunch: AddonLaunch = {
  port: 4190,
  protocol: "inherit",
  path: "/",
  query: ["name", "id"],
};

describe("addonUrl", () => {
  beforeEach(() => {
    vi.stubEnv("VITE_SSL", "true");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("собирает адрес из хоста страницы и порта манифеста", () => {
    expect(resolveAddonUrl(addonLaunch)).toBe("https://10.0.0.5:4190/");
  });

  it("добавляет имя и id игрока в query-параметры", () => {
    expect(resolveAddonUrl(addonLaunch, { name: "Иван", id: "user-1" })).toBe(
      "https://10.0.0.5:4190/?name=%D0%98%D0%B2%D0%B0%D0%BD&id=user-1",
    );
  });

  it("не добавляет query-параметры, которых нет в launch.query", () => {
    expect(
      resolveAddonUrl({ port: 4190 }, { name: "Иван", id: "user-1" }),
    ).toBe("https://10.0.0.5:4190/");
  });

  it("пропускает пустые значения параметров", () => {
    expect(resolveAddonUrl(addonLaunch, { name: "", id: null })).toBe(
      "https://10.0.0.5:4190/",
    );
  });

  it("использует протокол приложения, когда launch.protocol = inherit", () => {
    vi.stubEnv("VITE_SSL", "false");
    expect(resolveAddonUrl(addonLaunch)).toBe("http://10.0.0.5:4190/");
  });

  it("учитывает явный протокол из манифеста", () => {
    vi.stubEnv("VITE_SSL", "false");
    expect(resolveAddonUrl({ port: 4190, protocol: "https" })).toBe(
      "https://10.0.0.5:4190/",
    );

    vi.stubEnv("VITE_SSL", "true");
    expect(resolveAddonUrl({ port: 4190, protocol: "http" })).toBe(
      "http://10.0.0.5:4190/",
    );
  });

  it("поддерживает нестандартный путь", () => {
    expect(
      resolveAddonUrl(
        { port: 4190, path: "/play", query: ["id"] },
        { id: "user-1" },
      ),
    ).toBe("https://10.0.0.5:4190/play?id=user-1");
  });
});
