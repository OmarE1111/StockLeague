import { api } from "./api.js";

// Dashboard: summary cards, a short watchlist with live prices,
// recent trades, and the user's leagues. Each section loads independently,
// so one failing request does not blank the whole page.
const WATCHLIST_PREVIEW = 5;
const ORDERS_PREVIEW = 5;

const money = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });

const el = {
  searchForm: document.getElementById("home-search-form"),
  searchInput: document.getElementById("home-search-input"),
  totalValue: document.getElementById("home-total-value"),
  cash: document.getElementById("home-cash"),
  positionCount: document.getElementById("home-position-count"),
  totalReturn: document.getElementById("home-total-return"),
  watchlistStatus: document.getElementById("home-watchlist-status"),
  watchlist: document.getElementById("home-watchlist"),
  ordersStatus: document.getElementById("home-orders-status"),
  orders: document.getElementById("home-orders"),
  serverStatus: document.getElementById("home-server-status"),
  leaguesStatus: document.getElementById("home-leagues-status"),
  leagues: document.getElementById("home-leagues"),
};

function signedMoney(value) {
  if (value > 0) {
    return `+${money.format(value)}`;
  }
  return money.format(value);
}

function signedPercent(value) {
  if (value > 0) {
    return `+${value.toFixed(2)}%`;
  }
  return `${value.toFixed(2)}%`;
}

function gainClass(value) {
  if (value > 0) {
    return "gain";
  }
  if (value < 0) {
    return "loss";
  }
  return "";
}

function span(text, className) {
  const element = document.createElement("span");
  element.textContent = text;
  if (className) {
    element.className = className;
  }
  return element;
}

function showStatus(element, text, isError) {
  element.textContent = text;
  if (isError) {
    element.className = "status-error";
  } else {
    element.className = "muted";
  }
  element.classList.remove("hidden");
}

el.searchForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const ticker = el.searchInput.value.trim().toUpperCase();
  if (ticker === "") {
    return;
  }
  window.location.href = `/stock.html?ticker=${encodeURIComponent(ticker)}`;
});

async function loadPortfolioSummary() {
  try {
    const portfolio = await api.get("/api/portfolio");
    el.totalValue.textContent = money.format(portfolio.totalValue);
    el.cash.textContent = money.format(portfolio.cash);
    el.positionCount.textContent = String(portfolio.positions.length);
    el.totalReturn.textContent = `${signedMoney(portfolio.totalReturn)} (${signedPercent(portfolio.totalReturnPercent)})`;
    el.totalReturn.className = `stat-value ${gainClass(portfolio.totalReturn)}`;
  } catch (err) {
    el.totalValue.textContent = "Unavailable";
    console.warn("Portfolio summary failed:", err.message);
  }
}

// One watchlist row; the price fills in when its quote arrives.
async function buildWatchlistRow(ticker) {
  const item = document.createElement("li");

  const link = document.createElement("a");
  link.href = `/stock.html?ticker=${encodeURIComponent(ticker)}`;
  link.className = "ticker";
  link.textContent = ticker;

  const priceBox = span("Loading...", "muted");
  item.append(link, priceBox);

  try {
    const quote = await api.get(`/api/stocks/${encodeURIComponent(ticker)}`);
    priceBox.replaceChildren(
      span(money.format(quote.price), ""),
      span(` ${signedPercent(quote.changePercent)}`, gainClass(quote.changePercent))
    );
    priceBox.className = "";
  } catch (err) {
    priceBox.textContent = "Price unavailable";
  }

  return item;
}

async function loadWatchlist() {
  try {
    const items = await api.get("/api/watchlist");
    if (items.length === 0) {
      showStatus(el.watchlistStatus, "Your watchlist is empty. Add stocks from the Stocks page.", false);
      return;
    }

    const preview = items.slice(0, WATCHLIST_PREVIEW);
    const rows = await Promise.all(preview.map((entry) => buildWatchlistRow(entry.ticker)));
    el.watchlist.replaceChildren(...rows);
    el.watchlistStatus.classList.add("hidden");
  } catch (err) {
    showStatus(el.watchlistStatus, `Could not load watchlist: ${err.message}`, true);
  }
}

async function loadOrders() {
  try {
    const orders = await api.get("/api/trades");
    if (orders.length === 0) {
      showStatus(el.ordersStatus, "No trades yet. Open a stock and click Trade to place your first order.", false);
      return;
    }

    const rows = orders.slice(0, ORDERS_PREVIEW).map((order) => {
      const item = document.createElement("li");
      let sideClass = "loss";
      if (order.side === "BUY") {
        sideClass = "gain";
      }
      const description = document.createElement("span");
      description.append(
        span(order.side, sideClass),
        span(` ${order.quantity} `, ""),
        span(order.ticker, "ticker"),
        span(` @ ${money.format(order.fillPrice)}`, "")
      );
      item.append(description, span(new Date(order.createdAt).toLocaleDateString(), "muted small"));
      return item;
    });
    el.orders.replaceChildren(...rows);
    el.ordersStatus.classList.add("hidden");
  } catch (err) {
    showStatus(el.ordersStatus, `Could not load trades: ${err.message}`, true);
  }
}

async function loadLeagues() {
  try {
    const leagues = await api.get("/api/leagues");
    if (leagues.length === 0) {
      showStatus(
        el.leaguesStatus,
        "You're not in a league yet. Create one and share the invite code with friends.",
        false
      );
      return;
    }

    const rows = leagues.slice(0, 3).map((league) => {
      const item = document.createElement("li");
      const link = document.createElement("a");
      link.href = `/leagues.html?id=${league.id}`;
      link.className = "ticker";
      link.textContent = league.name;

      const standing = document.createElement("span");
      standing.append(
        span(`#${league.yourRank} of ${league.memberCount} `, ""),
        span(signedPercent(league.yourReturnPercent), gainClass(league.yourReturnPercent))
      );
      item.append(link, standing);
      return item;
    });
    el.leagues.replaceChildren(...rows);
    el.leaguesStatus.classList.add("hidden");
  } catch (err) {
    showStatus(el.leaguesStatus, `Could not load leagues: ${err.message}`, true);
  }
}

async function loadServerStatus() {
  try {
    const health = await api.get("/api/health");
    el.serverStatus.textContent = `Server is up. Database: ${health.database}.`;
  } catch (err) {
    el.serverStatus.textContent = `Server problem: ${err.message}`;
    el.serverStatus.className = "small status-error";
  }
}

loadPortfolioSummary();
loadWatchlist();
loadOrders();
loadLeagues();
loadServerStatus();
