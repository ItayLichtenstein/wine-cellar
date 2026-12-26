"use client";

import { CellarView } from "@/app/cellar-view";
import { GuestBottleSheet } from "@/app/shared/guest-bottle-sheet";
import { FridgePreview } from "@/components/fridge-preview";
import { useLocale } from "@/i18n/provider";
import { drinkNow } from "@/lib/bottle-list";
import { fromSharedCellar, type SharedCellarJson } from "@/lib/shared-cellar";

/** The same view a guest with a view link gets, over the sample bottles. `year` is the server's, so both draw the same colours. */
export function DemoView({ json, year }: { json: SharedCellarJson; year: number }) {
  const cellar = fromSharedCellar(json, year, useLocale());
  return (
    <CellarView
      fridges={cellar.fridges}
      loose={cellar.loose}
      drinkNow={drinkNow(cellar.bottles)}
      canEdit={false}
      sheet={(id, close) => {
        const b = cellar.bottles.find((x) => x.id === id);
        return b ? <GuestBottleSheet bottle={b} showPrice={false} onClose={close} /> : null;
      }}
    />
  );
}

/** Two shelves of it, as a picture on the sign-in page. */
export function DemoPeek({ json, year }: { json: SharedCellarJson; year: number }) {
  const cellar = fromSharedCellar(json, year, useLocale());
  return <FridgePreview shelves={cellar.fridges[0].shelves.slice(0, 2)} small />;
}
