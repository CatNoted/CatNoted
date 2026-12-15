import { test, expect } from "@playwright/test";

const BASE = process.env.BASE_URL || "http://localhost:5173";

test.describe("CatNoted route health", () => {
  const routes = [
    "/",
    "/canvas",
    "/graph",
    "/journals",
    "/search",
    "/trash",
    "/settings",
    "/tools/quick-capture",
    "/tools/link-saver",
    "/tools/flashcards",
    "/tools/kanban",
    "/tools/emotion-jar",
    "/games",
  ];

  for (const route of routes) {
    test(`GET ${route} -> renders without runtime errors`, async ({ page }) => {
      const pageErrors: string[] = [];
      const consoleErrors: string[] = [];

      page.on("pageerror", (err) => pageErrors.push(err.message));
      page.on("console", (msg) => {
        if (msg.type() === "error") {
          consoleErrors.push(msg.text());
        }
      });

      const resp = await page.goto(BASE + route, { waitUntil: "domcontentloaded" });
      expect([200, 301, 302, 307, 308]).toContain(resp?.status());
      await expect(page.locator("#root")).not.toBeEmpty();

      expect(pageErrors, `pageerrors on ${route}`).toEqual([]);
      expect(consoleErrors, `console.errors on ${route}`).toEqual([]);
    });
  }
});
