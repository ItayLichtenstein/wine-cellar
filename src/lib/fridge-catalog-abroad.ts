// Brands common outside Israel, for the English address only (ADR 0021).
// The same rules as fridge-catalog.ts: bottle and shelf counts come from the
// page in `source`. Collected on 2026-12-16 from makers' and retailers' pages.
// - `perShelf` is given only where the maker publishes it, or where the count on
//   its product photo adds up to the capacity. Otherwise it is an estimate.
// - `bottom` (a pile under the last shelf) is published or seen on the photo, or
//   inferred when the published shelves are too few to hold all the bottles.
// Every brand has models: a name alone would not save the user any work.

import { CATALOG, type Brand } from "./fridge-catalog";

// The maker's own (German) pages, already in the Israeli catalog; its notes are in Hebrew.
const caso = (CATALOG.find((b) => b.brand === "קאסו")?.models ?? []).map((m) => ({ ...m, note: undefined }));

export const CATALOG_ABROAD: Brand[] = [
  {
    brand: "Allavino",
    models: [
      { model: "KWR33S", capacity: 33, shelves: 6, bottom: true, source: "https://www.allavino.com/products/19-wide-cascina-series-33-bottle-single-zone-stainless-steel-wine-refrigerator" },
      { model: "KWR50S", capacity: 50, shelves: 6, bottom: true, source: "https://www.allavino.com/products/21-wide-cascina-series-50-bottle-single-zone-stainless-steel-wine-refrigerator" },
      { model: "VSW2734S", capacity: 27, shelves: 6, source: "https://www.allavino.com/products/reserva-series-27-bottle-single-zone-stainless-steel-shallow-depth-built-in-wine-refrigerator-right-hinge" },
      { model: "VSW3015S", capacity: 30, shelves: 5, bottom: true, source: "https://www.allavino.com/products/15-wide-reserva-series-30-bottle-single-zone-stainless-steel-right-hinge-wine-refrigerator" },
      { model: "VSW5134S", capacity: 51, shelves: 5, bottom: true, source: "https://www.allavino.com/products/reserva-series-56-bottle-single-zone-built-in-luxury-wine-refrigerator-with-stainless-steel-door-right-hinge" },
      { model: "VSWR56", capacity: 56, shelves: 5, bottom: true, source: "https://www.allavino.com/products/24-wide-flexcount-ii-tru-vino-56-bottle-single-zone-black-left-hinge-wine-refrigerator" },
      { model: "VSW11955S", capacity: 119, shelves: 9, bottom: true, source: "https://www.allavino.com/products/reserva-series-119-bottle-55-semi-tall-single-zone-right-hinge-black-metal-wine-refrigerator" },
      { model: "KWR-8185", capacity: 185, shelves: 8, bottom: true, perShelf: [22, 22, 22, 22, 22, 22, 22, 22, 9], source: "https://www.allavino.com/products/76-5-tall-single-zone-wine-refrigerator-with-solid-black-right-hinge-door" },
      { model: "YHWR305", capacity: 305, shelves: 10, bottom: true, perShelf: [28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 25], source: "https://www.allavino.com/products/32-wide-vite-ii-tru-vino-305-bottle-single-zone-solid-black-right-hinge-door-wine-refrigerator" },
    ],
  },
  {
    brand: "Bosch",
    models: [
      { model: "KUW21AHG0G", capacity: 44, shelves: 5, source: "https://media3.bosch-home.com/Documents/specsheet/en-GB/KUW21AHG0G.pdf" },
      { model: "KWK16ABGB", capacity: 44, shelves: 5, source: "https://buchmann.ch/en/bosch-wine-refrigerator-kwk16abgb-black-right-interchangeable-p-635476.html" },
    ],
  },
  {
    brand: "Caple",
    models: [
      { model: "Wi3125", capacity: 19, shelves: 5, bottom: true, source: "https://caple.co.uk/online-shop/appliances/wine-coolers/wi3125bs" },
      { model: "Wi6143", capacity: 52, shelves: 5, bottom: true, perShelf: [14, 8, 8, 8, 8, 6], source: "https://www.caple.co.uk/online-shop/appliances/wine-coolers/wi6143/" },
    ],
  },
  { brand: "Caso", models: caso },
  {
    brand: "CDA",
    models: [
      { model: "CFWC604SS", capacity: 46, shelves: 5, bottom: true, source: "https://ao.com/product/cfwc604ss-cda-wine-cooler-stainless-steel-99688-31.aspx" },
    ],
  },
  {
    brand: "Climadiff",
    models: [
      { model: "CS41B1", capacity: 41, shelves: 5, source: "https://www.vandenborre.be/fr/cave-a-vin/cs41b1" },
      { model: "CBU51S2B", capacity: 51, shelves: 5, source: "https://www.vandenborre.be/fr/cave-a-vin-encastrable/climadiff-cbu51s2b" },
    ],
  },
  {
    brand: "Dunavox",
    models: [
      { model: "DAUF-17.58", capacity: 17, shelves: 4, bottom: true, source: "https://cdn.shopify.com/s/files/1/1288/3869/files/DAUF-17.58_-_FLOW17_-_SPECIFICATION_PDF.pdf" },
      { model: "DAVS-18.46", capacity: 18, shelves: 2, bottom: true, source: "https://cdn.shopify.com/s/files/1/1288/3869/files/DAVS-18.46_-_SOUL_18_-_SPECIFICATION_PDF.pdf" },
      { model: "DAUF-19.58", capacity: 19, shelves: 5, bottom: true, source: "https://cdn.shopify.com/s/files/1/1288/3869/files/DAUF-1958_-_FLOW19_-_SPECIFICATION_PDF.pdf" },
      { model: "DAVS-25.63", capacity: 25, shelves: 3, bottom: true, source: "https://cdn.shopify.com/s/files/1/1288/3869/files/DAVS-25.63DB_-_SOUL_25_-_SPECIFICATION_PDF.pdf" },
      { model: "DAUF-32.78", capacity: 32, shelves: 4, source: "https://cdn.shopify.com/s/files/1/1288/3869/files/DAUF-32.78_-_FLOW32D_-_SPECIFICATION_PDF.pdf" },
      { model: "DAUF-38.100", capacity: 38, shelves: 5, bottom: true, source: "https://cdn.shopify.com/s/files/1/1288/3869/files/DAUF-38.TO_-_FLOW_38_-_SPECIFICATION_PDF.pdf" },
      { model: "DAUF-39.121", capacity: 39, shelves: 4, bottom: true, source: "https://cdn.shopify.com/s/files/1/1288/3869/files/DAUF-39.121_-_FLOW39_-_SPECIFICATION_PDF.pdf" },
      { model: "DAUF-45.125", capacity: 45, shelves: 4, bottom: true, source: "https://cdn.shopify.com/s/files/1/1288/3869/files/DAUF-45.125_-_FLOW_45_-_SPECIFICATION_PDF.pdf" },
      { model: "DAUF-46.138", capacity: 46, shelves: 5, bottom: true, source: "https://cdn.shopify.com/s/files/1/1288/3869/files/DAUF-46.138B_-_FLOW_46_-_SPECIFICATION_PDF.pdf" },
      { model: "DAUF-46.145", capacity: 46, shelves: 6, source: "https://cdn.shopify.com/s/files/1/1288/3869/files/DAUF-46-145_-_FLOW46D_-_SPECIFICATION_PDF.pdf" },
      { model: "DAVS-72.185", capacity: 72, shelves: 9, source: "https://cdn.shopify.com/s/files/1/1288/3869/files/DAVS-72.185_-_SOUL_72_-_SPECIFICATION_PDF.pdf" },
      { model: "DX-89.246", capacity: 89, shelves: 12, source: "https://cdn.shopify.com/s/files/1/1288/3869/files/DX-89_-_SOUL_89_-_SPECIFICATION.pdf" },
      { model: "DX-94.270", capacity: 94, shelves: 8, bottom: true, source: "https://cdn.shopify.com/s/files/1/1288/3869/files/GRANDE_94_-_DX-94.270_-_SPECIFICATION_PDF.pdf" },
      { model: "DX-123.338", capacity: 123, shelves: 14, source: "https://cdn.shopify.com/s/files/1/1288/3869/files/DX-123_-_GRANDE_123_-_SPECIFICATION_PDF.pdf" },
      { model: "DX-166", capacity: 166, shelves: 14, source: "https://cdn.shopify.com/s/files/1/1288/3869/files/DX-166_-_GRANDE_166_-_SPECIFICATION_PDF.pdf" },
      { model: "DX-181", capacity: 181, shelves: 14, source: "https://cdn.shopify.com/s/files/1/1288/3869/files/DX-181_-_GRANDE_181_-_SPECIFICATION_PDF.pdf" },
      { model: "DX-194.490", capacity: 183, shelves: 15, source: "https://cdn.shopify.com/s/files/1/1288/3869/files/DX-194.490_-_GRANDE194_-_SPECIFICATION_PDF.pdf" },
    ],
  },
  {
    brand: "EdgeStar",
    models: [
      { model: "CWR182SZ", capacity: 18, shelves: 6, source: "https://www.build.com/edgestar-cwr182sz/s1546122" },
      { model: "CWR461DZ", capacity: 46, shelves: 5, bottom: true, source: "https://manuals.plus/asin/B0077NH1T6" },
      { model: "CWR462DZ", capacity: 46, shelves: 5, bottom: true, source: "https://build.com/edgestar-cwr462dz/s1546131" },
      { model: "CWR1552DZ", capacity: 141, shelves: 14, source: "https://homedepot.com/p/EdgeStar-141-Bottle-24-in-Built-In-Dual-Zone-Wine-Cooler-CWR1552DZ/312209084" },
    ],
  },
  {
    brand: "EuroCave",
    models: [
      { model: "La Première S", capacity: 74, shelves: 5, bottom: true, perShelf: [12, 12, 12, 12, 12, 14], source: "https://cdn.shopify.com/s/files/1/0579/6937/7479/files/V-PRE2-S_PREMIUM_EN.pdf" },
      { model: "La Première M", capacity: 141, shelves: 10, bottom: true, perShelf: [12, 12, 12, 12, 12, 12, 12, 12, 12, 12, 21], source: "https://cdn.shopify.com/s/files/1/0579/6937/7479/files/V-PRE2-M_PREMIUM_EN.pdf" },
      { model: "La Première L", capacity: 182, shelves: 14, bottom: true, perShelf: [12, 12, 12, 12, 12, 12, 12, 12, 12, 12, 12, 12, 12, 12, 14], source: "https://cdn.shopify.com/s/files/1/0579/6937/7479/files/V-PRE2-L_PREMIUM_EN.pdf" },
      { model: "Revelation S", capacity: 74, shelves: 5, bottom: true, perShelf: [12, 12, 12, 12, 12, 14], source: "https://cdn.shopify.com/s/files/1/0776/3610/8599/files/ENG-V-REVEL-S_20Premium_20pack.pdf" },
      { model: "Revelation L", capacity: 182, shelves: 14, bottom: true, perShelf: [12, 12, 12, 12, 12, 12, 12, 12, 12, 12, 12, 12, 12, 12, 14], source: "https://cdn.shopify.com/s/files/1/0776/3610/8599/files/V-REVEL-L-Premium-pack.pdf" },
    ],
  },
  {
    brand: "Frigidaire",
    models: [
      { model: "FFWC3822QS", capacity: 38, shelves: 7, source: "https://www.airportappliance.com/frigidaire-38-bottle-two-zone-wine-cooler-ffwc3822qs" },
      { model: "FRWW4543AS", capacity: 45, shelves: 7, source: "https://www.abt.com/Frigidaire-45-Bottle-Two-Zone-Wine-Cooler-with-Stainless-Frame-FRWW4543AS/p/192964.html" },
    ],
  },
  {
    brand: "Haier",
    models: [
      { model: "HWS49GA", capacity: 49, shelves: 5, source: "https://www.currys.co.uk/products/haier-hws49ga-wine-cooler-black-10220488.html" },
      { model: "HWS77GDAU1", capacity: 77, shelves: 5, source: "https://haier-europe.com/en_GB/wine-coolers/34004785/hws77gdau1-uk" },
      { model: "HWS79GDG", capacity: 79, shelves: 5, source: "https://www.coolblue.nl/en/product/908712/haier-hws79gdg.html" },
      { model: "HWS188GAE", capacity: 188, shelves: 7, source: "https://www.alza.sk/EN/haier-hws188gae-d6697939.htm" },
    ],
  },
  {
    brand: "Hisense",
    models: [
      { model: "RW12D4NWG0", capacity: 30, shelves: 4, source: "https://ao.com/product/rw12d4nwg0-hisense-wine-cooler-black-96499-31.aspx" },
      { model: "RW17W4NWG0", capacity: 46, shelves: 5, bottom: true, source: "https://ao.com/product/rw17w4nwg0-hisense-wine-cooler-stainless-steel-96497-31.aspx" },
      { model: "HWD046N6SS", capacity: 46, shelves: 5, bottom: true, source: "https://www.canadianappliance.ca/pdf/hisense/refrigerator/HWD046N6SS_spec-sheet-en.pdf" },
    ],
  },
  {
    brand: "Ivation",
    models: [
      { model: "IVFWCC162", capacity: 16, shelves: 8, source: "https://www.ivationproducts.com/products/ivation-16-bottle-compressor-wine-refrigerator-freestanding-wine-cooler-with-lock-black" },
      { model: "IVFWCC181", capacity: 18, shelves: 6, source: "https://www.ivationproducts.com/products/ivation-18-bottle-compressor-wine-refrigerator-freestanding-wine-cooler-with-lock-black" },
      { model: "IVFWCC241", capacity: 24, shelves: 5, bottom: true, perShelf: [4, 4, 4, 4, 4, 4], source: "https://www.ivationproducts.com/products/ivation-24-bottle-compressor-wine-refrigerator-freestanding-wine-cooler-with-lock-black" },
      { model: "IVFWCC281", capacity: 28, shelves: 6, bottom: true, perShelf: [4, 4, 4, 4, 4, 4, 4], source: "https://www.ivationproducts.com/products/ivation-28-bottle-compressor-wine-cooler-refrigerator-w-lock-large-freestanding-wine-cellar-for-red-white-champagne-or-sparkling-wine-41f-64f-digital-temperature-control-fridge-glass-door-black-1" },
      { model: "IVFWCC341", capacity: 34, shelves: 6, bottom: true, perShelf: [5, 5, 5, 5, 5, 5, 4], source: "https://www.ivationproducts.com/products/ivation-34-bottle-compressor-wine-refrigerator-freestanding-wine-cooler-with-lock-black" },
      { model: "IVFWCC431", capacity: 43, shelves: 7, source: "https://www.ivationproducts.com/products/ivation-43-bottle-freestanding-wine-refrigerator-dual-zone-wine-fridge-with-lock-black" },
      { model: "IVFWCC511", capacity: 51, shelves: 6, bottom: true, source: "https://www.ivationproducts.com/products/ivation-51-bottle-compressor-wine-refrigerator-freestanding-wine-cooler-with-lock-black" },
    ],
  },
  {
    brand: "Kalamera",
    models: [
      { model: "KRC-150CB", capacity: 21, shelves: 7, source: "https://kalamera.com/products/kalamera-24-inch-wine-fridge-hold-21-bottles-and-75-cans-dual-zone-wine-and-beverage-refrigerator-built-in-or-freestanding-with-blue-led-light-for-home-bar-office" },
      { model: "KRC-30SZB", capacity: 30, shelves: 6, source: "https://www.alphachooser.com/wine_coolers--kalamera_krc-30szb--wine_refrigerator-specs-and-profile" },
      { model: "KRC-90SS", capacity: 30, shelves: 5, bottom: true, source: "https://kalamera.com/products/kalamera-15-inch-wine-cooler-refrigerator-30-bottle-under-counter-mini-fridge-with-double-layer-tempered-glass-door-and-temperature-memory-function-built-in-or-freestanding" },
      { model: "KRC-46DZB", capacity: 46, shelves: 5, bottom: true, source: "https://www.alphachooser.com/wine_refrigerators--kalamera_krc-46dzb--wine_refrigerator-specs-and-profile" },
      { model: "KRC-52SZF", capacity: 50, shelves: 7, source: "https://www.desertcart.nl/products/33721508-kalamra-krc-52szf-4-2-cu-ft-50-bottle-single" },
    ],
  },
  {
    brand: "KitchenAid",
    models: [
      { model: "KUWR314KSS", capacity: 46, shelves: 5, bottom: true, perShelf: [8, 8, 8, 8, 8, 6], source: "https://jessupsappliances.com/refrigeration/specialty/wine-storage/KUWR314KSS/" },
    ],
  },
  {
    brand: "La Sommelière",
    models: [
      { model: "LS36BLACK", capacity: 36, shelves: 3, bottom: true, source: "https://cdn.shopify.com/s/files/1/1288/3869/files/LS36BLACK_EN.pdf" },
      { model: "ECS51.2Z", capacity: 49, shelves: 4, source: "https://cdn.shopify.com/s/files/1/1288/3869/files/ECS51.2Z_EN_2.pdf" },
      { model: "ECS81.2Z", capacity: 75, shelves: 7, source: "https://cdn.shopify.com/s/files/1/1288/3869/files/ECS81.2Z_EN_1.pdf" },
      { model: "CTVNE120", capacity: 116, shelves: 4, source: "https://cdn.shopify.com/s/files/1/1288/3869/files/CTVNE120_EN.pdf" },
      { model: "CTVNE147", capacity: 147, shelves: 6, source: "https://cdn.shopify.com/s/files/1/1288/3869/files/CTVNE147_EN.pdf" },
      { model: "CTV178", capacity: 165, shelves: 5, source: "https://cdn.shopify.com/s/files/1/1288/3869/files/CTV178_SPEC.pdf" },
      { model: "CTVNE230A", capacity: 236, shelves: 5, source: "https://www.rakispilacourisltd.com/wine-coolers/la-sommeliere-ctvne230a-wine-cellar-236-bottles-detail" },
      { model: "CTV249", capacity: 248, shelves: 6, source: "https://cdn.shopify.com/s/files/1/1288/3869/files/CTV249_SPEC.pdf" },
    ],
  },
  {
    brand: "Liebherr",
    models: [
      { model: "UWTes 1672", capacity: 34, shelves: 5, source: "https://home.liebherr.com/en/pol/products/household-appliances/built-in-appliances/built-in-wine-cabinets/under-worktop-wine-cabinets/details/uwtes-1672_128353.html" },
      { model: "WKb 4612", capacity: 195, shelves: 7, source: "https://www.liebherr.com/en-au/p/wkb-4612-3636354" },
      { model: "WKes 4552", capacity: 201, shelves: 6, source: "https://www.archiexpo.com/prod/liebherr/product-4000-1258457.html" },
      { model: "WTes 5972", capacity: 211, shelves: 10, source: "https://www.liebherr.com/en-id/p/wtes-5972-3643454" },
    ],
  },
  {
    brand: "Miele",
    models: [
      { model: "KWT 6322 UG", capacity: 34, shelves: 4, source: "https://media.miele.com/downloads/n-/gb/FS_12497050_GBE_GB-en-GB.pdf" },
    ],
  },
  {
    brand: "NewAir",
    models: [
      { model: "NWC06TBK00", capacity: 6, shelves: 3, source: "https://newair.com/products/newair-6-bottle-black-freestanding-countertop-wine-refrigerator" },
      { model: "NWC007SS00", capacity: 7, shelves: 7, source: "https://newair.com/products/newair-7-bottle-built-in-stainless-steel-wine-refrigerator" },
      { model: "NWC08TBK00", capacity: 8, shelves: 4, source: "https://newair.com/products/newair-8-bottle-black-freestanding-countertop-wine-refrigerator" },
      { model: "NWC012SS00", capacity: 12, shelves: 6, source: "https://newair.com/products/newair-12-bottle-stainless-steel-freestanding-wine-refrigerator" },
      { model: "NWC12TBK00", capacity: 12, shelves: 4, source: "https://newair.com/products/newair-12-bottle-black-freestanding-wine-refrigerator" },
      { model: "AWR-190SB", capacity: 19, shelves: 5, bottom: true, source: "https://newair.com/products/newair-19-bottle-built-in-stainless-steel-wine-refrigerator" },
      { model: "NWC023SS00", capacity: 23, shelves: 3, bottom: true, perShelf: [5, 5, 5, 8], source: "https://newair.com/products/newair-23-bottle-stainless-steel-freestanding-wine-refrigerator" },
      { model: "NWC024BK00", capacity: 24, shelves: 6, source: "https://newair.com/products/newair-24-bottle-black-freestanding-wine-refrigerator" },
      { model: "AWC-270E", capacity: 27, shelves: 6, bottom: true, perShelf: [4, 4, 4, 4, 4, 4, 3], source: "https://newair.com/products/newair-27-bottle-stainless-steel-freestanding-wine-refrigerator" },
      { model: "NWC028SS01", capacity: 28, shelves: 4, bottom: true, perShelf: [5, 5, 5, 5, 8], source: "https://newair.com/products/newair-28-bottle-stainless-steel-dual-zone-freestanding-wine-refrigerator" },
      { model: "AWR-290DB", capacity: 29, shelves: 4, bottom: true, perShelf: [5, 5, 5, 5, 9], source: "https://newair.com/products/newair-29-bottle-stainless-steel-built-in-dual-zone-wine-refrigerator" },
      { model: "NWC033SS01", capacity: 33, shelves: 5, bottom: true, perShelf: [5, 5, 5, 5, 5, 8], source: "https://newair.com/products/newair-33-bottle-stainless-steel-freestanding-wine-refrigerator" },
      { model: "NWC034BK00", capacity: 34, shelves: 7, source: "https://newair.com/products/newair-34-bottle-black-freestanding-wine-refrigerator" },
      { model: "NWC043SS00", capacity: 43, shelves: 7, source: "https://newair.com/products/newair-43-bottle-stainless-steel-dual-zone-freestanding-wine-refrigerator" },
      { model: "AWR-460DB", capacity: 46, shelves: 5, bottom: true, source: "https://newair.com/products/newair-46-bottle-stainless-steel-built-in-dual-zone-wine-refrigerator" },
      { model: "NWC050SS00", capacity: 50, shelves: 6, bottom: true, source: "https://newair.com/products/newair-50-bottle-stainless-steel-freestanding-wine-refrigerator" },
      { model: "NWC051BK00", capacity: 51, shelves: 6, bottom: true, source: "https://newair.com/products/newair-51-bottle-black-freestanding-wine-refrigerator" },
      { model: "AWR-520SB", capacity: 52, shelves: 5, bottom: true, perShelf: [14, 8, 8, 8, 8, 6], source: "https://newair.com/products/newair-52-bottle-stainless-steel-built-in-wine-refrigerator" },
      { model: "NWC056BKD0", capacity: 56, shelves: 11, source: "https://newair.com/products/newair-56-bottle-black-freestanding-dual-zone-wine-refrigerator" },
      { model: "NWC062BK00", capacity: 62, shelves: 11, source: "https://newair.com/products/newair-62-bottle-black-freestanding-wine-refrigerator" },
      { model: "NWC076SS00", capacity: 76, shelves: 8, bottom: true, source: "https://newair.com/products/newair-76-bottle-stainless-steel-dual-zone-freestanding-wine-refrigerator" },
      { model: "NWC098SS00", capacity: 98, shelves: 10, bottom: true, source: "https://newair.com/products/newair-98-bottle-stainless-steel-dual-zone-freestanding-wine-refrigerator" },
      { model: "AWR-1160DB", capacity: 116, shelves: 11, bottom: true, source: "https://newair.com/products/newair-116-bottle-built-in-dual-zone-stainless-steel-wine-refrigerator" },
      { model: "AWR-1600DB", capacity: 160, shelves: 15, source: "https://newair.com/products/newair-160-bottle-built-in-dual-zone-stainless-steel-wine-refrigerator" },
      { model: "SPWC160SSD0", capacity: 160, shelves: 13, source: "https://newair.com/products/newair%C2%AE-estate-160-bottle-freestanding-stainless-steel-wine-fridge-29" },
    ],
  },
  {
    brand: "Sub-Zero",
    models: [
      { model: "DEU1550W", capacity: 24, shelves: 6, source: "https://www.subzero-wolf.com/assistance/answers/sub-zero-wine-storage-unit-bottle-capacity-per-rack" },
      { model: "DEU2450W", capacity: 42, shelves: 6, source: "https://www.subzero-wolf.com/assistance/answers/sub-zero-wine-storage-unit-bottle-capacity-per-rack" },
      { model: "UW-24", capacity: 46, shelves: 5, bottom: true, perShelf: [8, 8, 8, 8, 8, 6], source: "https://www.subzero-wolf.com/assistance/answers/sub-zero-wine-storage-unit-bottle-capacity-per-rack" },
      { model: "DEC1850W", capacity: 59, shelves: 15, perShelf: [3, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4, 4], source: "https://www.subzero-wolf.com/assistance/answers/sub-zero-wine-storage-unit-bottle-capacity-per-rack" },
      { model: "DEC2450W", capacity: 102, shelves: 15, perShelf: [4, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7, 7], source: "https://www.subzero-wolf.com/assistance/answers/sub-zero-wine-storage-unit-bottle-capacity-per-rack" },
      { model: "CL3050W", capacity: 146, shelves: 15, perShelf: [6, 10, 10, 10, 10, 10, 10, 10, 10, 10, 10, 10, 10, 10, 10], source: "https://www.subzero-wolf.com/assistance/answers/sub-zero-wine-storage-unit-bottle-capacity-per-rack" },
      { model: "DEC3050W", capacity: 146, shelves: 15, perShelf: [6, 10, 10, 10, 10, 10, 10, 10, 10, 10, 10, 10, 10, 10, 10], source: "https://www.subzero-wolf.com/assistance/answers/sub-zero-wine-storage-unit-bottle-capacity-per-rack" },
    ],
  },
  {
    brand: "Vinotemp",
    models: [
      { model: "EL-7TSST", capacity: 7, shelves: 7, source: "https://www.vinotemp.com/products/7-bottle-wine-cooler" },
      { model: "EL-46WCST", capacity: 46, shelves: 5, bottom: true, source: "https://fergusonhome.com/vinotemp-el-46wcst/s1604253" },
      { model: "VT-24PR46", capacity: 46, shelves: 5, bottom: true, source: "https://www.vinotemp.com/products/vinotemp-24-inch-panel-ready-wine-cooler" },
      { model: "EL-142TSST", capacity: 155, shelves: 15, source: "https://www.vinotemp.com/products/155-bottle-dual-zone-wine-cooler-both-right-or-left-hinge-options-avaialble" },
      { model: "EL-168WCST", capacity: 215, shelves: 9, bottom: true, source: "https://www.vinotemp.com/products/connoisseur-series-168-dual-zone-wine-cooler" },
      { model: "EL-300GFEBRR", capacity: 300, shelves: 8, bottom: true, source: "https://www.vinotemp.com/products/vinotemp-300-bottle-garage-wine-cooler-with-dual-zone-cooling-digital-control-panel" },
    ],
  },
  {
    brand: "Vintec",
    models: [
      { model: "VWS050SBB", capacity: 50, shelves: 5, source: "https://www.appliancesonline.com.au/product/vintec-50-bottle-wine-storage-cabinet-black-vws050sbb" },
    ],
  },
  {
    brand: "Whynter",
    models: [
      { model: "BWR-18SD", capacity: 18, shelves: 6, source: "https://www.alphachooser.com/wine_coolers--whynter_bwr-18sd--wine_refrigerator-specs-and-profile" },
      { model: "BWR-33SD", capacity: 33, shelves: 7, source: "https://www.beachcamera.com/products/whynter-33-bottle-built-in-wine-refrigerator-bwr-33sd" },
      { model: "BWR-0922DZ", capacity: 92, shelves: 12, source: "https://www.alphachooser.com/wine_coolers--whynter_bwr-0922dz--wine_refrigerator-specs-and-profile" },
      { model: "BWR-1662SD", capacity: 166, shelves: 16, source: "https://www.alphachooser.com/wine_coolers--whynter_bwr-1662sd--wine_refrigerator-specs-and-profile" },
    ],
  },
  {
    brand: "Wine Enthusiast",
    models: [
      { model: "VinoView 28", capacity: 28, shelves: 6, source: "https://www.alphachooser.com/wine_coolers--wine_enthusiast_vinoview_28-bottle--wine_refrigerator-specs-and-profile" },
      { model: "Classic 92", capacity: 92, shelves: 9, source: "https://www.alphachooser.com/wine_refrigerators--wine_enthusiast_classic_92-bottle--wine_refrigerator-specs-and-profile" },
    ],
  },
];
