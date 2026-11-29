import { test } from "node:test";
import assert from "node:assert/strict";
import type { Page } from "playwright";
import { openSite } from "./serve-site.ts";

const shown = async (page: Page, id: string): Promise<string[]> => {
  await page.locator(`#${id}`).waitFor({ state: "visible" });
  return page.locator("main > .page").evaluateAll((pages) => pages.filter((p) => !(p as HTMLElement).hidden).map((p) => p.id));
};

const current = (page: Page): Promise<string[]> => page.locator('.tabs a[aria-current="page"]').allInnerTexts();

test("each tab shows only its own page, and the hash picks the tab across clicks, back, reload and old links", async (t) => {
  const { page, problems, origin } = await openSite(t);
  assert.deepEqual(await shown(page, "home"), ["home"]);
  assert.deepEqual(await current(page), ["Home"]);
  assert.ok(await page.getByRole("heading", { name: "Let your users embed code in your site, safely." }).isVisible());
  assert.ok(await page.locator('#live [data-testid="box"]').isVisible());
  assert.equal(await page.locator('[data-testid="gallery-drag"]').isVisible(), false, "the gallery is not on the home tab");

  await page.locator(".tabs").getByRole("link", { name: "Gallery" }).click();
  assert.equal(new URL(page.url()).hash, "#gallery");
  assert.deepEqual(await shown(page, "gallery"), ["gallery"]);
  assert.deepEqual(await current(page), ["Gallery"]);
  assert.ok(await page.locator('[data-testid="gallery-drag"] [data-testid="box"] svg').isVisible());
  assert.equal(await page.locator("#live").isVisible(), false);

  await page.locator(".tabs").getByRole("link", { name: "Escapes" }).click();
  assert.deepEqual(await shown(page, "escapes"), ["escapes"]);
  assert.ok(await page.locator("#escapes .escape").first().isVisible());

  await page.locator(".tabs").getByRole("link", { name: "Try to break out" }).click();
  assert.deepEqual(await shown(page, "playground"), ["playground"]);
  await page.getByLabel("Source of main.thx").fill("export default function App() { return <p>kept 41</p>; }\n");
  await page.locator(".tabs").getByRole("link", { name: "Home" }).click();
  assert.deepEqual(await shown(page, "home"), ["home"]);
  await page.goBack();
  assert.deepEqual(await shown(page, "playground"), ["playground"], "back returns to the playground");
  assert.match(await page.getByLabel("Source of main.thx").inputValue(), /kept 41/, "and what was typed is still there");
  await page.goBack();
  assert.deepEqual(await shown(page, "escapes"), ["escapes"]);
  await page.goBack();
  assert.deepEqual(await shown(page, "gallery"), ["gallery"]);

  await page.reload();
  assert.deepEqual(await shown(page, "gallery"), ["gallery"], "a reload stays on the tab");

  await page.goto(`${origin}/thixo/#install`);
  await page.locator("#install").waitFor();
  assert.deepEqual(await shown(page, "home"), ["home"], "an old section link opens the tab it is on");
  assert.ok(await page.locator("#install").isVisible());
  assert.ok(await page.evaluate(() => scrollY > 0), "and scrolls to it");

  await page.goto(`${origin}/thixo/#nowhere`);
  assert.deepEqual(await shown(page, "home"), ["home"], "an unknown hash opens home");

  await page.locator(".hero").getByRole("link", { name: "Try to break out" }).click();
  assert.deepEqual(await shown(page, "playground"), ["playground"], "the hero's button opens the playground");
  assert.deepEqual(problems, []);
});

test("every tab shows how to install thixo and compile a program", async (t) => {
  const { page, problems } = await openSite(t);
  const tabs = await page.locator(".tabs a").evaluateAll((links) => links.map((a) => (a as HTMLAnchorElement).hash.slice(1)));
  assert.ok(tabs.length >= 5, `the nav lists every page, got ${tabs.join(", ")}`);
  for (const id of tabs) {
    await page.locator(".tabs").locator(`a[href="#${id}"]`).click();
    await page.locator(`#${id}`).waitFor({ state: "visible" });
    const install = page.locator(`#${id}`).getByText("npm i @thixo/core @thixo/react", { exact: true }).first();
    assert.ok(await install.isVisible(), `#${id} shows the install command`);
    assert.match(await page.locator(`#${id}`).innerText(), /npx @thixo\/cli compile/, `#${id} shows how to compile`);
  }

  await page.locator(".tabs").getByRole("link", { name: "Gallery" }).click();
  await page.locator("#gallery").getByRole("link", { name: "How to mount it" }).click();
  await page.locator("#install").waitFor({ state: "visible" });
  assert.equal(new URL(page.url()).hash, "#install", "the install line links to the full steps on Home");
  assert.deepEqual(problems, []);
});
