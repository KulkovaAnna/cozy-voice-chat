/**
 * Виды слэш-команд аддона.
 * Сейчас поддерживается только «invite» — команда рассылает приглашение в
 * лобби и открывает UI аддона в отдельном окне. Новые виды (например,
 * проксирование команды в сервис аддона) добавляются сюда и в диспетчер
 * действий SignalingServer.
 */
export type AddonCommandKind = 'invite';

/** Параметры окна, в котором клиент открывает UI аддона */
export interface AddonLaunchWindow {
  name?: string;
  width?: number;
  height?: number;
}

/** Как клиенту открыть UI аддона (порт и путь — из манифеста) */
export interface AddonLaunch {
  port: number;
  protocol?: 'inherit' | 'http' | 'https';
  path?: string;
  /** Какие данные игрока подставить в query-параметры */
  query?: Array<'name' | 'id'>;
  /** Подпись кнопки запуска */
  label?: string;
  window?: AddonLaunchWindow;
}

/** Приглашение, которое аддон рассылает всему лобби */
export interface AddonInviteConfig {
  /** Заголовок; {{from}} заменяется на имя отправителя */
  title: string;
  description?: string;
  launch: AddonLaunch;
}

/** Команда, объявленная в манифесте аддона */
export interface AddonCommandManifest {
  name: string;
  description: string;
  kind: AddonCommandKind;
  /** Текст ответа инициатору команды */
  response: string;
  /** Приглашение для kind: "invite" */
  invite?: AddonInviteConfig;
}

/** Права аддона (задел под будущие код-плагины; сейчас только валидируются) */
export type AddonPermission = 'lobby:read' | 'call:read' | 'lobby:broadcast';

/** Манифест аддона (addon.json) */
export interface AddonManifest {
  id: string;
  name: string;
  icon?: string;
  version?: string;
  description?: string;
  permissions: AddonPermission[];
  slashCommands: AddonCommandManifest[];
  /** Как запускать сервис аддона в dev-режиме (start-dev.ps1) */
  dev?: {
    /** Каталог сервиса относительно папки с манифестом */
    directory: string;
    /** npm-скрипт запуска */
    script: string;
  };
  /** Задел под код-плагины: в текущей версии только валидируется */
  entry?: string;
}

/** Загруженный аддон: манифест и каталог, из которого он прочитан */
export interface AddonDescriptor {
  manifest: AddonManifest;
  directory: string;
}

/** Payload рассылки all::lobby::addon-invite */
export interface AddonInvitePayload {
  addonId: string;
  icon: string | null;
  /** Заголовок с уже подставленным именем отправителя */
  title: string;
  description: string | null;
  launch: AddonLaunch;
  from: {
    id: string;
    name: string | null;
  };
  timestamp: string;
}
