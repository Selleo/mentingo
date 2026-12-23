import {
  Maximize,
  Minimize,
  Pause,
  PictureInPicture,
  PictureInPicture2,
  Play,
  RotateCcw,
  Volume1,
  Volume2,
  VolumeX,
} from "lucide-react";
import { createPortal } from "react-dom";

import type Player from "video.js/dist/types/player";

// Video.js owns the buttons, their accessible names, keyboard handlers and state classes.
export function ToolbarIcons({ player }: { player: Player }) {
  const toolbar = player.el().querySelector(".vjs-control-bar");
  if (!toolbar) return null;
  const icons = [
    [
      "play",
      <>
        <Play fill="currentColor" />
        <Pause fill="currentColor" />
        <RotateCcw />
      </>,
    ],
    [
      "mute",
      <>
        <Volume2 />
        <Volume1 />
        <VolumeX />
      </>,
    ],
    [
      "picture-in-picture",
      <>
        <PictureInPicture2 />
        <PictureInPicture />
      </>,
    ],
    [
      "fullscreen",
      <>
        <Maximize />
        <Minimize />
      </>,
    ],
  ] as const;
  return icons.map(([name, glyphs]) => {
    const button = toolbar.querySelector(`.vjs-${name}-control`);
    return button
      ? createPortal(
          <span className="mentingo-toolbar-icon" aria-hidden>
            {glyphs}
          </span>,
          button,
          name,
        )
      : null;
  });
}
