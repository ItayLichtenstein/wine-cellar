// Brands common outside Israel, for the English address only (ADR 0021).
// The same rules as fridge-catalog.ts: only published bottle and shelf counts,
// with the page they come from. Collected on 2026-12-16 from makers' and
// retailers' pages. A brand without models is listed so it can be picked.

import { CATALOG, type Brand } from "./fridge-catalog";

// The maker's own (German) pages, already in the Israeli catalog; its notes are in Hebrew.
const caso = (CATALOG.find((b) => b.brand === "קאסו")?.models ?? []).map((m) => ({ ...m, note: undefined }));

export const CATALOG_ABROAD: Brand[] = [
  { brand: "Allavino", models: [] },
  {
    brand: "Bosch",
    models: [{ model: "KWK16ABGB", capacity: 44, shelves: 5, source: "https://buchmann.ch/en/bosch-wine-refrigerator-kwk16abgb-black-right-interchangeable-p-635476.html" }],
  },
  { brand: "Caso", models: caso },
  {
    brand: "Climadiff",
    models: [
      { model: "CS41B1", capacity: 41, shelves: 5, source: "https://www.climadiff.com/gb/119-cs41b1-serving-cellar-41-bottles.html" },
      { model: "CBU51S2B", capacity: 51, shelves: 5, source: "https://www.vandenborre.be/fr/cave-a-vin-encastrable/climadiff-cbu51s2b" },
    ],
  },
  {
    brand: "Dunavox",
    models: [
      { model: "DAUF-46.138", capacity: 46, shelves: 6, source: "https://www.rdo.co.uk/products/dunavox-built-in-wine-cooler-dauf-46-138ss-stainless-steel" },
    ],
  },
  {
    brand: "EdgeStar",
    models: [
      { model: "CWR182SZ", capacity: 18, shelves: 6, source: "https://www.build.com/edgestar-cwr182sz/s1546122" },
      { model: "CWR461DZ", capacity: 46, shelves: 5, bottom: true, source: "https://manuals.plus/asin/B0077NH1T6" },
      { model: "CWR462DZ", capacity: 46, shelves: 5, source: "https://build.com/edgestar-cwr462dz/s1546131" },
    ],
  },
  { brand: "EuroCave", models: [] },
  { brand: "Frigidaire", models: [] },
  { brand: "Haier", models: [] },
  {
    brand: "Hisense",
    models: [{ model: "RW12D4NWG0", capacity: 30, shelves: 4, source: "https://ao.com/product/rw12d4nwg0-hisense-wine-cooler-black-96499-31.aspx" }],
  },
  { brand: "Ivation", models: [] },
  { brand: "Kalamera", models: [] },
  {
    brand: "La Sommelière",
    models: [{ model: "ECS51.2Z", capacity: 49, shelves: 4, source: "https://cdn.shopify.com/s/files/1/1288/3869/files/ECS51.2Z_EN_2.pdf" }],
  },
  {
    brand: "Liebherr",
    models: [
      { model: "UWTes 1672", capacity: 34, shelves: 5, source: "https://home.liebherr.com/en/pol/products/household-appliances/built-in-appliances/built-in-wine-cabinets/under-worktop-wine-cabinets/details/uwtes-1672_128353.html" },
      { model: "WKb 4612", capacity: 195, shelves: 7, source: "https://www.liebherr.com/en-au/p/wkb-4612-3636354" },
    ],
  },
  { brand: "Miele", models: [] },
  {
    brand: "NewAir",
    models: [{ model: "AWR-1600DB", capacity: 160, shelves: 15, source: "https://www.bestbuy.com/product/newair-160-bottle-dual-zone-built-in-wine-fridge-with-beech-wood-shelves-and-quiet-operation-stainless-steel/J3R5VTRGHT" }],
  },
  { brand: "Sub-Zero", models: [] },
  {
    brand: "Vinotemp",
    models: [{ model: "EL-46WCST", capacity: 46, shelves: 5, source: "https://fergusonhome.com/vinotemp-el-46wcst/s1604253" }],
  },
  {
    brand: "Whynter",
    models: [
      { model: "BWR-18SD", capacity: 18, shelves: 6, source: "https://www.beachcamera.com/products/whynter-18-bottle-built-in-wine-refrigerator-cooler-stainless-steel-black-bwr-18sd" },
      { model: "BWR-33SD", capacity: 33, shelves: 7, source: "https://www.beachcamera.com/products/whynter-33-bottle-built-in-wine-refrigerator-bwr-33sd" },
    ],
  },
  { brand: "Wine Enthusiast", models: [] },
];