import { BRAND, GAMES } from "../core";
import { gameHref, navigate } from "../app/route";

export function GamePicker() {
  return (
    <section className="picker">
      <h1>{BRAND.tagline}</h1>
      <ul className="game-list">
        {GAMES.map((game) => {
          const href = gameHref(game.key);
          return (
            <li key={game.key}>
              <a
                href={href}
                onClick={(event) => {
                  event.preventDefault();
                  navigate(href);
                }}
              >
                {game.title}
              </a>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
