/**
 * Побочное действие, которое SignalingServer выполняет после команды.
 * Сейчас одно: рассылка приглашения аддона всему лобби. Новые виды
 * (например, проксирование в сервис аддона) добавляются сюда и в
 * диспетчер действий signaling-сервера.
 */
export type SlashCommandAction = {
  type: 'addon-invite';
  /** Идентификатор аддона из манифеста */
  addonId: string;
  /** Команда аддона, чьё приглашение нужно разослать */
  command: string;
};

/** Результат выполнения слэш-команды */
export interface SlashCommandResult {
  /** Текст ответа (поддерживаются <br> для переноса строк) */
  text: string;
  /** Побочные действия (рассылки и т. п.) — выполняются после ответа */
  actions?: SlashCommandAction[];
}

/** Сообщает о ходе выполнения команды (показывается только инициатору) */
export type CommandProgressReporter = (text: string) => void;

/** Обработчик слэш-команды */
export type CommandHandler = (
  args: string,
  senderId: string,
  callId: string,
  report: CommandProgressReporter,
) => SlashCommandResult | Promise<SlashCommandResult>;

/** Описание зарегистрированной команды */
export interface SlashCommand {
  /** Название команды без слэша (например, 'help') */
  name: string;
  /** Краткое описание команды */
  description: string;
  /** Обработчик команды */
  handler: CommandHandler;
}

export interface PaginatedResult<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
}
