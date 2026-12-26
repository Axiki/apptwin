import { test, expect } from "@playwright/test";
test("real order flow survives offline reload, staff updates, reset; no external requests", async ({
  page,
  context,
}, testInfo) => {
  const network = [];
  context.on("request", (r) => {
    if (!r.url().startsWith("http://127.0.0.1:4173/")) network.push(r.url());
  });
  await page.goto("/");
  await expect(page.getByLabel("Offline shell ready")).toBeVisible();
  await page.evaluate(() =>
    navigator.serviceWorker.ready.then(
      () =>
        new Promise((resolve) => {
          if (navigator.serviceWorker.controller) resolve();
          else
            navigator.serviceWorker.addEventListener(
              "controllerchange",
              resolve,
              { once: true },
            );
        }),
    ),
  );
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByText("Offline · working")).toBeVisible();
  const install = page.getByRole("link", { name: "Use AppTwin in your app" });
  const contribute = page.getByRole("link", { name: "Pick a first issue" });
  await expect(install).toHaveAttribute("href", "https://github.com/Axiki/apptwin#use-the-engine-in-your-app");
  await expect(contribute).toHaveAttribute("href", "https://github.com/Axiki/apptwin/labels/good%20first%20issue");
  for (const link of [install, contribute]) {
    await expect(link).toBeVisible();
    await expect(link).toHaveAttribute("target", "_blank");
    await expect(link).toHaveAttribute("rel", "noopener noreferrer");
  }
  await page.getByRole("button", { name: "Add Flat white" }).click();
  await page.getByRole("button", { name: "Add Flat white" }).click();
  await page.getByRole("button", { name: "Add Avocado toast" }).click();
  await expect(page.locator(".subtotal")).toContainText("$17.00");
  if (process.env.CAPTURE_DEMO === "1")
    await page.screenshot({
      path: `docs/demo-${testInfo.project.name === "desktop" ? "guest" : "mobile"}.png`,
      fullPage: true,
    });
  await page.getByRole("button", { name: "Place demo order" }).click();
  await expect(page.locator(".track")).toContainText("Order #101");
  await page.getByRole("button", { name: "02 / Kitchen" }).click();
  await page.getByRole("button", { name: "Start preparing" }).click();
  if (process.env.CAPTURE_DEMO === "1" && testInfo.project.name === "desktop")
    await page.screenshot({ path: "docs/demo-kitchen.png", fullPage: true });
  await page.getByRole("button", { name: "01 / Guest" }).click();
  await expect(page.locator(".track")).toContainText("Preparing");
  await page.reload();
  await expect(page.locator(".track")).toContainText("Preparing");
  await page.getByRole("button", { name: "02 / Kitchen" }).click();
  await page.getByRole("button", { name: "Mark ready" }).click();
  await page.getByRole("button", { name: "Hand over" }).click();
  await page.getByRole("button", { name: "01 / Guest" }).click();
  await expect(page.locator(".track")).toContainText("Collected");
  await expect(page.locator("body")).not.toHaveText("Invalid");
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBeTruthy();
  await page.getByRole("button", { name: "Reset demo" }).click();
  await page.getByRole("button", { name: "Clear demo" }).click();
  await expect(page.locator(".track")).toHaveCount(0);
  await page.reload();
  await expect(page.locator(".track")).toHaveCount(0);
  expect(network).toEqual([]);
});
test("production CSP denies external fetch attempts and worker denies unlisted navigation", async ({
  page,
}) => {
  await page.goto("/");
  await expect(page.getByLabel("Offline shell ready")).toBeVisible();
  await expect(page.locator('meta[http-equiv="Content-Security-Policy"]')).toHaveAttribute("content", /connect-src 'none'/);
  const directive = await page.evaluate(async () => {
    const event = new Promise(resolve => {
      document.addEventListener("securitypolicyviolation", e => resolve(e.effectiveDirective), {once:true});
      setTimeout(() => resolve(null), 2000);
    });
    try { await fetch("https://example.invalid/secret"); } catch {}
    return event;
  });
  expect(directive).toBe("connect-src");
  await page.evaluate(() =>
    navigator.serviceWorker.ready.then(
      () =>
        new Promise((resolve) => {
          if (navigator.serviceWorker.controller) resolve();
          else
            navigator.serviceWorker.addEventListener(
              "controllerchange",
              resolve,
              { once: true },
            );
        }),
    ),
  );
  let denied = false;
  try {
    await page.goto("/not-a-demo-route");
  } catch {
    denied = true;
  }
  expect(denied).toBeTruthy();
});

test("keyboard-only café order reaches the kitchen and back offline", async ({
  page,
  context,
}) => {
  await page.goto("/");
  await expect(page.getByLabel("Offline shell ready")).toBeVisible();
  await context.setOffline(true);

  async function tabTo(name, key = "Tab") {
    const button = page.getByRole("button", { name });
    await expect(button).toBeEnabled();
    // Allow one pass through the controls, so a focus trap fails the test.
    const limit = await page.getByRole("button").count();
    for (let i = 0; i < limit; i++) {
      await page.keyboard.press(key);
      if (await button.evaluate((el) => el.matches(":focus"))) break;
    }
    await expect(button).toBeFocused();
    await expect(button).toBeInViewport();
    await expect(button).toHaveCSS("outline-style", "solid");
    await expect(button).not.toHaveCSS("outline-width", "0px");
  }

  await tabTo("Add Flat white");
  await page.keyboard.press("Space");
  await expect(page.locator(".subtotal")).toContainText("$4.50");
  await tabTo("Place demo order");
  await page.keyboard.press("Enter");
  await expect(page.locator(".track")).toContainText("Order #101");

  await tabTo("02 / Kitchen", "Shift+Tab");
  await page.keyboard.press("Enter");
  await tabTo("Start preparing");
  await page.keyboard.press("Space");
  await expect(page.getByRole("button", { name: "Mark ready" })).toBeVisible();

  await tabTo("01 / Guest", "Shift+Tab");
  await page.keyboard.press("Enter");
  await expect(page.locator(".track")).toContainText("Preparing");
});
