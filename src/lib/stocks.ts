import type { StockQuote } from "./types";

const SYMBOL_ALIASES: Record<string, string> = {
  RELIANCE: "RELIANCE.NS",
  TCS: "TCS.NS",
  INFY: "INFY.NS",
  INFOSYS: "INFY.NS",
  HDFCBANK: "HDFCBANK.NS",
  ICICIBANK: "ICICIBANK.NS",
  TATAMOTORS: "TATAMOTORS.NS",
  ZOMATO: "ETERNAL.NS",
  NIFTY: "^NSEI",
  NIFTY50: "^NSEI",
  SENSEX: "^BSESN",
  APPLE: "AAPL",
  NVIDIA: "NVDA",
  TESLA: "TSLA",
  GOOGLE: "GOOGL",
  ALPHABET: "GOOGL",
  MICROSOFT: "MSFT",
  META: "META",
  AMAZON: "AMZN",
};

export function normalizeSymbol(raw: string): string {
  const cleaned = raw.trim().toUpperCase().replace(/[^A-Z0-9.^=-]/g, "");
  return SYMBOL_ALIASES[cleaned] || cleaned;
}

export async function fetchStockQuote(rawSymbol: string): Promise<StockQuote> {
  const symbol = normalizeSymbol(rawSymbol);
  if (!symbol) {
    throw new Error("Please provide a valid stock ticker symbol.");
  }

  const endpoint = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?interval=1d&range=5d`;
  const res = await fetch(endpoint, {
    headers: {
      "User-Agent": "Mozilla/5.0 (compatible; UltronAI/1.0)",
      Accept: "application/json",
    },
    cache: "no-store",
  });

  if (!res.ok) {
    throw new Error(`Could not fetch quote for ${symbol} (HTTP ${res.status}).`);
  }

  const json = (await res.json()) as {
    chart?: {
      result?: Array<{
        meta?: {
          symbol?: string;
          shortName?: string;
          longName?: string;
          currency?: string;
          regularMarketPrice?: number;
          chartPreviousClose?: number;
          previousClose?: number;
          regularMarketDayHigh?: number;
          regularMarketDayLow?: number;
          exchangeName?: string;
          marketState?: string;
        };
      }>;
      error?: { description?: string };
    };
  };

  const meta = json.chart?.result?.[0]?.meta;
  if (!meta || typeof meta.regularMarketPrice !== "number") {
    throw new Error(
      json.chart?.error?.description ||
        `Ticker "${symbol}" not found. Try AAPL, NVDA, RELIANCE.NS, or TCS.NS.`
    );
  }

  const price = meta.regularMarketPrice;
  const previousClose = meta.previousClose ?? meta.chartPreviousClose ?? price;
  const change = price - previousClose;
  const changePercent = previousClose ? (change / previousClose) * 100 : 0;
  const dayHigh = meta.regularMarketDayHigh ?? price;
  const dayLow = meta.regularMarketDayLow ?? price;
  const currency = meta.currency || "USD";

  const direction = change > 0 ? "up" : change < 0 ? "down" : "flat";
  const absPct = Math.abs(changePercent).toFixed(2);
  const spread = dayHigh > dayLow ? ((dayHigh - dayLow) / price) * 100 : 0;

  let momentum = "relatively steady intraday movement";
  if (Math.abs(changePercent) >= 3) {
    momentum = "notably elevated momentum today";
  } else if (Math.abs(changePercent) >= 1.2) {
    momentum = "moderate directional movement today";
  } else if (spread >= 2.5) {
    momentum = "wide intraday range despite a modest net move";
  }

  const analysis = `${meta.shortName || symbol} is trading ${direction} ${absPct}% versus prior close (${previousClose.toFixed(2)} ${currency}), showing ${momentum}. Intraday range: ${dayLow.toFixed(2)} – ${dayHigh.toFixed(2)} ${currency}.`;

  return {
    symbol: meta.symbol || symbol,
    shortName: meta.shortName || meta.longName || symbol,
    currency,
    price,
    previousClose,
    change,
    changePercent,
    dayHigh,
    dayLow,
    exchange: meta.exchangeName || "Market",
    marketState: meta.marketState,
    fetchedAt: new Date().toISOString(),
    analysis,
    disclaimer: "Informational market snapshot only — not financial advice.",
  };
}
