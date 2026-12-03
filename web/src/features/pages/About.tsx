import { Link } from "../../ui/Link";
import { Embers } from "../../ui/Embers";
import { hrefFor } from "../../app/router";

export function About() {
  return (
    <main id="main" className="prose-page container container--narrow">
      <p className="eyebrow">About</p>
      <h1 className="display display--md">A wardrobe sorted by colour.</h1>
      <p className="lede">
        The games have thousands of armour pieces and weapons, and no way to match them. Fashion Souls sorts every one
        by colour, so a coherent look takes minutes instead of an evening.
      </p>
      <div className="prose">
      <h2>How matching works</h2>
      <p>Each item's icon was read in advance for one main colour and two accents. When you pick a colour, every item is scored by how close those colours sit in <em>CIELAB</em>, a space built around how people see colour. Brightness counts for less, so a pale crimson still finds a deep one.</p>
      <p>Two settings under <strong>Matching settings</strong>, in the Colour menu, change how strict this is:</p>
      <ul>
      <li><strong>Secondary colours</strong>: how much the accents count against the main colour. Raise it to find pieces with just a trim in your colour.</li>
      <li><strong>Match range</strong>: how far a colour may drift before a piece is hidden.</li>
      </ul>
      <p>Icons are often darker than the item in game. Treat results as a shortlist.</p>
      <h2>Trying things on</h2>
      <ul>
      <li><strong>Sets</strong> shows every game's armour sets; tap one to wear the whole set (your weapons stay). With a colour chosen, sets are ranked by how well the whole set matches.</li>
      <li>Everything happens on one page: the figure on one side, the pieces on the other. Tap a piece to put it on and tap it again to take it off. On a computer, resting the pointer on a piece tries it on the figure first.</li>
      <li>Pick a body part beside the figure, or on the figure itself, to see only its pieces. Then <kbd>←</kbd> <kbd>→</kbd> flip through them, and <strong>Goes with outfit</strong> puts the ones that match the rest of your look first. </li>
      <li>Tap anything you're wearing, on the figure or beside it, for its details: colours, what pairs with it, where to find it. <kbd>←</kbd> <kbd>→</kbd> there step through the rest of the outfit. In the grid, a piece's name or its <strong>⋯</strong> does the same.</li>
      <li><strong>Surprise me</strong> builds a whole outfit around one random piece. <strong>Complete the look</strong> fills the gaps in yours. <strong>Shuffle</strong> re-rolls whatever you haven't locked. With <strong>Owned only</strong> on, or the Owned filter, they only use pieces you have. A worn piece can be kept when shuffling from its details.</li>
      <li>Every piece links to <strong>where to find</strong> it on the game's wiki. Mark the ones you have with the lozenge in a card's corner (in Sets it marks the whole set); <strong>Owned</strong> filters to them.</li>
      <li><kbd>/</kbd> searches, <kbd>S</kbd> shuffles, <kbd>P</kbd> presents, <kbd>Ctrl</kbd> <kbd>Z</kbd> undoes.</li>
      </ul>
      <h2>Sharing</h2>
      <p><strong>Share</strong> copies a link to the look (on phones it opens the share sheet). Whoever opens it sees the same pieces and name, and their own outfit can be restored with Undo.</p>
      <h2>Recording and posting</h2>
      <p><strong>Export</strong> makes a 4:5 post card with every piece listed, or a 9:16 story sized for TikTok, Reels and Stories, with the name and outfit kept clear of the apps' buttons and captions. On a phone it goes straight to the share sheet.</p>
      <p><strong>Present</strong> fills the screen with nothing but the outfit and its name. Tap to shuffle, swipe down (or press Esc) to leave. It's made for screen recording.</p>
      <h2>The figure</h2>
      <p>The figure is built from the icons themselves. Each one is cut from its rendered shadow, measured (where a sleeve ends, where the collar sits, which way a gauntlet points) and placed on a body about 1.8 m tall. Every icon was drawn from its own angle, so expect the odd piece not to line up.</p>
      <p>The figure uses high-resolution art: original renders for Elden Ring and Dark Souls III, and Real-ESRGAN upscales for the rest.</p>
      <h2>Weight</h2>
      <p>For Elden Ring and Dark Souls III the dressing room totals your equipment's weight. Enter your max equip load to see your roll: light under 30%, medium under 70%, heavy up to 100%. Pieces without data are counted as unknown rather than guessed. Weapon requirements appear in a weapon's details in Elden Ring.</p>
      <p>Weights come from community data: for Elden Ring, the fan-run <a href="https://eldenring.fanapis.com" rel="noopener noreferrer">Elden Ring API</a> (base game only, so Shadow of the Erdtree pieces are unknown); for Dark Souls III, <a href="https://github.com/oureuphoriant/DS3_Armor_Calc" rel="noopener noreferrer">DS3 Armor Calc</a> (MIT). Only the numbers are used. The other games have no usable dataset yet.</p>
      <h2>Your looks</h2>
      <p>Outfits and saved looks live in your browser, one set per game. Nothing is sent anywhere.</p>
      <h2>Credits</h2>
      <p className="credits">Fashion Souls is based on the open-source <a href="https://github.com/jadepilled/souls-fashion" rel="noopener noreferrer">souls.fashion</a> by psyopgirl, which provided the original item data and colour extraction, under <a href="https://creativecommons.org/licenses/by-nc/4.0/" rel="noopener noreferrer license">CC BY-NC 4.0</a>. This version has been changed and redesigned, and is shared under the same licence for non-commercial use.</p>
      </div>
    </main>
  );
}

export function NotFound() {
  return (
    <main id="main" className="prose-page container container--narrow empty-page">
      <Embers count={18} />
      <h1 className="display display--md">You have strayed.</h1>
      <p className="lede">Nothing lies down this path.</p>
      <p>
        <Link className="btn btn--primary" href={hrefFor({ page: "home" })}>
          Return to the bonfire
        </Link>
      </p>
    </main>
  );
}
