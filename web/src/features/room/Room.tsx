import { Suspense, use, useEffect, useRef } from "react";
import { readSharedLook, type Catalog, type GameKey } from "../../core";
import { loadCatalogCached } from "../../app/hooks";
import { ErrorBoundary } from "../../components/ErrorBoundary";
import { toast, toastUndo } from "../../ui/toast";
import { Details } from "./Details";
import { ItemDialog } from "./ItemDialog";
import { Present } from "./Present";
import { RoomProvider, useRoom } from "./state";
import { Stage } from "./Stage";
import { Wardrobe, isTyping } from "./Wardrobe";

/** The dressing room for one game: the figure and outfit beside the wardrobe. */
export function Room({ gameKey }: { gameKey: GameKey }) {
  return (
    <main id="main" className="browse room" data-game={gameKey}>
      <ErrorBoundary fallback={<Failed />}>
        <Suspense fallback={<Kindling />}>
          <Loaded gameKey={gameKey} catalog={loadCatalogCached(gameKey)} />
        </Suspense>
      </ErrorBoundary>
    </main>
  );
}

function Loaded({ gameKey, catalog }: { gameKey: GameKey; catalog: Promise<Catalog> }) {
  const data = use(catalog);
  return (
    <RoomProvider gameKey={gameKey} catalog={data}>
      <RoomLayout />
    </RoomProvider>
  );
}

function RoomLayout() {
  const room = useRoom();
  useSharedLook();
  useShortcuts();

  // Phones: the outfit details open as a sheet over the page.
  useEffect(() => {
    document.body.classList.toggle("sheet-open", room.view.sheet);
    if (!room.view.sheet) return;
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && room.setSheet(false);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.classList.remove("sheet-open");
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [room.view.sheet]);

  return (
    <>
      <div className="room-layout container container--wide is-ready">
        <section className="room-stage" aria-label="Your outfit">
          <Stage />
          <Details />
        </section>
        <Wardrobe />
      </div>
      <div className="sheet-backdrop" onClick={() => room.setSheet(false)} />
      <ItemDialog />
      {room.view.presenting && <Present />}
    </>
  );
}

/** A look opened from a share link replaces the outfit (with Undo if one was on). */
function useSharedLook() {
  const room = useRoom();
  const done = useRef(false);
  useEffect(() => {
    if (done.current) return;
    done.current = true;
    const shared = readSharedLook(room.catalog.items, location.search);
    if (!shared) return;
    const params = new URLSearchParams(location.search);
    for (const key of [...params.keys()]) if (!["q", "c", "t", "view"].includes(key)) params.delete(key);
    history.replaceState(null, "", `${location.pathname}${params.size ? `?${params}` : ""}`);
    if (!Object.keys(shared.outfit).length) return toast("Couldn't read that look");
    const hadOwn = Object.keys(room.outfit.getSnapshot().outfit).length > 0;
    room.outfit.replace(shared.outfit);
    room.setName(shared.name);
    const note = shared.missing ? ` (${shared.missing} not found)` : "";
    if (hadOwn) toastUndo(`Shared look${note}`, () => room.outfit.undo());
    else toast(`Shared look${note}`);
  }, [room]);
}

/** S shuffles, P presents, Ctrl/Cmd+Z undoes. */
function useShortcuts() {
  const room = useRoom();
  const latest = useRef(room);
  latest.current = room;
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const room = latest.current;
      if (isTyping() || room.view.presenting) return;
      const key = event.key.toLowerCase();
      if ((event.metaKey || event.ctrlKey) && key === "z") {
        if (room.outfit.undo()) event.preventDefault();
      } else if (event.altKey || event.metaKey || event.ctrlKey) {
        return;
      } else if (key === "p") {
        event.preventDefault();
        room.setPresenting(true);
      } else if (key === "s") {
        event.preventDefault();
        room.shuffle();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);
}

function Kindling() {
  return (
    <div className="room-layout container container--wide">
      <p className="grid-status">Kindling…</p>
    </div>
  );
}

function Failed() {
  return (
    <div className="container">
      <div className="empty">
        <p className="empty-title">The fire went out</p>
        <p className="muted">Couldn't load the items. Check your connection and refresh.</p>
      </div>
    </div>
  );
}
