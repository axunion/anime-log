import { expect, test } from "@playwright/test";
import { API_TOKEN, seed } from "./helpers";

test("dragging a history entry persists the new order", async ({
  page,
  request,
}) => {
  await seed(request, {
    titles: [
      { title: "One", year: 2020 },
      { title: "Two", year: 2021 },
      { title: "Three", year: 2022 },
    ],
    history: [
      { title: "One", year: 2020 },
      { title: "Two", year: 2021 },
      { title: "Three", year: 2022 },
    ],
  });
  await page.goto(`/${API_TOKEN}`);

  const titles = page.locator(".history-item .item-title");
  await expect(titles).toHaveText(["One", "Two", "Three"]);

  const reorder = page.waitForResponse((res) =>
    res.url().includes("/api/history/reorder"),
  );
  await page
    .locator(".history-item", { hasText: "Three" })
    .locator(".drag-handle")
    .dragTo(page.locator(".history-item", { hasText: "One" }));
  expect((await reorder).ok()).toBe(true);

  await page.reload();
  await expect(titles).toHaveText(["Three", "One", "Two"]);
});
