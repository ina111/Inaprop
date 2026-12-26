import type { Page } from "@playwright/test";
import { initial } from "../web/src/model";

// Preserve the 250 W regression case independently of the new-aircraft preset.
export async function openReference(page: Page) {
  await page.addInitScript((design) => {
    const key = "inaprop.designs.v6";
    if (!localStorage.getItem(key))
      localStorage.setItem(
        key,
        JSON.stringify([{ id: 1, name: "人力飛行機 01", design }]),
      );
  }, initial);
  await page.goto("/");
}
