// This service connects the rest of the application to Finnhub.
// Routes and portfolio code receive normalized data instead of raw API responses.

import { httpError } from "../utils/httpError.js";

const FINNHUB_URL =
  process.env.FINNHUB_BASE_URL || "https://finnhub.io/api/v1";

// Cache provider responses briefly to reduce duplicate API requests.
const QUOTE_CACHE_MS = 15 * 1000;
const NEWS_CACHE_MS = 15 * 60 * 1000;
const quoteCache = new Map();
const newsCache = new Map();

// Shared Finnhub response handling for endpoints that return JSON.
// It turns provider status codes into consistent application errors.
async function fetchMarketData(url, failureMessage) {
  const response = await fetch(url);

  if (response.status === 429) {
    throw httpError(503, "Market data rate limit reached. Try again in a minute.");
  }

  if (!response.ok) {
    throw httpError(502, `${failureMessage} (${response.status})`);
  }

  return response.json();
}

// Stop before a provider call if no Finnhub API key is configured.
function requireApiKey() {
  const apiKey = process.env.FINNHUB_API_KEY;
  if (!apiKey) {
    throw httpError(500, "FINNHUB_API_KEY is missing from .env");
  }
  return apiKey;
}

// Convert any ticker input into one safe, uppercase format.
// The regular expression rejects spaces and unexpected symbols.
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

// Search by company name or ticker symbol.
// Empty searches stop locally instead of calling Finnhub.
export async function searchSymbols(query) {
  const cleanQuery = query?.trim();

  if (!cleanQuery) {
    return [];
  }

  const apiKey = requireApiKey();

  const url = new URL(`${FINNHUB_URL}/search`);
  url.searchParams.set("q", cleanQuery);
  url.searchParams.set("token", apiKey);

  const response = await fetch(url);

  if (response.status === 429) {
    throw httpError(503, "Market data rate limit reached. Try again in a minute.");
  }

  if (!response.ok) {
    throw httpError(502, `Market data search failed (${response.status})`);
  }

  const data = await response.json();

  // Filter unrelated instruments and return only common-stock fields.
  return (data.result ?? [])
    .filter((item) => item.type === "Common Stock")
    .map((item) => ({
      symbol: item.symbol,
      name: item.description,
      exchange: item.exchange,
    }));
}

// Get and normalize the latest quote for one ticker.
// A short process-local cache prevents repeated identical quote calls.
export async function getQuote(rawTicker) {
  const ticker = normalizeTicker(rawTicker);

  const cached = quoteCache.get(ticker);
  if (cached && Date.now() - cached.savedAt < QUOTE_CACHE_MS) {
    return cached.quote;
  }

  const apiKey = requireApiKey();

  const url = new URL(`${FINNHUB_URL}/quote`);
  url.searchParams.set("symbol", ticker);
  url.searchParams.set("token", apiKey);

  const response = await fetch(url);

  if (response.status === 429) {
    throw httpError(503, "Market data rate limit reached. Try again in a minute.");
  }

  if (!response.ok) {
    throw httpError(502, `Market data request failed (${response.status})`);
  }

  const data = await response.json();

  // Finnhub returns c=0 or an all-zero object when no usable price exists.
  if (!data || typeof data.c !== "number" || data.c <= 0) {
    throw httpError(404, `No price found for ${ticker}`);
  }

  let asOf = null;
  if (typeof data.t === "number") {
    asOf = new Date(data.t * 1000).toISOString();
  }

  // Keep provider field names internal and expose one stable app format.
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

  quoteCache.set(ticker, { quote, savedAt: Date.now() });
  return quote;
}

// This endpoint is kept as an honest placeholder for frontend compatibility.
// Candlestick history is unavailable on the current Finnhub plan.
export async function getHistory(rawTicker, rawRange = "1M") {
  normalizeTicker(rawTicker);

  throw httpError(
    503,
    "Historical price data is unavailable with the current Finnhub plan"
  );
}

// Get recent Finnhub company-news articles for one ticker.
// News is normalized to a small app-facing object and cached briefly.
export async function getNews(rawTicker) {
  const ticker = normalizeTicker(rawTicker);

  const cached = newsCache.get(ticker);
  let news;

  if (cached && Date.now() - cached.savedAt < NEWS_CACHE_MS) {
    news = cached.news;
  } else {
    const apiKey = requireApiKey();
    const to = new Date();
    const from = new Date(to);
    from.setUTCDate(from.getUTCDate() - 7);

    const url = new URL(`${FINNHUB_URL}/company-news`);
    url.searchParams.set("symbol", ticker);
    url.searchParams.set("from", from.toISOString().slice(0, 10));
    url.searchParams.set("to", to.toISOString().slice(0, 10));
    url.searchParams.set("token", apiKey);

    const data = await fetchMarketData(url, "Market news request failed");

    if (!Array.isArray(data)) {
      throw httpError(502, `Invalid market news response for ${ticker}`);
    }

    news = data.slice(0, 20).map((item) => ({
      id: item.id,
      category: item.category,
      datetime: item.datetime,
      headline: item.headline,
      image: item.image,
      related: item.related,
      source: item.source,
      summary: item.summary,
      url: item.url,
    }));

    newsCache.set(ticker, { news, savedAt: Date.now() });
  }

  return news;
}