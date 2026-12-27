import { chromium, expect } from "@playwright/test";
import { fixture } from "./fixture.ts";
import { existsSync } from "node:fs";
import { join } from "node:path";
const server = await fixture();
const browserPath =
  process.env.BROWSER_PATH ||
  [
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
    "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  ].find((p) => existsSync(p));
try {
  const browser = await chromium.launch({
    headless: true,
    executablePath: browserPath,
  });
  try {
    const page = await browser.newPage({
      viewport: { width: 1300, height: 850 },
    });
    page.setDefaultTimeout(5000);
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("response", (r) => {
      if (r.status() >= 400 && r.status() !== 401)
        errors.push(r.url().split("/").at(-1) + " " + r.status());
    });
    const button = (name: string) =>
      page.getByRole("button", { name, exact: true });
    const input = page.getByRole("textbox", { name: "Message Genie" });
    const send = async (text: string) => {
      await input.fill(text);
      await page.locator(".entry .primary").click();
      await expect(page.getByRole("alert")).toHaveCount(0);
    };
    // Exercise the UI's speech integration without audio devices or remote transcription.
    await page.addInitScript({
      content: `
      window.SpeechRecognition = class {
        start() {
          this.onresult({results:[[{transcript:"veg dosa 400 ke andar, moongfali mat dalna"}]]});
          this.onend();
        }
        abort() {}
      };
      Object.defineProperty(window, "speechSynthesis", {value:{
        cancel() {},
        speak(part) {document.documentElement.dataset.spoken = part.text}
      }});
    `,
    });
    await page.goto(server.base);
    await expect(button("Sign in")).toBeVisible();
    await page.screenshot({ path: ".local/home.png" });
    await button("Sign in").click();
    await button("Sign up").click();
    await page.getByLabel("Email").fill("genie-smoke@example.com");
    await page.getByLabel("Password").fill("Fixture!1234");
    await page.getByLabel("Delivery city").selectOption("Bengaluru");
    await button("Create account").click();
    await expect(button("New chat")).toBeVisible();
    await send("Dosa under ₹20");
    const rescue = page.locator(".price-gap button");
    await expect(rescue).toBeVisible();
    await expect(page.locator(".dish")).toHaveCount(0);
    await rescue.click();
    await expect(page.locator(".dish").first()).toBeVisible();
    await expect(page.locator(".count")).toHaveText("0");
    await button("New chat").click();
    await expect(page.locator(".welcome")).toBeVisible();
    await send("Veg under ₹500");
    await page.getByRole("button", { name: /Compare [0-9]+ offers/ }).click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await page.setViewportSize({ width: 375, height: 810 });
    await expect
      .poll(() =>
        page.locator("dialog").evaluate((e) => e.scrollWidth - e.clientWidth),
      )
      .toBeLessThanOrEqual(1);
    await button("Price").click();
    await page.getByRole("slider", { name: "Comparison budget" }).press("Home");
    await expect(button("Restore search results")).toBeVisible();
    await button("Restore search results").click();
    await page.setViewportSize({ width: 1300, height: 850 });
    await page.getByRole("button", { name: /Add to cart · ₹/ }).click();
    await expect(page.locator(".review")).toBeVisible();
    await page.getByText("Split the bill", { exact: true }).click();
    await page.getByLabel("People", { exact: true }).selectOption("3");
    const shares = page.locator(".share-pills span");
    await expect(shares).toHaveCount(3);
    const amounts = (await shares.locator("b").allTextContents()).map((t) =>
      Number(t.replace(/[^0-9]/g, "")),
    );
    const cartPrice = Number(
      (await page.locator(".line b").first().innerText()).replace(
        /[^0-9]/g,
        "",
      ),
    );
    expect(amounts.reduce((n, x) => n + x, 0)).toBe(cartPrice);
    expect(Math.max(...amounts) - Math.min(...amounts)).toBeLessThanOrEqual(1);
    await button("Go back").click();
    await page.locator(".quantity button").first().click();
    await expect(page.locator(".count")).toHaveText("0");
    await button("New chat").click();
    await expect(page.locator(".welcome")).toBeVisible();
    await send("Dosa");
    await page.locator(".dish").first().click();
    await expect(page.locator(".review")).toBeVisible();
    await page.getByRole("button", { name: "Invite friends" }).click();
    const link = await page
      .getByLabel("Group invite link")
      .inputValue({ timeout: 4000 });
    const guest = await browser.newPage({
      viewport: { width: 375, height: 800 },
    });
    await guest.goto(link);
    await expect(
      guest.getByRole("heading", { name: "Group cart" }),
    ).toBeVisible();
    await expect(guest.locator("aside")).toContainText("1 ×");
    const dishName = await page.locator(".line strong").first().innerText();
    await guest.locator(".dish").filter({ hasText: dishName }).first().click();
    await expect(guest.getByRole("status")).toContainText("Added");
    await guest.close();
    await page.getByRole("button", { name: "End sharing" }).click();
    await expect(
      page.getByRole("button", { name: "Invite friends" }),
    ).toBeVisible();
    await page.getByRole("button", { name: "New chat" }).click();
    await expect(page.locator(".review")).toHaveCount(0);
    await page.reload();
    await expect(page.locator(".count")).toHaveText("2");
    await send("make it two");
    await expect(page.locator(".review")).toContainText("2 ×");
    await button("Go back").click();
    await expect(page.locator(".review")).toHaveCount(0);
    await button("Review order").click();
    await page.getByRole("button", { name: /Place order/ }).click();
    await expect(page.locator(".receipt")).toHaveCount(1);
    await page.setViewportSize({ width: 375, height: 810 });
    await expect
      .poll(() =>
        page.locator("html").evaluate((element) => element.scrollWidth),
      )
      .toBeLessThanOrEqual(375);
    await page.screenshot({ path: ".local/mobile.png", fullPage: true });
    await button("Cancel order").click();
    await button("Yes, cancel").click();
    await expect(page.locator(".receipt")).toContainText("Cancelled");
    await page.reload();
    await expect(page.locator(".receipt")).toContainText("Cancelled");
    await page.locator("header .right button").last().click();
    await button("Sign out").click();
    await expect(button("Sign in")).toBeVisible();
    await button("Sign in").click();
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Sign in" })
      .first()
      .click();
    await page.getByLabel("Email").fill("genie-smoke@example.com");
    await page.getByLabel("Password").fill("Fixture!1234");
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Sign in" })
      .last()
      .click();
    await expect(page.locator(".receipt")).toContainText("Cancelled");
    await button("Voice input").click();
    await expect(input).toHaveValue(
      "veg dosa 400 ke andar, moongfali mat dalna",
    );
    await expect(page.locator(".dish")).toHaveCount(0);
    await button("Read aloud").click();
    await button("Send message").click();
    await expect(page.locator(".dish").first()).toBeVisible();
    await expect(page.locator("html")).toHaveAttribute("data-spoken", /dosa/i);
    await button("Audio on").click();
    expect(errors).toEqual([]);
    console.log(
      "Browser passed signup, shared cart, search, preview, quantity edit, decline, checkout, mobile sizing, cancellation, persistence, re-login and simulated speech input and output.",
    );
  } catch (e) {
    for (const page of browser.contexts().flatMap((x) => x.pages()))
      console.log((await page.locator("body").innerText()).slice(-580));
    throw e;
  } finally {
    await browser.close();
  }
} finally {
  await server.close();
}
