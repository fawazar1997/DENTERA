import fs from "node:fs";
import path from "node:path";
import { expect, test } from "@playwright/test";

const FIX = path.join(process.cwd(), "test-results", "imaging-fixtures");

// The main flow: patient → visit → bulk upload (sorted into slots) → upper + lower scans →
// study models made automatically → PDF report. (Ceph points: the analysis is postponed.)
test("imaging main flow", async ({ page }) => {
  await page.goto(`/imaging/${process.env.IMAGING_E2E_KEY}?local=1`);
  await expect(page.getByRole("heading", { name: "المرضى" })).toBeVisible();

  const fileNo = String(Date.now()).slice(-7);
  await page.getByRole("button", { name: "مريض جديد" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.locator('label:has-text("رقم الملف") input').fill(fileNo);
  await dialog.locator('label:has-text("الاسم") input').fill("مريض اختبار");
  await dialog.locator('label:has-text("الطبيب") select').selectOption({ label: "د. اختبار" });
  await dialog.getByRole("button", { name: "حفظ" }).click();

  await page.locator("main").getByRole("button", { name: "زيارة جديدة" }).first().click();
  await page.getByRole("dialog").getByRole("button", { name: "حفظ" }).click();
  // The visit in the list (its name is also an option of the phone's menu, hidden here).
  await expect(page.getByRole("button", { name: /^قبل العلاج/ })).toBeVisible();

  // Bulk upload: nine photos and two X-rays, sorted automatically.
  await page.getByRole("tab", { name: /الملفات/ }).click();
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "رفع دفعة واحدة" }).click();
  await (await chooser).setFiles(fs.readdirSync(FIX).filter((f) => f.endsWith(".jpg")).map((f) => path.join(FIX, f)));
  await expect(page.getByText("تمت الفرزة — راجع وصحح بالسحب")).toBeVisible();
  await expect(page.getByText("بانتظار الرفع")).toHaveCount(0, { timeout: 60_000 });
  await page.getByRole("tab", { name: "الخانات" }).click();
  await expect(page.locator("[data-slot=ex_front] img")).toBeVisible();
  await expect(page.locator("[data-slot=in_left] img")).toBeVisible();
  await page.getByRole("tab", { name: "الأشعة" }).click();
  await expect(page.locator("[data-slot=xr_opg] img")).toBeVisible();
  await expect(page.locator("[data-slot=xr_ceph] img")).toBeVisible();

  // Scans → study models (automatic).
  await page.getByRole("tab", { name: /المسح/ }).click();
  const scans = page.waitForEvent("filechooser");
  await page.locator("main").getByRole("button", { name: "رفع مسح" }).first().click();
  await (await scans).setFiles([path.join(FIX, "UpperJaw.stl"), path.join(FIX, "LowerJaw.stl")]);
  await expect(page.getByText(/تم الضغط/).first()).toBeVisible({ timeout: 120_000 });
  await expect(page.getByText("مغلق وصالح للطباعة ✓")).toHaveCount(2, { timeout: 120_000 });

  // Report.
  await page.getByRole("button", { name: "تقرير PDF" }).click();
  await expect(page.getByRole("img", { name: "صفحة 2" })).toBeVisible({ timeout: 60_000 });
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "تنزيل PDF" }).click();
  const file = await (await download).path();
  expect(fs.readFileSync(file!).subarray(0, 4).toString()).toBe("%PDF");
  await page.getByRole("dialog").getByRole("button", { name: "إغلاق" }).first().click();

  // The whole record as a zip.
  const zip = page.waitForEvent("download");
  await page.getByRole("button", { name: "تصدير ملف المريض" }).click();
  const zipFile = await (await zip).path();
  expect(fs.readFileSync(zipFile!).subarray(0, 2).toString()).toBe("PK");
});

// English: the same link under /en, left-to-right, with English labels.
test("imaging in English", async ({ page }) => {
  await page.goto(`/en/imaging/${process.env.IMAGING_E2E_KEY}?local=1`);
  await expect(page.getByRole("heading", { name: "Patients" })).toBeVisible();
  await expect(page.locator(".im-root")).toHaveAttribute("dir", "ltr");

  await page.getByRole("button", { name: "New patient" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.locator('label:has-text("File number") input').fill(String(Date.now()).slice(-7));
  await dialog.locator('label:has-text("Name") input').fill("Test patient");
  await dialog.locator('label:has-text("Doctor") select').selectOption({ label: "Dr. Tajriba" });
  await dialog.getByRole("button", { name: "Save" }).click();

  await page.locator("main").getByRole("button", { name: "New visit" }).first().click();
  await page.getByRole("dialog").getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("button", { name: /^Pre-treatment/ })).toBeVisible();
  await page.getByRole("tab", { name: /Slots/ }).click();
  await expect(page.getByText("Frontal smiling")).toBeVisible();
  await page.getByRole("tab", { name: /X-rays/ }).click();
  await expect(page.getByText("Ceph", { exact: true })).toBeVisible();
});

// Phones: the top bar in place of the side rail, the visit bar, and menus that stay on screen.
test.describe("on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  test("patient → visit → slots fit the screen", async ({ page }) => {
    await page.goto(`/imaging/${process.env.IMAGING_E2E_KEY}?local=1`);
    await expect(page.getByRole("heading", { name: "المرضى" })).toBeVisible();
    await page.getByRole("button", { name: "مريض جديد" }).first().click();
    const dialog = page.getByRole("dialog");
    await dialog.locator('label:has-text("رقم الملف") input').fill(String(Date.now()).slice(-7));
    await dialog.locator('label:has-text("الاسم") input').fill("مريض جوال");
    await dialog.locator('label:has-text("الطبيب") select').selectOption({ index: 1 });
    await dialog.getByRole("button", { name: "حفظ" }).click();
    await page.getByRole("button", { name: "زيارة جديدة" }).first().click();
    await page.getByRole("dialog").getByRole("button", { name: "حفظ" }).click();
    // The visit bar and the tabs are on screen; nothing scrolls sideways.
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(page.getByRole("combobox", { name: "الزيارة", exact: true })).toBeVisible();
    await page.getByRole("tab", { name: /الخانات/ }).click();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
  });
});
