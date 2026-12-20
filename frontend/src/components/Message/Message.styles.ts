import type { Theme } from "@cvc/theme";
import { keyframes } from "@emotion/react";
import styled from "@emotion/styled";
import { FileInfo } from "../FileInfo";

type AnglePosition = "left" | "right";

type AngleProps = { $anglePosition: AnglePosition };

type SystemProps = { $isSystem?: boolean };

export const Container = styled.div<AngleProps>`
  display: flex;
  gap: 4px;
  max-width: 100%;
  min-width: 0;
  flex-direction: ${({ $anglePosition }) => ($anglePosition === "right" ? "row-reverse" : "row")};
`;

export const MessageBody = styled.div<AngleProps>`
  display: flex;
  flex-direction: column;
  gap: 4px;
  max-width: 100%;
  min-width: 0;
  align-items: ${({ $anglePosition }) => ($anglePosition === "right" ? "flex-end" : "flex-start")};
`;

export const Name = styled.span<SystemProps>`
  font-size: 12px;
  color: ${({ theme, $isSystem }) => ($isSystem ? theme.colors.primary.main : theme.colors.text.secondary)};
`;

export const MessageBubble = styled.div<AngleProps & SystemProps>(
  ({ $anglePosition, theme, $isSystem }) => `
  background-color: ${theme.colors.background.card};
  padding: 8px;
  font-size: 14px;
  max-width: 100%;
  min-width: 0;
  border-radius: ${$anglePosition === "left" ? 0 : "8px"} ${$anglePosition === "right" ? 0 : "8px"} 8px 8px;
  word-wrap: anywhere;

  * {
    word-wrap: anywhere;
  }
    ${$isSystem ? `border: 1px solid ${theme.colors.primary.main}` : ""}
`,
);

/** Строка бабла с кнопкой копирования: слот под иконку присутствует всегда */
export const BubbleRow = styled.div<AngleProps>`
  display: flex;
  align-items: center;
  gap: 4px;
  max-width: 100%;
  min-width: 0;
  flex-direction: ${({ $anglePosition }) => ($anglePosition === "right" ? "row-reverse" : "row")};
`;

type CopiedProps = { $copied: boolean };

/** Слот кнопки копирования: место зарезервировано всегда, скрывается только прозрачностью */
export const CopyWrapper = styled.div<CopiedProps>`
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
  width: 24px;
  height: 24px;
  opacity: ${({ $copied }) => ($copied ? 1 : 0)};
  transform: scale(${({ $copied }) => ($copied ? 1 : 0.8)});
  pointer-events: ${({ $copied }) => ($copied ? "auto" : "none")};
  transition:
    opacity ${({ theme }) => theme.transitions.fast} ease,
    transform ${({ theme }) => theme.transitions.fast} ease;

  ${Container}:hover & {
    opacity: 1;
    transform: scale(1);
    pointer-events: auto;
  }
`;

/** Кнопка копирования текста сообщения */
export const CopyButton = styled.button<CopiedProps>`
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  padding: 0;
  border: none;
  border-radius: ${({ theme }) => theme.borderRadius.circle};
  background-color: transparent;
  font-family: inherit;
  color: ${({ theme, $copied }) =>
    $copied ? theme.colors.status.success : theme.colors.text.secondary};
  cursor: ${({ $copied }) => ($copied ? "default" : "pointer")};
  transition: color ${({ theme }) => theme.transitions.fast} ease;

  svg {
    width: 16px;
    height: 16px;
  }

  &:hover {
    color: ${({ theme, $copied }) =>
      $copied ? theme.colors.status.success : theme.colors.text.primary};
  }

  &:focus-visible {
    outline: 2px solid ${({ theme }) => theme.colors.primary.main};
    outline-offset: 1px;
  }
`;

/** Слой иконки: обе иконки лежат стопкой и плавно сменяют друг друга */
export const IconLayer = styled.span<{ $visible: boolean }>`
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  opacity: ${({ $visible }) => ($visible ? 1 : 0)};
  transform: scale(${({ $visible }) => ($visible ? 1 : 0.5)});
  transition:
    opacity ${({ theme }) => theme.transitions.fast} ease,
    transform ${({ theme }) => theme.transitions.fast} ease;
`;

const checkPop = keyframes`
  0% {
    transform: scale(0.4);
  }
  60% {
    transform: scale(1.15);
  }
  100% {
    transform: scale(1);
  }
`;

/** Слой галочки: при появлении короткая анимация «pop» */
export const CheckLayer = styled(IconLayer)`
  animation-name: ${({ $visible }) => ($visible ? checkPop : "none")};
  animation-duration: 200ms;
  animation-timing-function: ease-out;
`;

/** Подсказка над кнопкой копирования */
export const Tooltip = styled.span<AngleProps & CopiedProps>`
  position: absolute;
  bottom: calc(100% + 4px);
  ${({ $anglePosition }) => ($anglePosition === "right" ? "left: 0;" : "right: 0;")}
  z-index: ${({ theme }) => theme.zIndex.tooltip};
  padding: 2px 6px;
  border-radius: ${({ theme }) => theme.borderRadius.small};
  background-color: ${({ theme }) => theme.colors.text.primary};
  color: ${({ theme }) => theme.colors.background.paper};
  font-size: ${({ theme }) => theme.typography.fontSize.xs};
  line-height: 1.2;
  white-space: nowrap;
  pointer-events: none;
  opacity: ${({ $copied }) => ($copied ? 1 : 0)};
  transform: translateY(${({ $copied }) => ($copied ? "0" : "4px")});
  transition:
    opacity ${({ theme }) => theme.transitions.fast} ease,
    transform ${({ theme }) => theme.transitions.fast} ease;

  ${CopyButton}:hover & {
    opacity: 1;
    transform: translateY(0);
  }
`;

export const StyledFileInfo = styled(FileInfo)`
  width: calc(100% - ${({ theme }) => theme.spacing.layout.small});
  * a {
    cursor: pointer;
  }
`;

/** Блок вложений под текстом сообщения */
export const Attachments = styled.div`
  display: flex;
  flex-direction: column;
  gap: 4px;
  margin-top: 4px;
`;

/** Общее оформление кликабельной картинки: кнопка, чтобы работали Enter/Space */
const imageButtonStyles = (theme: Theme) => ({
  display: "block",
  padding: 0,
  border: "none",
  borderRadius: theme.borderRadius.small,
  overflow: "hidden",
  background: "none",
  cursor: "zoom-in",
  "&:focus-visible": {
    outline: `2px solid ${theme.colors.primary.main}`,
    outlineOffset: 2,
  },
});

/** Сетка миниатюр: до трёх квадратов в ряд, лишние переносятся на новую строку */
export const ImageGrid = styled.div<{ $columns: number }>(
  ({ theme, $columns }) => ({
    display: "grid",
    gridTemplateColumns: `repeat(${$columns}, 72px)`,
    gap: 4,
    justifyContent: "flex-start",

    [`@media screen and (max-width: ${theme.breakpoints.mobile})`]: {
      gridTemplateColumns: `repeat(${$columns}, 64px)`,
    },
  }),
);

/** Квадратная миниатюра в сетке */
export const ThumbButton = styled.button(({ theme }) => ({
  ...imageButtonStyles(theme),
  width: 72,
  height: 72,

  [`@media screen and (max-width: ${theme.breakpoints.mobile})`]: {
    width: 64,
    height: 64,
  },
}));

/** Единственная картинка в сообщении — превью привычного размера */
export const PreviewButton = styled.button(({ theme }) => ({
  ...imageButtonStyles(theme),
  width: "fit-content",
  maxWidth: "100%",
}));

export const ThumbImage = styled.img({
  display: "block",
  width: "100%",
  height: "100%",
  objectFit: "cover",
});

export const PreviewImage = styled.img({
  display: "block",
  maxWidth: "100%",
  maxHeight: 200,
  objectFit: "cover",
  userSelect: "none",
});

/** Видео проигрывается прямо в сообщении, как обычное вложение */
export const VideoPlayer = styled.video(({ theme }) => ({
  display: "block",
  maxWidth: "100%",
  maxHeight: 240,
  borderRadius: theme.borderRadius.small,
  backgroundColor: "#000",
}));

/** Аудио занимает ширину пузыря, но не растягивается больше стандартного плеера */
export const AudioPlayer = styled.audio(({ theme }) => ({
  display: "block",
  width: 300,
  maxWidth: "100%",
  borderRadius: theme.borderRadius.small,
}));
