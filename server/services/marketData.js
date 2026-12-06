const FINNHUB_URL = "https://finnhub.io/api/v1";

export async function searchSymbols(query) {
  const cleanQuery = query?.trim(); // Remove leading/trailing whitespace

  if (!cleanQuery) { //if query is not clean, return empty array without calling finnhub
    return [];
  }

  const url = new URL(`${FINNHUB_URL}/search`); // Create a new URL object for the Finnhub search endpoint
  url.searchParams.set("q", cleanQuery); // Set the query parameter for the search
  url.searchParams.set("token", process.env.FINNHUB_API_KEY); // Set the API token from environment variables

  const response = await fetch(url);

  if (!response.ok) { //throw error in case of non-successful response from Finnhub
    throw new Error(`Market data search failed (${response.status})`);
  }

  const data = await response.json();

  return (data.result ?? []) // return an empty array if data.result is undefined or null
    .filter((item) => item.type === "Common Stock") // Filter the results to include only common stocks
    .map((item) => ({ // Map the filtered results to an object structure
      symbol: item.symbol,
      name: item.description,
      exchange: item.exchange,
    }));
}

export async function getQuote(ticker) {
  const cleanTicker = ticker?.trim().toUpperCase(); // Remove leading/trailing whitespace

  if (!cleanTicker) { //if ticker is not clean, return null without calling finnhub
    return null;
  }

  const url = new URL(`${FINNHUB_URL}/quote`);
  url.searchParams.set("symbol", cleanTicker); // Set the symbol parameter for the quote
  url.searchParams.set("token", process.env.FINNHUB_API_KEY); // Set the API token from environment variables
  
  const response = await fetch(url);
}

