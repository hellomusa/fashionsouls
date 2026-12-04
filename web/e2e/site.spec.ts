import { expect, test, type Page } from "@playwright/test";

/** Fails the test on any uncaught error or console error. */
function watchErrors(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => message.type() === "error" && errors.push(message.text()));
  return errors;
}

test.describe("pages", () => {
  for (const [path, title] of [
    ["index.html", /Fashion Souls: Colour-matched/],
    ["about.html", /About/],
    ["eldenring.html", /Elden Ring dressing room/],
  ] as const) {
    test(`${path} has its own title before scripts run`, async ({ request }) => {
      const html = await (await request.get(path)).text();
      expect(html).toMatch(title);
    });
  }

  test("old outfit pages forward to the dressing room", async ({ page }) => {
    await page.goto("ds3-outfit.html?head=Alva+Helm");
    await expect(page).toHaveURL(/\/ds3\.html/);
    await expect(page.locator(".rail-slot[data-slot=head]")).toHaveClass(/is-filled/);
  });

  test("home leads to a game", async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto("index.html");
    await page.getByRole("link", { name: /Bloodborne/ }).first().click();
    await expect(page).toHaveURL(/bloodborne\.html/);
    await expect(page.locator(".card").first()).toBeVisible();
    expect(errors).toEqual([]);
  });
});

test.describe("dressing room", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("ds3.html");
    await expect(page.locator(".card").first()).toBeVisible();
  });

  test("tapping a card wears it, tapping again takes it off", async ({ page }) => {
    const card = page.locator(".card").first();
    await card.locator(".card-media").click();
    await expect(card).toHaveClass(/is-equipped/);
    await expect(page.locator(".stage-empty")).toBeHidden();
    await card.locator(".card-media").click();
    await expect(card).not.toHaveClass(/is-equipped/);
  });

  test("search and slot tabs filter the grid and stay in the URL", async ({ page }) => {
    await page.getByLabel("Search pieces by name").fill("alva");
    await page.locator(".chip-row .chip", { hasText: "Head" }).click();
    await expect(page.locator(".card")).toHaveCount(1);
    await expect(page.locator(".result-count")).toHaveText("1 of 640 pieces");
    await expect(page).toHaveURL(/q=alva/);
    await expect(page).toHaveURL(/t=head/);
  });

  test("colour matching ranks by closeness and shows a score", async ({ page }) => {
    await page.goto("ds3.html?c=9b2a24");
    await expect(page.locator(".result-count")).toHaveText(/matches?$/);
    await expect(page.locator(".card").first()).toHaveAttribute("data-match", /\d+%/);
    await page.locator(".chip--colour").click();
    await expect(page.locator(".result-count")).toHaveText("640 pieces");
  });

  test("an empty search offers a way out", async ({ page }) => {
    await page.getByLabel("Search pieces by name").fill("zzzz");
    await expect(page.getByText("Only ash here.")).toBeVisible();
    await page.getByRole("button", { name: "Clear filters" }).click();
    await expect(page.locator(".result-count")).toHaveText("640 pieces");
  });

  test("details open from a card and the piece can be tried on", async ({ page }) => {
    await page.locator(".card .card-info").first().click();
    const dialog = page.locator("dialog.item-dialog");
    await expect(dialog).toBeVisible();
    await dialog.getByRole("button", { name: "Try on" }).click();
    await expect(dialog).toBeHidden();
    await expect(page.locator(".card").first()).toHaveClass(/is-equipped/);
  });

  test("shuffle fills the figure and undo restores it", async ({ page }) => {
    await page.locator("#toolShuffle").click();
    await expect(page.locator(".rail-slot.is-filled")).not.toHaveCount(0);
    await page.locator(".toast-action").click();
    await expect(page.locator(".rail-slot.is-filled")).toHaveCount(0);
  });

  test("a whole set can be worn", async ({ page }) => {
    await page.locator(".chip-row .chip", { hasText: "Sets" }).click();
    await page.locator(".set-card .card-media").first().click();
    await expect(page.locator(".rail-slot.is-filled")).not.toHaveCount(0);
    await expect(page.locator(".set-card").first()).toHaveClass(/is-equipped/);
  });

  test("a look survives a reload and can be saved", async ({ page }) => {
    await page.locator(".card .card-media").first().click();
    await page.reload();
    await expect(page.locator(".card").first()).toHaveClass(/is-equipped/);
    if (await page.locator("#toolMore").isVisible()) await page.locator("#toolMore").click();
    const bookmark = page.locator(".save-toggle");
    const count = page.locator(".chip--saved .chip-count");
    await bookmark.click();
    await expect(bookmark).toHaveAttribute("aria-pressed", "true");
    await expect(count).toHaveText("1");
    // Pressing it again forgets the look.
    await bookmark.click();
    await expect(bookmark).toHaveAttribute("aria-pressed", "false");
    await expect(count).toHaveText("0");
  });

  test("saved looks live in their own tab, ready to wear", async ({ page }) => {
    await page.locator(".card .card-media").first().click();
    if (await page.locator("#toolMore").isVisible()) await page.locator("#toolMore").click();
    await page.locator(".save-toggle").click();
    // The toast leads to the Saved tab.
    await page.locator(".toast-action", { hasText: "View" }).click();
    await expect(page).toHaveURL(/view=saved/);
    const look = page.locator(".look-card:not(.look-card--new)");
    await expect(look).toHaveCount(1);
    await expect(look).toHaveClass(/is-equipped/);
    // Change the outfit, then a tap on the look puts it back on.
    await page.locator("#toolShuffle").click();
    await expect(look).not.toHaveClass(/is-equipped/);
    await expect(page.locator(".look-card--new")).toBeVisible();
    await look.locator(".card-media").click();
    await expect(look).toHaveClass(/is-equipped/);
    // Delete, with undo.
    await look.locator(".look-delete").click();
    await expect(look).toHaveCount(0);
    await expect(page.getByText("No saved looks yet.")).toBeVisible();
    await page.locator(".toast-action", { hasText: "Undo" }).click();
    await expect(look).toHaveCount(1);
  });

  test("the share menu offers a link and both images", async ({ page }) => {
    await page.locator(".card .card-media").first().click();
    if (await page.locator("#toolMore").isVisible()) await page.locator("#toolMore").click();
    await page.getByLabel("Share this look").click();
    const menu = page.getByRole("menu");
    await expect(menu.getByRole("menuitem")).toHaveText([/link/, /Post image/, /Story image/]);
    const [download] = await Promise.all([page.waitForEvent("download"), menu.getByRole("menuitem", { name: /Post image/ }).click()]);
    expect(download.suggestedFilename()).toMatch(/-ds3-post\.png$/);
  });

  test("share links open the same look", async ({ page }) => {
    await page.goto("ds3.html?head=Alva+Helm&chest=Alva+Armor&name=Wanderer");
    await expect(page.locator(".rail-slot.is-filled")).toHaveCount(2);
    await expect(page.locator(".outfit-name")).toHaveValue("Wanderer");
    await expect(page).not.toHaveURL(/head=/);
  });
});

test("keyboard: S shuffles, arrows flip, P presents", async ({ page, isMobile }) => {
  test.skip(isMobile, "keyboard shortcuts are for desktop");
  await page.goto("ds3.html?t=head");
  await expect(page.locator(".card").first()).toBeVisible();
  await page.keyboard.press("ArrowRight");
  await expect(page.locator(".card").first()).toHaveClass(/is-equipped/);
  await page.keyboard.press("s");
  await expect(page.locator(".rail-slot.is-filled")).not.toHaveCount(0);
  await page.keyboard.press("p");
  await expect(page.locator(".present")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator(".present")).toHaveCount(0);
});
