export async function placeOrder(userId, { ticker, side, quantity }) {
  throw new Error(`placeOrder is not implemented yet (${userId}, ${ticker}, ${side}, ${quantity})`);
}

export async function getPortfolio(userId) {
  throw new Error(`getPortfolio(${userId}) is not implemented yet`);
}
