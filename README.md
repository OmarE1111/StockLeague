# StockLeague

Paper-trading web app: research real stocks, trade with $100,000 of virtual cash, and compete in private leagues.

Stack: vanilla JavaScript (ES modules), Node + Express, PostgreSQL.

## Getting started

1. Install [Node.js](https://nodejs.org) 20 or newer and PostgreSQL ([Postgres.app](https://postgresapp.com) on Mac is the easiest).
2. Clone the repo and install packages:
   ```bash
   git clone <repo-url>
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
