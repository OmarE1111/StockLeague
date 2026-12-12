import { pool, withTransaction } from "../db.js";
import { getQuote, normalizeTicker } from "./marketData.js";
import { httpError } from "../utils/httpError.js";

// Trading engine and portfolio math.
// All money math is done in whole cents (integers), because floating-point
// dollars drift: in JavaScript, 0.1 + 0.2 === 0.30000000000000004.
export const STARTING_CASH = 100000;
const MAX_QUANTITY = 1000000;

// Dollars (number or the string Postgres returns for NUMERIC) to whole cents.
function toCents(dollars) {
  return Math.round(Number(dollars) * 100);
}

function fromCents(cents) {
  return cents / 100;
}

// Rounds a number to the given decimal places for display values.
function round(value, places) {
  const factor = 10 ** places;
  return Math.round(value * factor) / factor;
}

// Validates and normalizes an order request. Throws a 400 error for bad input.
function parseOrder(body) {
  const ticker = normalizeTicker(body.ticker);

  let side = "";
  if (typeof body.side === "string") {
    side = body.side.trim().toUpperCase();
  }
  if (side !== "BUY" && side !== "SELL") {
    throw httpError(400, "Side must be BUY or SELL");
  }

  const quantity = Number(body.quantity);
  if (!Number.isInteger(quantity) || quantity <= 0) {
    throw httpError(400, "Quantity must be a whole number greater than 0");
  }
  if (quantity > MAX_QUANTITY) {
    throw httpError(400, `Quantity cannot be more than ${MAX_QUANTITY.toLocaleString()}`);
  }

  return { ticker, side, quantity };
}

// Places a buy or sell order.
// 1. Look up a fresh price on the server (the client never chooses the price).
// 2. In one transaction: lock the user's row, check cash or shares,
//    update the position, update cash, and record the order.
// If any step fails, the whole transaction rolls back.
export async function placeOrder(userId, body) {
  const { ticker, side, quantity } = parseOrder(body);

  const quote = await getQuote(ticker);
  const priceCents = toCents(quote.price);
  const price = fromCents(priceCents);
  const totalCents = priceCents * quantity;

  return withTransaction(async (client) => {
        // FOR UPDATE locks this user's row until the transaction ends, so two
        // simultaneous orders cannot both spend the same cash.
    const userResult = await client.query(
      "SELECT cash_balance FROM users WHERE id = $1 FOR UPDATE",
      [userId]
    );
    if (userResult.rows.length === 0) {
      throw httpError(404, "User not found");
    }
    let cashCents = toCents(userResult.rows[0].cash_balance);

    const positionResult = await client.query(
      "SELECT quantity, avg_cost FROM positions WHERE user_id = $1 AND ticker = $2 FOR UPDATE",
      [userId, ticker]
    );
    let position = null;
    if (positionResult.rows.length > 0) {
      position = {
        quantity: positionResult.rows[0].quantity,
        avgCost: Number(positionResult.rows[0].avg_cost),
      };
    }

    if (side === "BUY") {
      if (totalCents > cashCents) {
        throw httpError(
          400,
          `Not enough cash: this order costs $${fromCents(totalCents).toFixed(2)} but you have $${fromCents(cashCents).toFixed(2)}`
        );
      }
      cashCents = cashCents - totalCents;

      if (position) {
        const newQuantity = position.quantity + quantity;
                // Weighted average cost across the old shares and the new ones.
        const newAvgCost = (position.quantity * position.avgCost + quantity * price) / newQuantity;
        await client.query(
          "UPDATE positions SET quantity = $3, avg_cost = $4 WHERE user_id = $1 AND ticker = $2",
          [userId, ticker, newQuantity, round(newAvgCost, 4)]
        );
      } else {
        await client.query(
          "INSERT INTO positions (user_id, ticker, quantity, avg_cost) VALUES ($1, $2, $3, $4)",
          [userId, ticker, quantity, price]
        );
      }
    } else {
      let owned = 0;
      if (position) {
        owned = position.quantity;
      }
      if (quantity > owned) {
        throw httpError(400, `You only own ${owned} shares of ${ticker}`);
      }
      cashCents = cashCents + totalCents;

      if (quantity === owned) {
        await client.query(
          "DELETE FROM positions WHERE user_id = $1 AND ticker = $2",
          [userId, ticker]
        );
      } else {
        await client.query(
          "UPDATE positions SET quantity = $3 WHERE user_id = $1 AND ticker = $2",
          [userId, ticker, owned - quantity]
        );
      }
    }

    await client.query("UPDATE users SET cash_balance = $2 WHERE id = $1", [
      userId,
      fromCents(cashCents).toFixed(2),
    ]);

    const orderResult = await client.query(
      `INSERT INTO orders (user_id, ticker, side, quantity, fill_price)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id, ticker, side, quantity, fill_price, created_at`,
      [userId, ticker, side, quantity, price.toFixed(2)]
    );
    const order = orderResult.rows[0];

    return {
      order: {
        id: order.id,
        ticker: order.ticker,
        side: order.side,
        quantity: order.quantity,
        fillPrice: Number(order.fill_price),
        total: fromCents(totalCents),
        createdAt: order.created_at,
      },
      cashBalance: fromCents(cashCents),
    };
  });
}

// The user's 50 most recent orders, newest first.
export async function listOrders(userId) {
  const result = await pool.query(
    `SELECT id, ticker, side, quantity, fill_price, created_at
     FROM orders WHERE user_id = $1
     ORDER BY created_at DESC, id DESC
     LIMIT 50`,
    [userId]
  );
  return result.rows.map((row) => ({
    id: row.id,
    ticker: row.ticker,
    side: row.side,
    quantity: row.quantity,
    fillPrice: Number(row.fill_price),
    total: round(Number(row.fill_price) * row.quantity, 2),
    createdAt: row.created_at,
  }));
}

// Live price for one ticker, or null if the provider fails, so one bad
// quote does not break the whole portfolio page.
async function priceOrNull(ticker) {
  try {
    const quote = await getQuote(ticker);
    return quote.price;
  } catch (err) {
    console.warn(`Could not price ${ticker}: ${err.message}`);
    return null;
  }
}

// Builds the full portfolio: cash, each position priced live, unrealized P&L,
// total value, and total return against the $100,000 starting cash.
// If a price is unavailable, the position is valued at cost and flagged.
export async function getPortfolio(userId) {
  const userResult = await pool.query("SELECT cash_balance FROM users WHERE id = $1", [userId]);
  if (userResult.rows.length === 0) {
    throw httpError(404, "User not found");
  }
  const cash = Number(userResult.rows[0].cash_balance);

  const positionResult = await pool.query(
    "SELECT ticker, quantity, avg_cost FROM positions WHERE user_id = $1 ORDER BY ticker",
    [userId]
  );

  const prices = await Promise.all(positionResult.rows.map((row) => priceOrNull(row.ticker)));

  let positionsValue = 0;
  let totalCostBasis = 0;
  const positions = positionResult.rows.map((row, index) => {
    const avgCost = Number(row.avg_cost);
    const costBasis = avgCost * row.quantity;

    let lastPrice = prices[index];
    let priceUnavailable = false;
    if (lastPrice === null) {
      lastPrice = avgCost;
      priceUnavailable = true;
    }

    const marketValue = lastPrice * row.quantity;
    const unrealizedPL = marketValue - costBasis;
    let unrealizedPLPercent = 0;
    if (costBasis > 0) {
      unrealizedPLPercent = (unrealizedPL / costBasis) * 100;
    }

    positionsValue = positionsValue + marketValue;
    totalCostBasis = totalCostBasis + costBasis;

    return {
      ticker: row.ticker,
      quantity: row.quantity,
      avgCost: round(avgCost, 4),
      lastPrice: round(lastPrice, 2),
      marketValue: round(marketValue, 2),
      costBasis: round(costBasis, 2),
      unrealizedPL: round(unrealizedPL, 2),
      unrealizedPLPercent: round(unrealizedPLPercent, 2),
      priceUnavailable,
    };
  });

  const totalValue = cash + positionsValue;
  const totalReturn = totalValue - STARTING_CASH;

  return {
    cash: round(cash, 2),
    positionsValue: round(positionsValue, 2),
    totalValue: round(totalValue, 2),
    unrealizedPL: round(positionsValue - totalCostBasis, 2),
    totalReturn: round(totalReturn, 2),
    totalReturnPercent: round((totalReturn / STARTING_CASH) * 100, 2),
    startingCash: STARTING_CASH,
    positions,
  };
}
