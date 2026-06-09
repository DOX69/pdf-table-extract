import { expect, test } from "@playwright/test";
import path from "node:path";

const fixturePath = path.join(process.cwd(), "tests", "fixtures", "sample-table.pdf");

test("upload, preview and download CSV/JSONL", async ({ page }) => {
  await page.goto("/");

  await page.getByTestId("file-input").setInputFiles(fixturePath);
  await page.getByTestId("extract-submit").click();

  await expect(page.getByTestId("table-card").first()).toBeVisible();
  await expect(page.getByText("Widget").first()).toBeVisible();

  const [csvDownload] = await Promise.all([
    page.waitForEvent("download"),
    page.getByTestId("download-csv-0").click(),
  ]);
  expect(csvDownload.suggestedFilename()).toMatch(/\.csv$/);

  const [jsonlDownload] = await Promise.all([
    page.waitForEvent("download"),
    page.getByTestId("download-jsonl-0").click(),
  ]);
  expect(jsonlDownload.suggestedFilename()).toMatch(/\.jsonl$/);
});
