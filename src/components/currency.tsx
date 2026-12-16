"use client";

import { createContext, useContext } from "react";
import { SHEKEL, type CurrencySymbol } from "@/lib/currency";

const CurrencyContext = createContext<CurrencySymbol>(SHEKEL);

/** Around everything that shows or asks for prices of one cellar. Without it: shekels. */
export function CurrencyProvider({ symbol, children }: { symbol: CurrencySymbol; children: React.ReactNode }) {
  return <CurrencyContext value={symbol}>{children}</CurrencyContext>;
}

export const useCurrency = (): CurrencySymbol => useContext(CurrencyContext);
