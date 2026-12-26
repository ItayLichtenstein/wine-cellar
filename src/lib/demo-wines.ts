/**
 * The demo cellar: one fridge of 5 shelves × 5 places, 23 bottles.
 * from / to = drinking window relative to the current year (null = none),
 * chosen for a mix of colours: past its window, best this year, ready, young.
 * photo = file name in public/demo (small) and scripts/demo-cellar/labels
 * (credits in scripts/demo-cellar/CREDITS.md). Also the public /demo page.
 */
type Wine = {
  shelf: number;
  slot: number;
  winery: string;
  name: string;
  type: "red" | "white" | "sparkling" | "dessert";
  year: number | null;
  from: number | null;
  to: number | null;
  country: string;
  region: string;
  grape: string | null;
  photo: string;
};

export const SHELVES = 5;

export const WINES: Wine[] = [
  { shelf: 1, slot: 1, winery: "Château Cheval Blanc", name: "Saint-Émilion Grand Cru", type: "red", year: 1989, from: -15, to: 4, country: "France", region: "Bordeaux", grape: "Cabernet Franc, Merlot", photo: "cheval-blanc" },
  { shelf: 1, slot: 2, winery: "Petrus", name: "Pomerol", type: "red", year: 1973, from: -30, to: -3, country: "France", region: "Bordeaux", grape: "Merlot", photo: "petrus" },
  { shelf: 1, slot: 3, winery: "Château Latour", name: "Grand Vin", type: "red", year: 1985, from: -15, to: 6, country: "France", region: "Bordeaux", grape: "Cabernet Sauvignon, Merlot", photo: "chateau-latour" },
  { shelf: 1, slot: 4, winery: "Château Mouton Rothschild", name: "Pauillac", type: "red", year: 1991, from: -12, to: 2, country: "France", region: "Bordeaux", grape: "Cabernet Sauvignon, Merlot", photo: "mouton-rothschild" },
  { shelf: 1, slot: 5, winery: "Château Margaux", name: "Grand Vin", type: "red", year: 2010, from: 2, to: 30, country: "France", region: "Bordeaux", grape: "Cabernet Sauvignon, Merlot", photo: "chateau-margaux" },

  { shelf: 2, slot: 1, winery: "Gaja", name: "Sorì San Lorenzo", type: "red", year: 2016, from: 2, to: 20, country: "Italy", region: "Piedmont", grape: "Nebbiolo", photo: "gaja" },
  { shelf: 2, slot: 2, winery: "Ornellaia", name: "Bolgheri Superiore", type: "red", year: 1997, from: -10, to: 3, country: "Italy", region: "Tuscany", grape: "Cabernet Sauvignon, Merlot", photo: "ornellaia" },
  { shelf: 2, slot: 3, winery: "Antinori", name: "Tignanello", type: "red", year: 2003, from: -8, to: 0, country: "Italy", region: "Tuscany", grape: "Sangiovese", photo: "tignanello" },
  { shelf: 2, slot: 4, winery: "Tenuta San Guido", name: "Sassicaia", type: "red", year: 1982, from: -20, to: 4, country: "Italy", region: "Tuscany", grape: "Cabernet Sauvignon", photo: "sassicaia" },
  { shelf: 2, slot: 5, winery: "Château Lynch-Bages", name: "Pauillac", type: "red", year: 2016, from: 3, to: 25, country: "France", region: "Bordeaux", grape: "Cabernet Sauvignon, Merlot", photo: "lynch-bages" },

  { shelf: 3, slot: 1, winery: "Penfolds", name: "Grange", type: "red", year: 1999, from: -6, to: 10, country: "Australia", region: "South Australia", grape: "Shiraz", photo: "penfolds-grange" },
  { shelf: 3, slot: 2, winery: "Ridge", name: "Monte Bello", type: "red", year: 2017, from: 1, to: 20, country: "USA", region: "Santa Cruz Mountains", grape: "Cabernet Sauvignon", photo: "ridge-monte-bello" },
  { shelf: 3, slot: 3, winery: "Opus One", name: "Napa Valley", type: "red", year: 1997, from: -10, to: 1, country: "USA", region: "Napa Valley", grape: "Cabernet Sauvignon", photo: "opus-one" },
  { shelf: 3, slot: 4, winery: "Vega Sicilia", name: "Único", type: "red", year: 2000, from: -6, to: 10, country: "Spain", region: "Ribera del Duero", grape: "Tempranillo", photo: "vega-sicilia" },
  { shelf: 3, slot: 5, winery: "Biondi-Santi", name: "Brunello di Montalcino", type: "red", year: 2015, from: 0, to: 20, country: "Italy", region: "Tuscany", grape: "Sangiovese", photo: "biondi-santi" },

  { shelf: 4, slot: 2, winery: "Recanati", name: "Sauvignon Blanc", type: "white", year: 2024, from: -1, to: 1, country: "Israel", region: "Galilee", grape: "Sauvignon Blanc", photo: "recanati" },
  { shelf: 4, slot: 4, winery: "Marqués de Riscal", name: "Rioja Gran Reserva", type: "red", year: 2015, from: -2, to: 8, country: "Spain", region: "Rioja", grape: "Tempranillo", photo: "marques-de-riscal" },
  { shelf: 4, slot: 5, winery: "Château Musar", name: "Rouge", type: "red", year: 1999, from: -10, to: 8, country: "Lebanon", region: "Bekaa Valley", grape: "Cabernet Sauvignon, Cinsault, Carignan", photo: "chateau-musar" },

  { shelf: 5, slot: 1, winery: "Château d'Yquem", name: "Sauternes", type: "dessert", year: 1999, from: -10, to: 30, country: "France", region: "Bordeaux", grape: "Sémillon, Sauvignon Blanc", photo: "yquem" },
  { shelf: 5, slot: 2, winery: "Moët & Chandon", name: "Dom Pérignon", type: "sparkling", year: 2013, from: -2, to: 10, country: "France", region: "Champagne", grape: "Chardonnay, Pinot Noir", photo: "dom-perignon" },
  { shelf: 5, slot: 3, winery: "Veuve Clicquot", name: "Brut", type: "sparkling", year: null, from: null, to: null, country: "France", region: "Champagne", grape: "Pinot Noir, Chardonnay", photo: "veuve-clicquot" },
  { shelf: 5, slot: 4, winery: "Dr. Loosen", name: "Riesling Beerenauslese", type: "dessert", year: 2006, from: -8, to: 15, country: "Germany", region: "Mosel", grape: "Riesling", photo: "dr-loosen" },
  { shelf: 5, slot: 5, winery: "Cloudy Bay", name: "Sauvignon Blanc", type: "white", year: 2024, from: -1, to: 0, country: "New Zealand", region: "Marlborough", grape: "Sauvignon Blanc", photo: "cloudy-bay" },
];
