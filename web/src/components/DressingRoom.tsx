import { use, useEffect } from "react";
import { readSharedLook, type GameKey } from "../core";
import { outfitStore, useCatalogPromise } from "../app/hooks";
import { Wardrobe } from "./Wardrobe";
import { OutfitPanel } from "./OutfitPanel";

/** One game's page: the wardrobe on one side, the outfit on the other. */
export function DressingRoom({ gameKey }: { gameKey: GameKey }) {
  const catalog = use(useCatalogPromise(gameKey));
  const store = outfitStore(gameKey);

  // Wear a look from a share link once, then tidy the URL.
  useEffect(() => {
    const look = readSharedLook(catalog.items, location.search);
    if (!look) return;
    store.replace(look.outfit);
    if (look.name) store.setName(look.name);
    history.replaceState(null, "", `${location.pathname}?game=${gameKey}`);
  }, [catalog, store, gameKey]);

  return (
    <div className="dressing-room">
      <Wardrobe gameKey={gameKey} catalog={catalog} />
      <OutfitPanel gameKey={gameKey} catalog={catalog} />
    </div>
  );
}
