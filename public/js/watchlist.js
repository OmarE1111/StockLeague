import { api } from "./api.js";

const form = document.getElementById("watchlist-form");
const tickerInput = document.getElementById("ticker-input");
const message = document.getElementById("watchlist-message");
const status = document.getElementById("watchlist-status");
const list = document.getElementById("watchlist-list");

let watchlistTickers = new Set();

function showMessage(text, isError = false) {
  message.textContent = text;
  message.className = isError ? "message status-error" : "message status-ok";
}

function formatMoney(value) {
  if (typeof value !== "number") return "Price unavailable";
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
  }).format(value);
}

async function createWatchlistRow(item) {
  const row = document.createElement("div");
  row.className = "row";
  row.style.justifyContent = "space-between";
  row.style.alignItems = "center";
  row.style.marginTop = "0.65rem";

  const stockInfo = document.createElement("div");

  const tickerLink = document.createElement("a");
  tickerLink.href = `/stock.html?ticker=${encodeURIComponent(item.ticker)}`;
  tickerLink.textContent = item.ticker;
  tickerLink.className = "ticker";

  const quoteText = document.createElement("span");
  quoteText.className = "muted small";
  quoteText.style.marginLeft = "0.75rem";
  quoteText.textContent = "Loading quote...";

  stockInfo.append(tickerLink, quoteText);

  const removeButton = document.createElement("button");
  removeButton.type = "button";
  removeButton.className = "btn";
  removeButton.textContent = "Remove";

  removeButton.addEventListener("click", async () => {
    removeButton.disabled = true;

    try {
      await api.delete(`/api/watchlist/${encodeURIComponent(item.ticker)}`);
      showMessage(`${item.ticker} removed from your watchlist.`);
      await loadWatchlist();
    } catch (err) {
      showMessage(err.message, true);
      removeButton.disabled = false;
    }
  });

  row.append(stockInfo, removeButton);

  // Load each quote independently so one unavailable stock does not block the page.
  try {
    const quote = await api.get(`/api/stocks/${encodeURIComponent(item.ticker)}`);
    const change = typeof quote.changePercent === "number" ? quote.changePercent : null;

    if (change === null) {
      quoteText.textContent = formatMoney(quote.price);
    } else {
      const sign = change >= 0 ? "+" : "";
      quoteText.textContent = `${formatMoney(quote.price)} (${sign}${change.toFixed(2)}%)`;
      quoteText.className = change >= 0 ? "gain small" : "loss small";
    }
  } catch {
    quoteText.textContent = "Quote unavailable";
  }

  return row;
}

async function loadWatchlist() {
  status.textContent = "Loading watchlist...";
  status.className = "muted";
  list.replaceChildren();
  watchlistTickers = new Set();

  try {
    const items = await api.get("/api/watchlist");

    if (items.length === 0) {
      status.textContent = "Your watchlist is empty.";
      return;
    }

    watchlistTickers = new Set(items.map((item) => item.ticker));
    status.textContent = `${items.length} saved ${items.length === 1 ? "stock" : "stocks"}.`;

    for (const item of items) {
      const row = await createWatchlistRow(item);
      list.appendChild(row);
    }
  } catch (err) {
    status.textContent = err.message;
    status.className = "status-error";
  }
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();

  const ticker = tickerInput.value.trim().toUpperCase();

  if (!ticker) {
    showMessage("Enter a ticker first.", true);
    return;
  }

  if (!/^[A-Z][A-Z.-]{0,9}$/.test(ticker)) {
    showMessage("Enter a valid ticker, such as AAPL.", true);
    return;
  }

  if (watchlistTickers.has(ticker)) {
    showMessage(`${ticker} is already in your watchlist.`, true);
    return;
  }

  const submitButton = form.querySelector("button[type='submit']");
  submitButton.disabled = true;

  try {
    // Verify that the ticker has a usable Finnhub quote before saving it.
    await api.get(`/api/stocks/${encodeURIComponent(ticker)}`);
    await api.post("/api/watchlist", { ticker });

    tickerInput.value = "";
    showMessage(`${ticker} added to your watchlist.`);
    await loadWatchlist();
  } catch (err) {
    showMessage(err.message, true);
  } finally {
    submitButton.disabled = false;
  }
});

loadWatchlist();
