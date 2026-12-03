import { useEffect, useRef, useState } from "react";
import {
  GAMES,
  PIECE_COUNTS,
  SLOTS,
  Stylist,
  TOTAL_PIECES,
  getGame,
  loadCatalog,
  toRef,
  type GameKey,
  type Outfit,
} from "../../core";
import { compose, contentFrame, paint, type Scene } from "../../figure";
import { hrefFor, navigate } from "../../app/router";
import { outfitStore } from "../../app/hooks";
import { Embers } from "../../ui/Embers";
import { Icon } from "../../ui/Icon";
import { Link } from "../../ui/Link";
import { useTheme } from "../../ui/theme";

/** Cover art, fingerprinted by Vite. Stills load first; the animated art plays on hover. */
const covers = import.meta.glob<string>("../../../../resources/grid-images/*.webp", {
  eager: true,
  query: "?url",
  import: "default",
});
const coverUrl = (name: string, animated: boolean) =>
  covers[`../../../../resources/grid-images/${name}-grid${animated ? "" : "_placeholder"}.webp`] ?? "";

interface Look {
  game: GameKey;
  name: string;
  pieces: string[];
}

const LOOKS: Look[] = [
  { game: "eldenring", name: "Raging Wolf", pieces: ["Raging Wolf Helm", "Raging Wolf Armor", "Raging Wolf Gauntlets", "Raging Wolf Greaves", "Moonveil", "Carian Knight's Shield"] },
  { game: "ds3", name: "Wandering Alva", pieces: ["Alva Helm", "Alva Armor", "Alva Gauntlets", "Alva Leggings", "Gael's Greatsword", "Silver Knight Shield"] },
  { game: "bloodborne", name: "First Hunt", pieces: ["Hunter Hat", "Hunter Garb", "Hunter Gloves", "Hunter Trousers", "Saw Cleaver", "Hunter Pistol"] },
  { game: "ds2", name: "Faraam's Oath", pieces: ["Faraam Helm", "Faraam Armor", "Faraam Gauntlets", "Faraam Boots", "Heide Knight Sword", "Drangleic Shield"] },
  { game: "ds1", name: "Elite Knight", pieces: ["Elite Knight Helm", "Elite Knight Armor", "Elite Knight Gauntlets", "Elite Knight Leggings", "Longsword", "Grass Crest Shield"] },
  { game: "demonssouls", name: "Fluted Knight", pieces: ["Fluted Helm", "Fluted Armor", "Fluted Gauntlets", "Fluted Greaves", "Broad Sword", "Purple Flame Shield"] },
];

/** Turn a look's piece names into an outfit, filling each slot once. */
async function resolveLook(look: Look): Promise<Outfit> {
  const { items } = await loadCatalog(look.game);
  const byName = new Map(items.map((item) => [item.name, item]));
  const outfit: Outfit = {};
  for (const name of look.pieces) {
    const item = byName.get(name);
    const slot = item && SLOTS.find((candidate) => candidate.accepts.includes(item.type) && !outfit[candidate.id]);
    if (item && slot) outfit[slot.id] = toRef(item);
  }
  return outfit;
}

const reduceMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Put an outfit on in a game's dressing room and go there. */
function wear(game: GameKey, outfit: Outfit, name: string) {
  const store = outfitStore(game);
  store.replace(outfit);
  store.setName(name);
  navigate(hrefFor({ page: "room", game }));
}

export function Home() {
  const [surprising, setSurprising] = useState(false);

  const surprise = async () => {
    setSurprising(true);
    try {
      const game = GAMES[Math.floor(Math.random() * GAMES.length)]!;
      const { items, byKey } = await loadCatalog(game.key);
      wear(game.key, Stylist.shuffle(items, {}, byKey), "");
    } catch (error) {
      console.error(error);
      setSurprising(false);
    }
  };

  return (
    <main id="main" className="home">
      <section className="hero container" aria-labelledby="hero-title">
        <div className="hero-copy">
          <h1 id="hero-title" className="display">
            Build your look.
          </h1>
          <p className="lede">
            Every helm, armour and weapon from six FromSoftware games. Try pieces on, mix sets, and share the outfit.
          </p>
          <p className="hero-alt">
            Not sure where to start?{" "}
            <button className="text-link" type="button" onClick={surprise} disabled={surprising}>
              Surprise me
            </button>
          </p>
          <p className="hero-facts">{TOTAL_PIECES.toLocaleString()} pieces · free · no account</p>
        </div>
        <Showcase />
        <nav className="home-games" id="games" aria-labelledby="games-title">
          <h2 id="games-title" className="home-games-title">
            Choose a game
          </h2>
          <div className="game-grid">
            {GAMES.map((game, i) => (
              <GameCard key={game.key} gameKey={game.key} index={i} />
            ))}
          </div>
        </nav>
      </section>
    </main>
  );
}

function GameCard({ gameKey, index }: { gameKey: GameKey; index: number }) {
  const game = getGame(gameKey)!;
  const still = coverUrl(game.cover, false);
  const animated = coverUrl(game.cover, true);
  const [playing, setPlaying] = useState(false);
  const [ready, setReady] = useState(false);
  const canPlay = () => !reduceMotion() && matchMedia("(hover: hover)").matches;

  const start = () => {
    if (!canPlay()) return;
    setPlaying(true);
    if (!ready) {
      const image = new Image();
      image.onload = () => setReady(true);
      image.src = animated;
    }
  };
  const stop = () => setPlaying(false);

  return (
    <Link
      className="game-card"
      href={hrefFor({ page: "room", game: gameKey })}
      style={{ "--i": index } as React.CSSProperties}
      onPointerEnter={start}
      onPointerLeave={stop}
      onFocus={start}
      onBlur={stop}
    >
      <div className="game-art">
        <img
          src={playing && ready ? animated : still}
          alt=""
          width={250}
          height={375}
          loading={index < 3 ? "eager" : "lazy"}
          decoding="async"
        />
      </div>
      <div className="game-meta">
        <h3 className="game-name">{game.short ?? game.title}</h3>
        <span className="game-count">{PIECE_COUNTS[gameKey].toLocaleString()} pieces</span>
      </div>
    </Link>
  );
}

/** Example outfits on the figure, one at a time, with the floor light only. */
function Showcase() {
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [index, setIndex] = useState(() => Math.floor(Math.random() * LOOKS.length));
  const [scene, setScene] = useState<{ index: number; scene: Scene; outfit: Outfit } | null>(null);
  const [paused, setPaused] = useState(false);
  const theme = useTheme();
  const look = LOOKS[index]!;

  // Compose the current look, and warm up the next one.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const outfit = await resolveLook(look);
      const next = await compose(look.game, outfit);
      if (!cancelled) setScene({ index, scene: next, outfit });
      const after = LOOKS[(index + 1) % LOOKS.length]!;
      void resolveLook(after).then((o) => compose(after.game, o));
    })().catch((error) => console.error(error));
    return () => {
      cancelled = true;
    };
  }, [index, look]);

  // Paint on change, resize and theme switch.
  useEffect(() => {
    const stage = stageRef.current;
    const canvas = canvasRef.current;
    if (!stage || !canvas || !scene) return;
    const draw = () => {
      const rect = stage.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.round(rect.width * dpr));
      canvas.height = Math.max(1, Math.round(rect.height * dpr));
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      const frame = contentFrame(scene.scene, 0.06);
      frame.bottom -= 0.22; // space below the feet for the floor light
      paint(ctx, scene.scene, { x: 0, y: 0, width: canvas.width, height: canvas.height }, { frame, glow: false });
    };
    draw();
    const observer = new ResizeObserver(draw);
    observer.observe(stage);
    return () => observer.disconnect();
  }, [scene, theme]);

  // Advance every six seconds, unless the pointer rests on it or motion is reduced.
  useEffect(() => {
    if (paused || reduceMotion()) return;
    const timer = setInterval(() => {
      if (!document.hidden) setIndex((i) => (i + 1) % LOOKS.length);
    }, 6000);
    return () => clearInterval(timer);
  }, [paused, index]);

  const step = (by: number) => setIndex((i) => (i + by + LOOKS.length) % LOOKS.length);
  const shown = scene ? LOOKS[scene.index]! : null;

  return (
    <figure
      className="showcase"
      aria-label="Example outfits"
      onPointerEnter={() => setPaused(true)}
      onPointerLeave={() => setPaused(false)}
    >
      <div className="showcase-stage" ref={stageRef}>
        <Embers count={14} />
        <canvas ref={canvasRef} className="showcase-canvas is-active" />
      </div>
      <figcaption className="showcase-caption">
        <div className="showcase-text">
          <span className="label">{shown ? getGame(shown.game)?.title : ""}</span>
          <span className="showcase-name">{shown?.name}</span>
          <a
            className="text-link showcase-try"
            href={shown ? hrefFor({ page: "room", game: shown.game }) : "#"}
            onClick={(event) => {
              event.preventDefault();
              if (scene && shown) wear(shown.game, scene.outfit, shown.name);
            }}
          >
            Wear this look
          </a>
        </div>
        <div className="showcase-nav">
          <button className="icon-btn" type="button" aria-label="Previous look" onClick={() => step(-1)}>
            <Icon name="prev" />
          </button>
          <span className="showcase-count" aria-live="polite">
            {index + 1} / {LOOKS.length}
          </span>
          <button className="icon-btn" type="button" aria-label="Next look" onClick={() => step(1)}>
            <Icon name="next" />
          </button>
        </div>
      </figcaption>
    </figure>
  );
}
