# React Sales Dashboard

A sales dashboard for a fictitious online store, built the way a real product team would ship
one. It does more than show numbers: it says **what changed, why, and what is unusual**,
answers questions typed in plain English or Portuguese, and keeps every view in the URL.

No backend to install: the API runs in the browser (a service worker), so the app is a set of
static files. All data is fictitious.

**[Open the live demo](https://osvaldojrfaria.github.io/react-sales-dashboard/)**

![Demo: drag to zoom, compare with last year, ask a question, open an order, open a customer, dark theme, Portuguese](docs/demo.gif)

## The problem

A typical sales dashboard answers "how much?" and leaves the reader to work out the rest:
is +12% good? Where did it come from? Is this week normal for December? Which orders are
behind that bar? Usually the answer is an export to a spreadsheet.

This project treats those follow-up questions as the main feature:

| Question                    | What the dashboard does                                                                                                         |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| What changed?               | The page title states the finding ("Revenue up 26.6% in the last 12 months") and compares with a fair baseline.                 |
| Why?                        | A revenue bridge splits the change by region, channel, or order volume × order size, plus up to four highlights in plain words. |
| Is it normal?               | A seasonal model works out what was expected, flags the points far from it, and forecasts what comes next with an 80% range.    |
| Compared with what?         | The previous period or the same period last year, for a preset or any dates (typed, or dragged on the chart).                   |
| Which orders are behind it? | Click a region or a channel to filter the page; click a day or a point of the revenue chart to list its orders.                 |
| Can I just ask?             | Ctrl K: "cancelled orders in Europe last quarter" or "receita do app vs ano passado" shows the answer and opens the view.       |

## Screenshots

| Overview: headline, comparison and forecast                                         | What changed: revenue bridge and highlights                                                   |
| ----------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| ![Overview, light theme](docs/screenshots/overview-light.png)                       | ![Revenue bridge and highlights](docs/screenshots/what-changed.png)                           |
| **Same period last year (dark theme)**                                              | **Ask your data**                                                                             |
| ![Overview compared with last year, dark theme](docs/screenshots/overview-dark.png) | ![Question typed in the command palette, with its answer](docs/screenshots/ask.png)           |
| **Orders with the detail panel**                                                    | **Customers (dark theme)**                                                                    |
| ![Orders list with an order open](docs/screenshots/orders-detail.png)               | ![Customer list with activity and revenue concentration](docs/screenshots/customers-dark.png) |
| **Customer profile**                                                                | **Phone**                                                                                     |
| ![Customer profile with spend per month](docs/screenshots/customer.png)             | ![Orders as cards on a phone, dark theme](docs/screenshots/mobile-orders.png)                 |

## What is in it

- **Overview.** Revenue, orders, average order value and cancellation rate against a
  baseline; revenue over time with the comparison line, forecast range and unusual weeks;
  a world map and bars by region; sales channels and order status; a calendar of daily
  orders for the last year; top products. Region and channel cross-filter the whole page.
- **Any period, fair comparisons.** Four presets, or any dates: type them, or drag across
  the chart to zoom in. Compare with the period just before, or with the same period a year
  earlier.
- **Ask your data.** The command palette (Ctrl K) reads questions in English or Portuguese,
  with or without accents, shows the answer (count, revenue, change) and opens the view
  with the filters applied.
- **Orders.** 5,000+ orders with search, filters, date shortcuts, sorting, paging and CSV export, all done by
  the API. Header figures by status and month double as filters. The detail panel shows the
  order's progress, its customer and its items, with buttons to step to the previous and next order.
- **Customers.** Activity (active, at risk, lapsed), how concentrated revenue is (share per
  tenth of customers), and a page per customer with spend per month and what they buy.
- **Everything is a link.** Filters, sorting, page, period, comparison and the open order
  live in the URL: reload, back button and shared links restore the exact view.
- **Details.** Page transitions (a customer's avatar and name fly into their profile, an
  order's total into its panel), light and dark themes, English and Portuguese, saved views,
  phone layout with tables as cards, loading, empty and error states with retry.

## Decisions worth explaining

**A breakdown ignores its own filter.** With Europe selected, the region chart still shows
every region (Europe highlighted), while all the other charts show Europe only. Otherwise the
chart you clicked collapses to one bar and you cannot switch regions.

**A simple model, on purpose.** "Expected" revenue is the same week (or month) a year earlier
times the growth over the period shown (the forecast uses the growth of the last 13 weeks);
days use the mean of the same weekday over five weeks, to tame noise.
Unusual means a modified z-score above 3 (median and median absolute deviation), so one wild
week cannot hide the others. With fewer than 8 orders per point the dashboard says so and
shows no forecast, instead of a confident-looking guess. The method is stated on the page and
every number can be checked by hand.

**Comparisons that line up.** "Same period last year" moves weeks and days back 52 weeks, so
Mondays meet Mondays; months move back 12 calendar months. Each point of the chart is compared
with its own counterpart, read from running totals per day in constant time.

**A parser, not a language model, for questions.** The vocabulary is a list in
[`src/lib/ask.ts`](src/lib/ask.ts): regions, channels, statuses, segments, activity, relative
and calendar periods, quarters, the holiday season, "vs last year". It answers instantly,
costs nothing, sends nothing anywhere and is covered by tests. The trade-off: it only knows
the phrases listed. Unknown words are ignored; it never invents a filter.

**The URL is the state.** Pages read their filters with the same parser the API uses
([`src/api/query.ts`](src/api/query.ts)), so both agree on defaults and on what is valid.
Invalid values fall back to defaults instead of breaking the page.

**A mock API that behaves like a real one.** MSW answers `fetch` from a service worker, with
250–650 ms of latency so loading states are real. The same handlers run in Node for the tests.
Data comes from a seeded generator (two years, growth, holiday peak, January slowdown, repeat
customers), so every run sees the same numbers. A real backend means changing the base URL.

**Motion that degrades well.** Page transitions use the View Transitions API through React
Router. Only the elements that should travel are named, each name unique on the page; without the API, or with
reduced motion, pages simply change. Every page's code is fetched when the browser is idle,
and an order's or customer's data when the pointer rests on its row, so the transition has
something to show.

**Accessible, not only on paper.** Charts have a text summary and a table view; status is never
color alone; mouse shortcuts (drag to zoom, click a month) always have a keyboard path (date
fields); the detail panel traps focus and returns it. axe checks WCAG 2.2 AA in the end-to-end
tests, in both themes, on desktop and phone.

## Quality

| Check                                                             | Command                                                     |
| ----------------------------------------------------------------- | ----------------------------------------------------------- |
| Formatting (Prettier), lint (oxlint), strict types (TypeScript 7) | `npm run format:check`, `npm run lint`, `npm run typecheck` |
| 100 unit and component tests, 93% statement coverage              | `npm run test:coverage`                                     |
| 10 end-to-end journeys, desktop and phone, with axe               | `npm run test:e2e`                                          |
| All of the above, a build with no warnings, and a secrets scan    | `scripts/verify.sh`                                         |

`scripts/verify.sh` must pass before every push: `.githooks/pre-push` refuses a commit that did not
pass it (enable with `git config core.hooksPath .githooks`).

**Lighthouse 13.8.** Production build served locally, median of five runs per page.

| Page      | Accessibility | Best practices | SEO | Performance, desktop | Performance, phone |
| --------- | ------------- | -------------- | --- | -------------------- | ------------------ |
| Overview  | 100           | 100            | 100 | 94                   | 61                 |
| Orders    | 100           | 100            | 100 | 99                   | 75                 |
| Customers | 100           | 100            | 100 | 100                  | 77                 |

The phone profile simulates a mid-range device on slow 4G. Nothing moves while a page loads (layout
shift 0); what costs points there is start-up JavaScript, part of it the mock API generating its
data in the browser.

**Bundle (gzip).** The app shell is 129 kB of JavaScript and 12 kB of CSS. Each page is its
own chunk: the overview, which carries the chart library, 132 kB; orders, customers and the
detail panel 2–4 kB each, plus the 11 kB table they share; the world map 51 kB, loaded on its
own. The mock API (MSW and the data generator, 164 kB) is a separate chunk that a real backend
would drop.

## Stack

React 19 · TypeScript 7 (strict) · Vite 8 · React Router 8 · TanStack Query 5 · TanStack Table 9 ·
Recharts 3 · d3-geo · MSW 3 · Vitest 5 + Testing Library · Playwright + axe-core · oxlint ·
Prettier. oxlint instead of ESLint because typescript-eslint does not support TypeScript 7 yet.

## Run it

Requires Node.js 22 or later.

```sh
npm ci
npm run dev                       # http://localhost:5173
npx playwright install chromium   # once, for the end-to-end tests
scripts/verify.sh
```

## Project layout

```
src/
  api/          types, query parser, fetch client, TanStack Query hooks
  app/          routes, layout, command palette
  components/   table, drawer, filters, chart parts, states, KPI card
  features/     overview (model-driven charts), orders, customers
  lib/          ask-your-data parser, dates, motion, CSV
  i18n/ theme/  translations and formatting; light/dark theme
  mocks/        seeded data generator, in-memory "database", MSW handlers
e2e/            Playwright journeys with axe
scripts/        verify.sh, publish-pages.sh, screenshots, demo GIF
```

## Data

All names, emails (`@example.com`), products and numbers are fictitious and generated from a
fixed seed. Any resemblance to real companies or people is coincidental.

## License

MIT
