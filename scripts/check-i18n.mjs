import { readFileSync } from "node:fs";

const load = (locale) => JSON.parse(readFileSync(new URL(`../apps/web/messages/${locale}.json`, import.meta.url), "utf8"));
const keys = (value, prefix = "") =>
  Object.entries(value).flatMap(([key, child]) =>
    child && typeof child === "object" ? keys(child, `${prefix}${key}.`) : [`${prefix}${key}`],
  );
const en = keys(load("en")).sort();
const vi = keys(load("vi")).sort();
const missingVi = en.filter((key) => !vi.includes(key));
const missingEn = vi.filter((key) => !en.includes(key));
if (missingVi.length || missingEn.length) {
  console.error("i18n parity failed", { missingVi, missingEn });
  process.exit(1);
}
console.log(`i18n parity ok (${en.length} keys)`);
