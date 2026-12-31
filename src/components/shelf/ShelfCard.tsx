"use client";

import Link from "next/link";
import { memo, useRef } from "react";
import { GameMedia } from "@/components/arcade/GameMedia";
import { BlobImage } from "@/components/BlobImage";
import { Icon } from "@/components/Icon";
import { Heart } from "@/components/ui/Heart";
import { HoldButton } from "@/components/ui/HoldButton";
import { closeMenu, PopMenu, type PopMenuHandle } from "@/components/ui/PopMenu";
import { getSystem } from "@/config/systems.config";
import { updateGame, type ShelfGame } from "@/lib/client/shelf";
import { playHref, useIntake } from "./IntakeProvider";

function Remove({ game }: { game: ShelfGame }) {
  const { remove } = useIntake();
  return (
    <HoldButton label="Hold to remove" className="rk8-btn-ghost rk8-btn-danger mb-1 mt-2 w-full" onHold={() => remove(game, false)} />
  );
}

const SMALL_KEY = "-mt-2 grid h-11 w-9 shrink-0 place-items-center";

/** one of the player's own games, standing on the shelf */
export const ShelfCard = memo(function ShelfCard({
  game, onSettings,
}: {
  game: ShelfGame; onSettings: (game: ShelfGame) => void;
}) {
  const menu = useRef<PopMenuHandle>(null);
  const system = game.systemId ? getSystem(game.systemId) : undefined;
  const machine = system?.name.split(" / ")[0];
  const media = (
    <GameMedia systemId={game.systemId} title={game.title}>
      {game.cover && (
        <BlobImage blob={game.cover} alt="" className="h-full w-full object-cover" pixelated={!game.coverChosen} />
      )}
    </GameMedia>
  );
  return (
    <div
      onContextMenu={(e) => {
        e.preventDefault();
        menu.current?.open();
      }}
    >
      <div className="rk8-stand">
        {system ? (
          <Link href={playHref(game.id)} className="block" aria-label={`Play ${game.title}`}>
            {media}
          </Link>
        ) : (
          <button type="button" className="block w-full" onClick={() => onSettings(game)} aria-label={`Choose a machine for ${game.title}`}>
            {media}
          </button>
        )}
      </div>
      <div className="flex items-start pr-2 pt-4">
        <div className="min-w-0 flex-1">
          <p className="line-clamp-2 text-balance font-semibold leading-snug">{game.title}</p>
          <p className={`mt-0.5 truncate text-sm ${system ? "text-dim" : "text-coin"}`}>
            {machine ?? "Which machine?"}
            {game.temporary && ", this visit only"}
          </p>
        </div>
        <Heart
          on={!!game.favorite} label={`Favourite: ${game.title}`} className={SMALL_KEY}
          onChange={(favorite) => void updateGame(game.id, { favorite })}
        />
        <PopMenu label={`More for ${game.title}`} handle={menu} className={`${SMALL_KEY} text-dim hover:text-white`}>
          {system && (
            <Link href={playHref(game.id)} className="rk8-menu-item">
              <Icon name="play" size={20} /> Play
            </Link>
          )}
          <button
            type="button" className="rk8-menu-item"
            onClick={(e) => {
              closeMenu(e.currentTarget);
              onSettings(game);
            }}
          >
            <Icon name="sliders" size={20} /> {system ? "Settings" : "Choose its machine"}
          </button>
          {system && (
            <Link href={`/machine/${system.id}`} className="rk8-menu-item">
              <Icon name="cartridge" size={20} /> <span className="truncate">All for {machine}</span>
            </Link>
          )}
          <Remove game={game} />
          <p className="px-3 pb-1.5 pt-2 text-sm text-dim">Saves and your own file are kept.</p>
        </PopMenu>
      </div>
    </div>
  );
});
