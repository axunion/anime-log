import { expect, type Page, test } from "@playwright/test";
import { API_TOKEN, seed } from "./helpers";

test.beforeEach(async ({ request }) => {
  await seed(request, {
    titles: [{ title: "Alpha", year: 2020, cast: [["Actor A", "Hero"]] }],
  });
});

async function openDataTab(page: Page) {
  await page.goto(`/${API_TOKEN}`);
  await page.getByRole("button", { name: "データ" }).click();
}

function titleItem(page: Page, name: string) {
  return page.locator(".search-item", { hasText: name });
}

async function viewerCastOf(page: Page, title: string) {
  await page.goto("/");
  await page.getByRole("button", { name: "Year" }).click();
  await page.locator(".block.active .title-item", { hasText: title }).click();
  return page.locator(".cast-table tr");
}

test("adding a title with cast shows it in the viewer", async ({ page }) => {
  await openDataTab(page);
  await page
    .locator(".admin-form")
    .getByRole("button", { name: "追加" })
    .click();

  const dialog = page.getByRole("dialog", { name: "タイトルを追加" });
  await dialog.getByPlaceholder("タイトル名").fill("Gamma");
  await dialog.getByPlaceholder("年").fill("2022");
  await dialog.locator("textarea").fill("Actor C\tLead\nActor D\tSidekick");
  await dialog.getByRole("button", { name: "追加" }).click();

  await expect(dialog).toBeHidden();
  await expect(titleItem(page, "Gamma")).toBeVisible();

  await expect(await viewerCastOf(page, "Gamma")).toHaveText([
    /Actor C\s*Lead/,
    /Actor D\s*Sidekick/,
  ]);
});

test("renaming a title shows the new name in the viewer", async ({ page }) => {
  await openDataTab(page);
  const item = titleItem(page, "Alpha");
  await item.hover();
  await item.locator(".btn-action").first().click();
  // While editing, the name moves into an input, so hasText no longer matches the row.
  const input = page.locator(".search-item.editing .edit-input--title");
  await input.fill("Alpha Prime");
  await input.press("Enter");

  await expect(titleItem(page, "Alpha Prime")).toBeVisible();

  await page.goto("/");
  await page.getByRole("button", { name: "Year" }).click();
  await expect(page.locator(".block.active .title-item-name")).toHaveText([
    "Alpha Prime",
  ]);
});

test("editing cast shows the saved cast in the viewer", async ({ page }) => {
  await openDataTab(page);
  await titleItem(page, "Alpha").click();

  const firstRow = page.locator(".cast-row").first();
  await expect(firstRow.getByPlaceholder("声優名")).toHaveValue("Actor A");
  await firstRow.getByPlaceholder("役名").fill("Hero, Narrator");
  // The button is disabled while saving too, so wait for the PUT itself before leaving.
  const save = page.waitForResponse(
    (res) =>
      /\/api\/titles\/\d+\/cast$/.test(res.url()) &&
      res.request().method() === "PUT",
  );
  await page.getByRole("button", { name: "保存" }).click();
  expect((await save).ok()).toBe(true);

  await expect(await viewerCastOf(page, "Alpha")).toHaveText([
    /Actor A\s*Hero\s*Narrator/,
  ]);
});

test("deleting a title after confirming removes it from the viewer", async ({
  page,
}) => {
  await openDataTab(page);
  const item = titleItem(page, "Alpha");
  await item.hover();
  await item.locator(".btn-action--danger").click();
  await page.getByRole("dialog").getByRole("button", { name: "削除" }).click();

  await expect(item).toBeHidden();

  await page.goto("/");
  await page.getByRole("button", { name: "Year" }).click();
  await expect(page.locator(".block.active .title-item")).toHaveCount(0);
});
