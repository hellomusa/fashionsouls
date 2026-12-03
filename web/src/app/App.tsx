import { useEffect } from "react";
import { Home } from "../features/home/Home";
import { About, NotFound } from "../features/pages/About";
import { Room } from "../features/room/Room";
import { installMenuBehaviour } from "../ui/menus";
import { Toaster } from "../ui/toast";
import { Footer, Header } from "./Header";
import { metaFor } from "./meta";
import { useRoute } from "./router";

export function App() {
  const route = useRoute();

  useEffect(installMenuBehaviour, []);
  useEffect(() => {
    const meta = metaFor(route);
    document.title = meta.title;
    document.querySelector('meta[name="description"]')?.setAttribute("content", meta.description);
  }, [route]);

  return (
    <>
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <Header route={route} />
      {route.page === "home" ? (
        <Home />
      ) : route.page === "room" ? (
        <Room key={route.game} gameKey={route.game} />
      ) : route.page === "about" ? (
        <About />
      ) : (
        <NotFound />
      )}
      {route.page !== "room" && <Footer />}
      <Toaster />
    </>
  );
}
