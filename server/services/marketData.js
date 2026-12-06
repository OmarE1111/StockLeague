import { httpError } from "../utils/httpError.js";

const FINNHUB_URL =
  process.env.FINNHUB_BASE_URL || "https://finnhub.io/api/v1";

const QUOTE_CACHE_MS = 15 * 1000;
const quoteCache = new Map();

function requireApiKey() {
  const apiKey = process.env.FINNHUB_API_KEY;
  if (!apiKey) {
    throw httpError(500, "FINNHUB_API_KEY is missing from .env");
  }
  return apiKey;
}

export function normalizeTicker(rawTicker) {
  if (typeof rawTicker !== "string") {
    throw httpError(400, "Ticker is required");
  }

  const ticker = rawTicker.trim().toUpperCase();

  if (!/^[A-Z][A-Z.-]{0,9}$/.test(ticker)) {
    throw httpError(400, `"${rawTicker}" is not a valid ticker`);
  }

  return ticker;
}

export async function searchSymbols(query) {
  const cleanQuery = query?.trim(); // Remove leading/trailing whitespace

  if (!cleanQuery) {
    // If the query is empty, return without calling Finnhub.
    return [];
  }

  const apiKey = requireApiKey();

  const url = new URL(`${FINNHUB_URL}/search`);
  url.searchParams.set("q", cleanQuery); // Set the search query
  url.searchParams.set("token", apiKey); // Set the API key

  const response = await fetch(url);

  if (response.status === 429) {
    throw httpError(
      503,
      "Market data rate limit reached. Try again in a minute."
    );
  }

  if (!response.ok) {
    // Throw an error for unsuccessful responses from Finnhub.
    throw httpError(
      502,
      `Market data search failed (${response.status})`
    );
  }

  const data = await response.json();

  return (data.result ?? []) // Return an empty array if no results exist
    .filter((item) => item.type === "Common Stock") // Keep common stocks only
    .map((item) => ({
      symbol: item.symbol,
      name: item.description,
      exchange: item.exchange,
    }));
}

export async function getQuote(rawTicker) {
  const ticker = normalizeTicker(rawTicker);

  const cached = quoteCache.get(ticker);

  if (cached && Date.now() - cached.savedAt < QUOTE_CACHE_MS) {
    return cached.quote;
  }

  const apiKey = requireApiKey();

  const url = new URL(`${FINNHUB_URL}/quote`);
  url.searchParams.set("symbol", ticker); // Set the requested ticker
  url.searchParams.set("token", apiKey); // Set the API key

  const response = await fetch(url);

  if (response.status === 429) {
    throw httpError(
      503,
      "Market data rate limit reached. Try again in a minute."
    );
  }

  if (!response.ok) {
    throw httpError(
      502,
      `Market data request failed (${response.status})`
    );
  }

  const data = await response.json();

  if (!data || typeof data.c !== "number" || data.c <= 0) {
    throw httpError(404, `No price found for ${ticker}`);
  }

  let asOf = null;
  if (typeof data.t === "number") {
    asOf = new Date(data.t * 1000).toISOString();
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
    asOf,
  };

  quoteCache.set(ticker, {
    quote,
    savedAt: Date.now(),
  });

  return quote;
}