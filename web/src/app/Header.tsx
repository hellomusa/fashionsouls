import { GAMES, PIECE_COUNTS, getGame, type GameKey } from "../core";
import { Icon, Mark } from "../ui/Icon";
import { Link } from "../ui/Link";
import { setTheme, useTheme } from "../ui/theme";
import { hrefFor, type Route } from "./router";

export function Header({ route }: { route: Route }) {
  const theme = useTheme();
  const light = theme === "light";
  const game = route.page === "room" ? getGame(route.game) : null;
  const toggleLabel = light ? "Switch to dark theme" : "Switch to light theme";

  return (
    <header className="site-header">
      <div className="header-inner">
        <Link className="brand" href={hrefFor({ page: "home" })} aria-label="Fashion Souls home">
          <Mark id="mark-header" />
          <span className="brand-name">Fashion Souls</span>
        </Link>
        {game && <GameSwitch current={game.key} />}
        <nav className="site-nav" aria-label="Primary">
          <Link className="nav-home" href={hrefFor({ page: "home" })} aria-current={route.page === "home" ? "page" : undefined}>
            Games
          </Link>
          <Link href={hrefFor({ page: "about" })} aria-current={route.page === "about" ? "page" : undefined}>
            About
          </Link>
        </nav>
        <div className="header-actions">
          <button
            className="icon-btn"
            type="button"
            aria-label={toggleLabel}
            title={toggleLabel}
            onClick={() => setTheme(light ? "dark" : "light")}
          >
            <Icon name="sun" className="i-sun" />
            <Icon name="moon" className="i-moon" />
          </button>
        </div>
      </div>
    </header>
  );
}

function GameSwitch({ current }: { current: GameKey }) {
  const game = getGame(current)!;
  return (
    <details className="game-switch" data-menu>
      <summary>
        <span className="game-switch-label">{game.title}</span>
        <Icon name="chevron" size={14} />
      </summary>
      <div className="menu" role="menu">
        {GAMES.map((entry) => (
          <Link
            key={entry.key}
            href={hrefFor({ page: "room", game: entry.key })}
            aria-current={entry.key === current ? "page" : undefined}
            onClick={(event) => event.currentTarget.closest("details")?.removeAttribute("open")}
          >
            <span>{entry.title}</span>
            <span className="menu-meta">{PIECE_COUNTS[entry.key].toLocaleString()}</span>
          </Link>
        ))}
      </div>
    </details>
  );
}

export function Footer() {
  return (
    <footer className="site-footer">
      <div className="footer-inner">
        <Link className="brand brand--small" href={hrefFor({ page: "home" })}>
          <Mark id="mark-footer" />
          <span className="brand-name">Fashion Souls</span>
        </Link>
        <p className="footer-note">
          An unofficial fan project, not affiliated with FromSoftware, Bandai Namco or Sony Interactive Entertainment.
          Names, art and icons belong to their owners.
        </p>
        <nav className="footer-nav" aria-label="Footer">
          <Link href={hrefFor({ page: "home" })}>Games</Link>
          <Link href={hrefFor({ page: "about" })}>About</Link>
        </nav>
      </div>
    </footer>
  );
}
