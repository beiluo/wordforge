import { keymap } from "nsh";
import type { GamePhase } from "../types";

export interface GameKeyBinderProps {
  phase: () => GamePhase;
  onChar: (ch: string) => void;
  onCycleBilingual: () => void;
  onPeekHint: () => void;
  onNextUnit: () => void;
  onRetryUnit: () => void;
  onOpenWordbooks: () => void;
}

function tryBind(
  keystroke: string,
  handler: () => void,
  options: { when?: "always" | "notEditing"; overFocused?: boolean | "pointer"; repeat?: boolean }
) {
  try {
    keymap.bind(keystroke, handler, options);
  } catch (err) {
    console.warn(`Keybind skipped (${keystroke}):`, err);
  }
}

export function GameKeyBinder(props: GameKeyBinderProps) {
  const opts = { when: "notEditing" as const, overFocused: true as const, repeat: false };

  const letters = "abcdefghijklmnopqrstuvwxyz";
  for (let i = 0; i < letters.length; i++) {
    const ch = letters[i];
    tryBind(
      ch,
      () => {
        if (props.phase() === "cleared" && ch === "r") {
          props.onRetryUnit();
          return;
        }
        props.onChar(ch);
      },
      opts
    );
    tryBind(
      `shift+${ch}`,
      () => {
        props.onChar(ch.toUpperCase());
      },
      opts
    );
  }

  for (let d = 0; d <= 9; d++) {
    const digit = String(d);
    tryBind(digit, () => props.onChar(digit), opts);
  }

  // Space is special: on Windows a click leaves the keyboard focus on the
  // button that was pressed, and a focused control takes Space for its own
  // press unless a binding asks for it with `overFocused: "pointer"`.
  // Keep the general `true` binding as a fallback for keyboard-focused
  // controls and bind the pointer variant last (the newest that may fire wins).
  const handleSpace = () => {
    if (props.phase() === "cleared") {
      props.onNextUnit();
      return;
    }
    props.onChar(" ");
  };
  tryBind("space", handleSpace, opts);
  tryBind("space", handleSpace, {
    when: "notEditing",
    overFocused: "pointer",
    repeat: false,
  });
  tryBind("minus", () => props.onChar("-"), opts);
  tryBind("'", () => props.onChar("'"), opts);
  tryBind(",", () => props.onChar(","), opts);
  tryBind(".", () => props.onChar("."), opts);
  tryBind("shift+/", () => props.onPeekHint(), opts);
  tryBind("tab", () => props.onCycleBilingual(), opts);

  tryBind(
    "enter",
    () => {
      if (props.phase() === "cleared") {
        props.onNextUnit();
      }
    },
    opts
  );

  tryBind(
    "backspace",
    () => {
      if (props.phase() === "cleared") {
        props.onOpenWordbooks();
      }
    },
    opts
  );

  return null;
}
