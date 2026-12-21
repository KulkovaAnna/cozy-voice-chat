import { useEffect, useRef, type MouseEvent } from "react";

import { Button } from "@cvc/components";
import { useAuth, useChatNetwork } from "@cvc/providers";
import { resolveAddonUrl } from "@cvc/utils";

import * as Styles from "./AddonInvite.styles";

/** Иконка, если аддон не задал свою */
const DEFAULT_ICON = "🎮";
/** Описание, если аддон не задал своё */
const DEFAULT_DESCRIPTION =
  "Откроется в отдельном окне — звонок и чат останутся здесь.";
/** Подпись кнопки запуска по умолчанию */
const DEFAULT_LAUNCH_LABEL = "Открыть";
/** Параметры окна по умолчанию */
const DEFAULT_WINDOW_NAME = "cozy-addon";
const DEFAULT_WINDOW_WIDTH = 1200;
const DEFAULT_WINDOW_HEIGHT = 820;

/**
 * Модалка-приглашение от аддона: сервер рассылает all::lobby::addon-invite
 * всему лобби, когда кто-то выполняет команду аддона.
 * Заголовок и параметры запуска (порт, путь, query, окно) приходят из
 * манифеста аддона, поэтому модалка не знает ничего о конкретном аддоне.
 */
export function AddonInvite() {
  const { addonInvite, dismissAddonInvite } = useChatNetwork();
  const { user } = useAuth();
  const addonWindowRef = useRef<Window | null>(null);

  useEffect(() => {
    if (!addonInvite) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") dismissAddonInvite();
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [addonInvite, dismissAddonInvite]);

  if (!addonInvite) return null;

  const icon = addonInvite.icon ?? DEFAULT_ICON;
  const description = addonInvite.description ?? DEFAULT_DESCRIPTION;
  const launchLabel = addonInvite.launch.label ?? DEFAULT_LAUNCH_LABEL;

  const handleOpen = () => {
    const existing = addonWindowRef.current;
    if (existing && !existing.closed) {
      existing.focus();
      dismissAddonInvite();
      return;
    }

    const windowOptions = addonInvite.launch.window;
    const url = resolveAddonUrl(addonInvite.launch, {
      name: user.name,
      id: user.id,
    });
    const features = [
      "popup=yes",
      `width=${windowOptions?.width ?? DEFAULT_WINDOW_WIDTH}`,
      `height=${windowOptions?.height ?? DEFAULT_WINDOW_HEIGHT}`,
      "resizable=yes",
    ].join(",");

    const opened = window.open(
      url,
      windowOptions?.name ?? DEFAULT_WINDOW_NAME,
      features,
    );
    // Если браузер всё же заблокировал окно — открываем хотя бы в новой вкладке
    if (!opened) window.open(url, "_blank");

    addonWindowRef.current = opened;
    dismissAddonInvite();
  };

  const handleOverlayClick = (event: MouseEvent<HTMLDivElement>) => {
    if (event.target === event.currentTarget) dismissAddonInvite();
  };

  return (
    <Styles.Overlay role="presentation" onClick={handleOverlayClick}>
      <Styles.Dialog
        role="dialog"
        aria-modal="true"
        aria-label={`Приглашение: ${addonInvite.title}`}
      >
        <Styles.Title>
          {icon} {addonInvite.title}
        </Styles.Title>
        <Styles.Description>{description}</Styles.Description>
        <Styles.Buttons>
          <Button type="button" variant="primary" onClick={handleOpen}>
            {launchLabel}
          </Button>
          <Button type="button" onClick={dismissAddonInvite}>
            Позже
          </Button>
        </Styles.Buttons>
      </Styles.Dialog>
    </Styles.Overlay>
  );
}
