import { api } from "./api.js";
import { renderLineChart } from "./lineChart.js";

const searchForm = document.getElementById("stock-search-form");
const searchInput = document.getElementById("stock-search-input");
const searchMessage = document.getElementById("stock-search-message");
const searchResults = document.getElementById("stock-search-results");
const detailSection = document.getElementById("stock-detail-section");
const detailStatus = document.getElementById("stock-detail-status");
const detail = document.getElementById("stock-detail");
const tickerElement = document.getElementById("stock-ticker");
const priceElement = document.getElementById("stock-price");
const changeElement = document.getElementById("stock-change");
const openElement = document.getElementById("stock-open");
const highElement = document.getElementById("stock-high");
const lowElement = document.getElementById("stock-low");
const closeElement = document.getElementById("stock-close");
const addWatchlistButton = document.getElementById("add-watchlist-button");
const tradeButton = document.getElementById("trade-button");
const newsStatus = document.getElementById("stock-news-status");
const newsList = document.getElementById("stock-news");

let selectedTicker = null;
let chartRange = "1M";
let chartPoints = [];
let chartRequest = 0;

const CHART_HEIGHT = 260;
const chartSvg = document.getElementById("price-chart");
const chartWrap = document.getElementById("price-chart-wrap");
const chartTooltip = document.getElementById("price-chart-tooltip");
const chartChange = document.getElementById("price-chart-change");
const rangeButtons = document.querySelectorAll(".range-btn");

function formatMoney(value) {
  if (typeof value !== "number") return "—";
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
  }).format(value);
}

function setSearchMessage(text, isError = false) {
  searchMessage.textContent = text;
  searchMessage.className = isError ? "message status-error" : "message muted";
}

function setDetailMessage(text, isError = false) {
  detailStatus.textContent = text;
  detailStatus.className = isError ? "status-error" : "muted";
}

async function loadStock(ticker) {
  selectedTicker = ticker.toUpperCase();
  const encodedTicker = encodeURIComponent(selectedTicker);
  tradeButton.href = `/portfolio.html?ticker=${encodedTicker}`;

  detail.classList.add("hidden");
  setDetailMessage(`Loading ${selectedTicker}...`);
  newsStatus.textContent = "Loading news...";
  newsStatus.className = "muted";
  newsList.replaceChildren();
  addWatchlistButton.disabled = true;

  try {
    const [quote, news] = await Promise.all([
      api.get(`/api/stocks/${encodedTicker}`),
      api.get(`/api/stocks/${encodedTicker}/news`).catch((err) => {
        newsStatus.textContent = err.message;
        newsStatus.className = "status-error";
        return null;
      }),
    ]);

    tickerElement.textContent = `${quote.ticker}`;
    priceElement.textContent = formatMoney(quote.price);

    const change = typeof quote.change === "number" ? quote.change : null;
    const changePercent = typeof quote.changePercent === "number" ? quote.changePercent : null;

    if (change !== null && changePercent !== null) {
      const sign = change >= 0 ? "+" : "";
      changeElement.textContent = `${sign}${change.toFixed(2)} (${sign}${changePercent.toFixed(2)}%)`;
      changeElement.className = change >= 0 ? "small gain" : "small loss";
    } else {
      changeElement.textContent = "Change unavailable";
      changeElement.className = "small muted";
    }

    openElement.textContent = formatMoney(quote.open);
    highElement.textContent = formatMoney(quote.high);
    lowElement.textContent = formatMoney(quote.low);
    closeElement.textContent = formatMoney(quote.previousClose);

    detailStatus.textContent = "";
    detail.classList.remove("hidden");
    loadPriceHistory(quote.ticker);

    if (news) {
      renderNews(news);
    }

    const url = new URL(window.location.href);
    url.searchParams.set("ticker", selectedTicker);
    window.history.replaceState({}, "", url);
  } catch (err) {
    setDetailMessage(err.message, true);
  } finally {
    addWatchlistButton.disabled = false;
  }
}

function drawPriceChart() {
  const result = renderLineChart({
    svg: chartSvg,
    wrap: chartWrap,
    tooltip: chartTooltip,
    points: chartPoints,
    height: CHART_HEIGHT,
  });
  if (!result) {
    return;
  }
  let sign = "";
  let className = "chart-change loss";
  if (result.change >= 0) {
    sign = "+";
    className = "chart-change gain";
  }
  chartChange.textContent = `${sign}${formatMoney(result.change)} (${sign}${result.changePercent.toFixed(2)}%) over this period`;
  chartChange.className = className;
}

// Loads closing prices for the selected range. requestId ignores a slow,
// older response if the user has already switched stock or range.
async function loadPriceHistory(ticker) {
  chartRequest = chartRequest + 1;
  const requestId = chartRequest;
  chartChange.textContent = "Loading price history...";
  chartChange.className = "chart-change muted";
  chartPoints = [];
  drawPriceChart();

  try {
    const history = await api.get(
      `/api/stocks/${encodeURIComponent(ticker)}/history?range=${encodeURIComponent(chartRange)}`
    );
    if (requestId !== chartRequest) {
      return;
    }
    chartPoints = history.points;
    drawPriceChart();
  } catch (err) {
    if (requestId !== chartRequest) {
      return;
    }
    chartChange.textContent = `Price history unavailable: ${err.message}`;
    chartChange.className = "chart-change muted";
  }
}

for (const button of rangeButtons) {
  button.addEventListener("click", () => {
    chartRange = button.dataset.range;
    for (const other of rangeButtons) {
      if (other === button) {
        other.classList.add("active");
      } else {
        other.classList.remove("active");
      }
    }
    if (selectedTicker) {
      loadPriceHistory(selectedTicker);
    }
  });
}

let resizeTimer = null;
window.addEventListener("resize", () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(drawPriceChart, 150);
});

function renderNews(news) {
  newsList.replaceChildren();

  if (!Array.isArray(news) || news.length === 0) {
    newsStatus.textContent = "No recent news found.";
    newsStatus.className = "muted";
    return;
  }

  newsStatus.textContent = `${news.length} recent ${news.length === 1 ? "article" : "articles"}.`;
  newsStatus.className = "muted";

  for (const article of news.slice(0, 10)) {
    const articleElement = document.createElement("article");
    articleElement.className = "card";

    const link = document.createElement("a");
    link.href = article.url;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.textContent = article.headline || "Untitled article";

    const source = document.createElement("p");
    source.className = "muted small";
    source.textContent = article.source ? `Source: ${article.source}` : "";

    const summary = document.createElement("p");
    summary.textContent = article.summary || "";

    articleElement.append(link, source, summary);
    newsList.appendChild(articleElement);
  }
}

searchForm.addEventListener("submit", async (event) => {
  event.preventDefault();

  const query = searchInput.value.trim();
  if (!query) {
    setSearchMessage("Enter a company name or ticker.", true);
    return;
  }

  const button = searchForm.querySelector("button[type='submit']");
  button.disabled = true;
  setSearchMessage("Searching...");
  searchResults.replaceChildren();

  try {
    const results = await api.get(`/api/stocks/search?q=${encodeURIComponent(query)}`);

    if (results.length === 0) {
      setSearchMessage("No matching stocks found.");
      return;
    }

    setSearchMessage(`${results.length} result${results.length === 1 ? "" : "s"}.`);

    for (const result of results.slice(0, 10)) {
      const buttonElement = document.createElement("button");
      buttonElement.type = "button";
      buttonElement.className = "btn";
      buttonElement.style.margin = "0.35rem 0.35rem 0 0";
      buttonElement.textContent = `${result.symbol} — ${result.name}`;
      buttonElement.addEventListener("click", () => loadStock(result.symbol));
      searchResults.appendChild(buttonElement);
    }
  } catch (err) {
    setSearchMessage(err.message, true);
  } finally {
    button.disabled = false;
  }
});

addWatchlistButton.addEventListener("click", async () => {
  if (!selectedTicker) return;

  addWatchlistButton.disabled = true;

  try {
    await api.post("/api/watchlist", { ticker: selectedTicker });
    setDetailMessage(`${selectedTicker} added to your watchlist.`);
  } catch (err) {
    setDetailMessage(err.message, true);
  } finally {
    addWatchlistButton.disabled = false;
  }
});

const initialTicker = new URL(window.location.href).searchParams.get("ticker");
if (initialTicker) {
  searchInput.value = initialTicker;
  loadStock(initialTicker);
}
