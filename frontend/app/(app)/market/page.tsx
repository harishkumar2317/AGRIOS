import type { Metadata } from "next";
import { MarketView } from "@/components/market/market-view";

export const metadata: Metadata = {
  title: "Market Intelligence",
  description:
    "Modal prices, price history and market comparisons from AGMARKNET / data.gov.in — with sample data clearly labelled.",
};

/**
 * Market intelligence module. All requests run on the client through `useApi`
 * (cacheComponents: true forbids uncached fetches in server components).
 */
export default function MarketPage() {
  return <MarketView />;
}
