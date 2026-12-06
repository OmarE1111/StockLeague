import { httpError } from "../utils/httpError.js";

const FINNHUB_BASE_URL = process.env.FINNHUB_BASE_URL || "https://finnhub.io/api/v1";
const QUOTE_CACHE_MS = 15 * 1000;
const quoteCache = new Map();

export function normalizeTicker(raw) {
  if (typeof raw !== "string") {
    throw httpError(400, "Ticker is required");
  }
  const ticker = raw.trim().toUpperCase();
  if (!/^[A-Z][A-Z.-]{0,9}$/.test(ticker)) {
    throw httpError(400, `"${raw}" is not a valid ticker`);
  }
  return ticker;
}

export async function getQuote(rawTicker) {
  const ticker = normalizeTicker(rawTicker);

  const cached = quoteCache.get(ticker);
  if (cached && Date.now() - cached.savedAt < QUOTE_CACHE_MS) {
    return cached.quote;
  }

  const apiKey = process.env.FINNHUB_API_KEY;
  if (!apiKey) {
    throw httpError(500, "FINNHUB_API_KEY is missing from .env");
  }

  const url = `${FINNHUB_BASE_URL}/quote?symbol=${encodeURIComponent(ticker)}&token=${apiKey}`;
  const response = await fetch(url);

  if (response.status === 429) {
    throw httpError(503, "Market data rate limit reached. Try again in a minute.");
  }
  if (!response.ok) {
    throw httpError(502, `Market data request failed (${response.status})`);
  }

  const data = await response.json();
  if (!data || typeof data.c !== "number" || data.c <= 0) {
    throw httpError(404, `No price found for ${ticker}`);
  }

  const quote = {
    ticker,
    price: data.c,
    change: data.d,
    changePercent: data.dp,
    open: data.o,
    high: data.h,
    low: data.l,
    previousClose: data.pc,
    asOf: new Date(data.t * 1000).toISOString(),
  };

  quoteCache.set(ticker, { quote, savedAt: Date.now() });
  return quote;
}

export async function searchSymbols(query) {
  throw new Error(`searchSymbols(${query}) is not implemented yet`);
}
