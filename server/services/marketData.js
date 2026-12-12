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

// Price history comes from Twelve Data, because Finnhub's free plan has none.
// Results are cached for an hour to stay inside the free plan's daily limit.
const TWELVE_DATA_URL = process.env.TWELVE_DATA_BASE_URL || "https://api.twelvedata.com";
const HISTORY_CACHE_MS = 60 * 60 * 1000;
const historyCache = new Map();
const HISTORY_RANGES = {
  "1W": 5,
  "1M": 22,
  "3M": 63,
  "6M": 126,
  "1Y": 252,
};

// Daily closing prices for a ticker over a range, oldest first: { ticker, range, points }.
// Twelve Data reports errors inside a 200 response, so status "error" is checked too.
export async function getHistory(rawTicker, rawRange = "1M") {
  const ticker = normalizeTicker(rawTicker);

  let range = "1M";
  if (typeof rawRange === "string" && rawRange !== "") {
    range = rawRange.toUpperCase();
  }
  const outputSize = HISTORY_RANGES[range];
  if (!outputSize) {
    throw httpError(400, "Range must be 1W, 1M, 3M, 6M or 1Y");
  }

  const cacheKey = `${ticker}:${range}`;
  const cached = historyCache.get(cacheKey);
  if (cached && Date.now() - cached.savedAt < HISTORY_CACHE_MS) {
    return cached.history;
  }

  const apiKey = process.env.TWELVE_DATA_API_KEY;
  if (!apiKey) {
    throw httpError(500, "TWELVE_DATA_API_KEY is missing from .env");
  }

  const url = new URL(`${TWELVE_DATA_URL}/time_series`);
  url.searchParams.set("symbol", ticker);
  url.searchParams.set("interval", "1day");
  url.searchParams.set("outputsize", String(outputSize));
  url.searchParams.set("apikey", apiKey);

  const response = await fetch(url);
  if (response.status === 429) {
    throw httpError(503, "Price history rate limit reached. Try again in a minute.");
  }
  if (!response.ok) {
    throw httpError(502, `Price history request failed (${response.status})`);
  }

  const data = await response.json();
  if (data.status === "error") {
    if (data.code === 429) {
      throw httpError(503, "Price history rate limit reached. Try again in a minute.");
    }
    if (data.code === 400 || data.code === 404) {
      throw httpError(404, `No price history found for ${ticker}`);
    }
    throw httpError(502, "Price history provider returned an error");
  }
  if (!Array.isArray(data.values) || data.values.length === 0) {
    throw httpError(404, `No price history found for ${ticker}`);
  }

  const points = data.values
    .map((bar) => ({ date: String(bar.datetime).slice(0, 10), value: Number(bar.close) }))
    .filter((point) => Number.isFinite(point.value))
    .reverse();

  const history = { ticker, range, points };
  historyCache.set(cacheKey, { history, savedAt: Date.now() });
  return history;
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