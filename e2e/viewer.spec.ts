import { expect, test } from "@playwright/test";
import { seed } from "./helpers";

test.beforeEach(async ({ request }) => {
  await seed(request, {
    titles: [
      {
        title: "Alpha",
        year: 2020,
        cast: [
          ["Actor A", "Hero"],
          ["Actor B", "Rival"],
        ],
      },
      { title: "Beta", year: 2021, cast: [["Actor A", "Villain"]] },
    ],
    history: [{ title: "Beta", year: 2024, name: "Beta (rewatch)" }],
  });
});

test("history tab lists entries by display name", async ({ page }) => {
  await page.goto("/");

  await expect(page.locator(".block.active .title-item")).toHaveText([
    /Beta \(rewatch\)\s*2024/,
  ]);
});

test("selecting a title shows its cast, and an actor shows their roles", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Year" }).click();
  await page.locator(".block.active .title-item", { hasText: "Alpha" }).click();

  const cast = page.locator(".cast-table tr");
  await expect(cast).toHaveText([/Actor A\s*Hero/, /Actor B\s*Rival/]);

  await cast.filter({ hasText: "Actor A" }).locator(".cast-actor").click();

  await expect(page.locator(".voice-title")).toHaveText(["Alpha", "Beta"]);
});

test("search filters the title list", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Year" }).click();
  await page.getByPlaceholder("Search").fill("bet");

  await expect(page.locator(".block.active .title-item-name")).toHaveText([
    "Beta",
  ]);
});
