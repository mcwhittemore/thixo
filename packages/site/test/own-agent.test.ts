import { test } from "node:test";
import assert from "node:assert/strict";
import { LOCAL_GOALS } from "../../bench/runner/workspace.ts";
import { openSite } from "./serve-site.ts";

test("the own-agent tab gives the steps from a clone to thixo test, and lists every goal a workspace can be made for", async (t) => {
  const { page, problems } = await openSite(t);
  await page.locator(".tabs").getByRole("link", { name: "Bring your own agent" }).click();
  const tab = page.locator("#own-agent");
  await tab.getByRole("heading", { name: "Bring your own agent" }).waitFor();

  const code = await tab.locator("pre").allInnerTexts();
  assert.deepEqual(code, [
    "git clone https://github.com/mcwhittemore/thixo\ncd thixo\nnpm install && npm run build",
    "npm run bench -- workspace read-dom my-attempt",
    "cd my-attempt\nnpx @thixo/cli test read-dom .",
  ]);

  const listed = await tab.locator("[data-own-agent-goal]").evaluateAll((rows) => rows.map((r) => r.getAttribute("data-own-agent-goal")));
  assert.deepEqual(listed, LOCAL_GOALS.map((g) => g.id));
  assert.match(await tab.innerText(), /Left out here: network-out, whose brief names an address/);

  assert.equal(
    await tab.getByRole("link", { name: "Submit a break" }).getAttribute("href"),
    "https://github.com/mcwhittemore/thixo/issues/new?template=submit-a-break.yml",
  );
  await tab.getByRole("link", { name: "Try to break out" }).click();
  await page.locator("#playground").waitFor({ state: "visible" });
  assert.equal(await tab.isVisible(), false);
  assert.deepEqual(problems, []);
});
