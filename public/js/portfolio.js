import { api } from "./api.js";
import { renderLineChart } from "./lineChart.js";

// Portfolio page: summary, value chart, order panel, positions and order history.
const money = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });

const state = {
  quote: null,
  side: "BUY",
  portfolio: null,
  range: "1M",
  history: [],
};

const CHART_HEIGHT = 260;

const el = {
  totalValue: document.getElementById("total-value"),
  cash: document.getElementById("cash"),
  positionsValue: document.getElementById("positions-value"),
  totalReturn: document.getElementById("total-return"),
  quoteForm: document.getElementById("quote-form"),
  tickerInput: document.getElementById("ticker-input"),
  quoteBox: document.getElementById("quote-box"),
  quoteTicker: document.getElementById("quote-ticker"),
  quotePrice: document.getElementById("quote-price"),
  quoteChange: document.getElementById("quote-change"),
  orderForm: document.getElementById("order-form"),
  sideButtons: document.querySelectorAll(".side-btn"),
  quantityInput: document.getElementById("quantity-input"),
  estimateTotal: document.getElementById("estimate-total"),
  ownedLine: document.getElementById("owned-line"),
  confirmBox: document.getElementById("confirm-box"),
  confirmText: document.getElementById("confirm-text"),
  confirmBtn: document.getElementById("confirm-btn"),
  cancelBtn: document.getElementById("cancel-btn"),
  orderMessage: document.getElementById("order-message"),
  positionsEmpty: document.getElementById("positions-empty"),
  positionsTable: document.getElementById("positions-table"),
  positionsBody: document.getElementById("positions-body"),
  ordersEmpty: document.getElementById("orders-empty"),
  ordersTable: document.getElementById("orders-table"),
  ordersBody: document.getElementById("orders-body"),
  pageError: document.getElementById("page-error"),
  rangeButtons: document.querySelectorAll(".range-btn"),
  chart: document.getElementById("chart"),
  chartWrap: document.getElementById("chart-wrap"),
  chartTooltip: document.getElementById("chart-tooltip"),
  chartChange: document.getElementById("chart-change"),
};

function show(element) {
  element.classList.remove("hidden");
}

function hide(element) {
  element.classList.add("hidden");
}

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

function setMessage(text, kind) {
  el.orderMessage.textContent = text;
  el.orderMessage.className = `message ${kind}`;
}

function cell(text, className) {
  const td = document.createElement("td");
  td.textContent = text;
  if (className) {
    td.className = className;
  }
  return td;
}

function sharesOwned(ticker) {
  if (!state.portfolio) {
    return 0;
  }
  const position = state.portfolio.positions.find((p) => p.ticker === ticker);
  if (!position) {
    return 0;
  }
  return position.quantity;
}

function renderSummary(portfolio) {
  el.totalValue.textContent = money.format(portfolio.totalValue);
  el.cash.textContent = money.format(portfolio.cash);
  el.positionsValue.textContent = money.format(portfolio.positionsValue);
  el.totalReturn.textContent = `${signedMoney(portfolio.totalReturn)} (${signedPercent(portfolio.totalReturnPercent)})`;
  el.totalReturn.className = `stat-value ${gainClass(portfolio.totalReturn)}`;
}

// Positions table. Clicking a row loads that stock into the order panel.
// A * after the price means it could not be fetched and cost is shown instead.
function renderPositions(positions) {
  el.positionsBody.replaceChildren();
  if (positions.length === 0) {
    show(el.positionsEmpty);
    hide(el.positionsTable);
    return;
  }
  hide(el.positionsEmpty);
  show(el.positionsTable);

  for (const position of positions) {
    const row = document.createElement("tr");
    row.className = "clickable";
    row.title = `Trade ${position.ticker}`;
    row.addEventListener("click", () => {
      el.tickerInput.value = position.ticker;
      loadQuote(position.ticker);
    });

    let priceText = money.format(position.lastPrice);
    if (position.priceUnavailable) {
      priceText = `${priceText}*`;
    }

    row.append(
      cell(position.ticker, "ticker"),
      cell(String(position.quantity), "num"),
      cell(money.format(position.avgCost), "num"),
      cell(priceText, "num"),
      cell(money.format(position.marketValue), "num"),
      cell(
        `${signedMoney(position.unrealizedPL)} (${signedPercent(position.unrealizedPLPercent)})`,
        `num ${gainClass(position.unrealizedPL)}`
      )
    );
    el.positionsBody.appendChild(row);
  }
}

function renderOrders(orders) {
  el.ordersBody.replaceChildren();
  if (orders.length === 0) {
    show(el.ordersEmpty);
    hide(el.ordersTable);
    return;
  }
  hide(el.ordersEmpty);
  show(el.ordersTable);

  for (const order of orders) {
    const row = document.createElement("tr");
    let sideClass = "loss";
    if (order.side === "BUY") {
      sideClass = "gain";
    }
    row.append(
      cell(new Date(order.createdAt).toLocaleString()),
      cell(order.side, sideClass),
      cell(order.ticker, "ticker"),
      cell(String(order.quantity), "num"),
      cell(money.format(order.fillPrice), "num"),
      cell(money.format(order.total), "num")
    );
    el.ordersBody.appendChild(row);
  }
}


function renderChart() {
  const result = renderLineChart({
    svg: el.chart,
    wrap: el.chartWrap,
    tooltip: el.chartTooltip,
    points: state.history,
    height: CHART_HEIGHT,
  });
  if (!result) {
    el.chartChange.textContent = "";
    return;
  }
  el.chartChange.textContent = `${signedMoney(result.change)} (${signedPercent(result.changePercent)}) over this period`;
  el.chartChange.className = `chart-change ${gainClass(result.change)}`;
}

async function loadHistory() {
  try {
    const history = await api.get(`/api/portfolio/history?range=${encodeURIComponent(state.range)}`);
    state.history = history.points;
    renderChart();
  } catch (err) {
    state.history = [];
    renderChart();
    el.chartChange.textContent = `Could not load history: ${err.message}`;
    el.chartChange.className = "chart-change loss";
  }
}

for (const button of el.rangeButtons) {
  button.addEventListener("click", () => {
    state.range = button.dataset.range;
    for (const other of el.rangeButtons) {
      if (other === button) {
        other.classList.add("active");
      } else {
        other.classList.remove("active");
      }
    }
    loadHistory();
  });
}

let resizeTimer = null;
window.addEventListener("resize", () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(renderChart, 150);
});

// Loads the portfolio and order history together and redraws both.
async function loadPortfolio() {
  try {
    const [portfolio, orders] = await Promise.all([api.get("/api/portfolio"), api.get("/api/trades")]);
    state.portfolio = portfolio;
    renderSummary(portfolio);
    renderPositions(portfolio.positions);
    renderOrders(orders);
    el.pageError.textContent = "";
  } catch (err) {
    el.pageError.textContent = `Could not load portfolio: ${err.message}`;
  }
}

// Live estimate (shares x quoted price) and shares owned, shown while typing.
function updateEstimate() {
  if (!state.quote) {
    return;
  }
  const quantity = Number(el.quantityInput.value);
  if (Number.isInteger(quantity) && quantity > 0) {
    el.estimateTotal.textContent = money.format(quantity * state.quote.price);
  } else {
    el.estimateTotal.textContent = "--";
  }
  el.ownedLine.textContent = `You own ${sharesOwned(state.quote.ticker)} shares of ${state.quote.ticker}.`;
}

function setSide(side) {
  state.side = side;
  for (const button of el.sideButtons) {
    if (button.dataset.side === side) {
      button.classList.add("active");
    } else {
      button.classList.remove("active");
    }
  }
  el.orderForm.dataset.side = side;
  updateEstimate();
}

// Fetches a live quote and opens the order form for that ticker.
async function loadQuote(ticker) {
  setMessage("Loading quote...", "");
  hide(el.confirmBox);
  try {
    const quote = await api.get(`/api/trades/quote/${encodeURIComponent(ticker)}`);
    state.quote = quote;
    el.quoteTicker.textContent = quote.ticker;
    el.quotePrice.textContent = money.format(quote.price);
    el.quoteChange.textContent = `${signedMoney(quote.change)} (${signedPercent(quote.changePercent)}) today`;
    el.quoteChange.className = `quote-change ${gainClass(quote.change)}`;
    show(el.quoteBox);
    show(el.orderForm);
    updateEstimate();
    setMessage("", "");
  } catch (err) {
    state.quote = null;
    hide(el.quoteBox);
    hide(el.orderForm);
    setMessage(err.message, "error");
  }
}

el.quoteForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const ticker = el.tickerInput.value.trim();
  if (ticker === "") {
    return;
  }
  loadQuote(ticker);
});

for (const button of el.sideButtons) {
  button.addEventListener("click", () => setSide(button.dataset.side));
}

el.quantityInput.addEventListener("input", updateEstimate);

el.orderForm.addEventListener("submit", (event) => {
  event.preventDefault();
  if (!state.quote) {
    return;
  }
  const quantity = Number(el.quantityInput.value);
  if (!Number.isInteger(quantity) || quantity <= 0) {
    setMessage("Enter a whole number of shares.", "error");
    return;
  }
  let verb = "Sell";
  if (state.side === "BUY") {
    verb = "Buy";
  }
  el.confirmText.textContent = `${verb} ${quantity} shares of ${state.quote.ticker} at about ${money.format(
    state.quote.price
  )}, for an estimated ${money.format(quantity * state.quote.price)}?`;
  hide(el.orderForm);
  show(el.confirmBox);
  setMessage("", "");
});

el.cancelBtn.addEventListener("click", () => {
  hide(el.confirmBox);
  show(el.orderForm);
});

// Sends the order. The server re-checks the price, cash and shares itself;
// the estimate shown here is only a preview.
el.confirmBtn.addEventListener("click", async () => {
  el.confirmBtn.disabled = true;
  try {
    const result = await api.post("/api/trades", {
      ticker: state.quote.ticker,
      side: state.side,
      quantity: Number(el.quantityInput.value),
    });
    const order = result.order;
    let verb = "Sold";
    if (order.side === "BUY") {
      verb = "Bought";
    }
    setMessage(
      `${verb} ${order.quantity} ${order.ticker} at ${money.format(order.fillPrice)} (${money.format(order.total)}).`,
      "success"
    );
    await loadPortfolio();
    updateEstimate();
    loadHistory();
  } catch (err) {
    setMessage(err.message, "error");
  } finally {
    el.confirmBtn.disabled = false;
    hide(el.confirmBox);
    show(el.orderForm);
  }
});

// portfolio.html?ticker=NVDA (from the stock page's Trade button) opens that quote.
const startTicker = new URLSearchParams(window.location.search).get("ticker");
if (startTicker) {
  el.tickerInput.value = startTicker;
  loadQuote(startTicker);
}

loadPortfolio();
loadHistory();
