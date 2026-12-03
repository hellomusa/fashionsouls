import { Suspense } from "react";
import { BRAND, getGame } from "../core";
import { useGameRoute, gameHref, navigate } from "./route";
import { GamePicker } from "../components/GamePicker";
import { DressingRoom } from "../components/DressingRoom";
import { ErrorBoundary } from "../components/ErrorBoundary";

export function App() {
  const gameKey = useGameRoute();
  const game = gameKey ? getGame(gameKey) : null;

  return (
    <>
      <header className="site-header">
        <a
          className="brand"
          href={gameHref(null)}
          onClick={(event) => {
            event.preventDefault();
            navigate(gameHref(null));
          }}
        >
          {BRAND.name}
        </a>
        {game && <span className="crumb">{game.title}</span>}
      </header>
      <main>
        {gameKey ? (
          <ErrorBoundary key={gameKey}>
            <Suspense fallback={<p className="status">Loading the wardrobe…</p>}>
              <DressingRoom gameKey={gameKey} />
            </Suspense>
          </ErrorBoundary>
        ) : (
          <GamePicker />
        )}
      </main>
    </>
  );
}
