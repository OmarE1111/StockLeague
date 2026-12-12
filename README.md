# StockLeague

Paper-trading web app: research real stocks, trade with $100,000 of virtual cash, and compete in private leagues.

Stack: HTML, CSS and vanilla JavaScript (ES modules) on the front end; Node + Express and PostgreSQL on the back end. Market data comes from Finnhub (quotes, search, news) and Twelve Data (price history).

Dependencies (installed by `npm install`): `express`, `pg`, `dotenv`, `bcryptjs`, `express-session`, `connect-pg-simple`. No front-end framework or build step.

## Getting started

1. Install [Node.js](https://nodejs.org) 20 or newer and PostgreSQL ([Postgres.app](https://postgresapp.com) or `brew install postgresql@15` on Mac). Make sure Postgres is running (`pg_isready` should say "accepting connections").
2. Clone the repo and install packages:
   ```bash
   git clone https://github.com/OmarE1111/StockLeague.git
   cd StockLeague
   npm install
   ```
3. Create the database:
   ```bash
   createdb stockleague
   ```
4. Copy the env file and fill it in:
   ```bash
   cp .env.example .env
   ```
   - `FINNHUB_API_KEY`: a free key from [finnhub.io](https://finnhub.io).
   - `TWELVE_DATA_API_KEY`: a free key from [twelvedata.com](https://twelvedata.com), used for the price history charts.
   - `SESSION_SECRET`: any long random string (it signs the login cookie).
   - `DATABASE_URL`: with Postgres.app or Homebrew the default works. Otherwise add your username and password: `postgres://USER:PASSWORD@localhost:5432/stockleague`.
5. Create the tables and the demo user (safe to run again any time):
   ```bash
   npm run db:setup
   ```
6. Start the server:
   ```bash
   npm run dev
   ```
   Open http://localhost:3000/signup.html, create an account, and you land on the dashboard with $100,000 of virtual cash.

## Walkthrough of the proposal scenarios

After setup, open http://localhost:3000 and follow these steps. To test leagues you need two accounts, so use a second browser or a private window for the second user.

### Scenario 1: Research a stock
1. Go to `/signup.html` and create an account. You land on the dashboard with $100,000.
2. Type a ticker (for example `NVDA`) in the dashboard box and press **Go**, or open **Stocks** and search by company name.
3. The stock page shows the live price, daily change, open, high, low and previous close, a **price history chart** (1W, 1M, 3M, 6M, 1Y, hover for each day's close), and recent news.

### Scenario 2: Track a watchlist
1. On a stock page, click **Add to watchlist**.
2. Open **Watchlist** to see saved stocks, or remove one. The dashboard also shows the first five with live prices.

### Scenario 3: Place a paper trade and review the portfolio
1. On a stock page, click **Trade**. The portfolio page opens with that stock quoted.
2. Choose **Buy**, enter a number of shares, click **Review order**, then **Confirm**.
3. The portfolio page updates: cash, positions with average cost and profit or loss, order history, and the **Portfolio value** chart.
4. Edge cases to try: sell more shares than you own, buy more than your cash allows, or quote a fake ticker such as `ZZZZ`. Each shows a clear error and changes nothing.

### Scenario 4: Compete in a league
1. Open **Leagues**, enter a name and end date, and click **Create league**. Copy the 6-character invite code.
2. As a second user, open **Leagues**, paste the code and click **Join league**.
3. The leaderboard ranks members by % return since they joined. The dashboard shows your rank in each league.
4. When a league's end date passes, the leaderboard freezes on each member's value from that day.

## Differences from the proposal

- **Price charts** are line charts of daily closing prices instead of candlesticks, with a 6M range in place of 1D (intraday history uses more of Twelve Data's free daily quota).
- **Watchlist** supports adding, viewing and removing stocks. Sparklines, sorting, undo and 60-second auto-refresh were not built.
- **Order panel** opens on the portfolio page from the stock page's Trade button rather than sliding in over the stock page.
- **Sector pie chart** on the portfolio page was not built.
- **Market data cache** lives in server memory (15 seconds for quotes, 1 hour for price history) rather than the `quote_cache` table.

## Project structure

```
db/
  schema.sql          all 8 tables
  seed.sql            demo user (id 1, $100,000 cash)
scripts/setup-db.js   runs schema.sql and seed.sql
server/
  index.js            Express app, mounts every route
  db.js               Postgres pool + withTransaction() helper
  middleware/         requireUser (uses DEV_USER_ID until login exists)
  routes/             one file per feature (API endpoints)
  services/           business logic called by the routes
public/
  *.html              one page per feature
  js/api.js           shared fetch wrapper; every page calls the server through it
  js/<page>.js        script for each page
  css/style.css       shared styles
```

## Who owns what

| Member | Server files | Frontend files |
| --- | --- | --- |
| Kevin | `routes/stocks.js`, `routes/watchlist.js`, `services/marketData.js` | `stock.html`, `watchlist.html`, `js/stock.js`, `js/watchlist.js` |
| Omar | `routes/trades.js`, `routes/portfolio.js`, `services/portfolio.js`, `services/snapshots.js` | `index.html` (dashboard), `portfolio.html`, `js/home.js`, `js/portfolio.js` |
| Levon | `routes/auth.js`, `routes/leagues.js`, `services/leagues.js` | `login.html`, `leagues.html`, `js/login.js`, `js/leagues.js` |

Every unfinished endpoint returns `501 Not implemented yet` with its owner and the routes planned for it.

## Portfolio snapshots

While the server is running, it saves every user's total portfolio value once per trading day, after 4:15 PM Eastern. These snapshots feed the "Portfolio value" chart. To save one by hand (for example, to test the chart):

```bash
npm run snapshot
```

## Testing without logging in

For local testing only, adding `DEV_USER_ID=<user id>` to `.env` makes logged-out requests act as that user. Leave it out normally, so every page requires login.

## Git workflow

1. Pull before you start: `git checkout main && git pull`
2. Work on your own branch: `git checkout -b kevin/stock-page`
3. Push it and open a pull request into `main`.
4. Someone else reviews and merges.

Never commit `.env`, since it holds your API keys.
