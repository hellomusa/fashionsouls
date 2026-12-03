import { use, useEffect, useState } from "react";
import { readSharedLook, type GameKey, type SlotId } from "../core";
import { outfitStore, useCatalogPromise } from "../app/hooks";
import { Wardrobe } from "./Wardrobe";
import { OutfitPanel } from "./OutfitPanel";

/** One game's page: the wardrobe on one side, the outfit on the other. */
export function DressingRoom({ gameKey }: { gameKey: GameKey }) {
  const catalog = use(useCatalogPromise(gameKey));
  const store = outfitStore(gameKey);
  // The body part being dressed: the wardrobe shows only what fits it.
  const [target, setTarget] = useState<SlotId | null>(null);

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
      <Wardrobe gameKey={gameKey} catalog={catalog} target={target} onClearTarget={() => setTarget(null)} />
      <OutfitPanel
        gameKey={gameKey}
        catalog={catalog}
        target={target}
        onTarget={(slot) => setTarget((current) => (current === slot ? null : slot))}
      />
    </div>
  );
}
