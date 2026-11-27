# Competitor Promo Tracker

**Track any competitor's promotions, every day.** Paste a brand's website for an instant read of its current offers, or add it to a list for a free daily check that builds a promo history over time.

**[Live demo →](https://adela-lam-promo-tracker.vercel.app)** · Built by [Adela Lam](https://adelawlam.wordpress.com), brand & marketing leader

![Dashboard showing discount depth over time and a promo calendar for four demo brands](docs/screenshot.png)

---

## Why I built it

When you plan promotions, the question that matters most is often **"do we need to match this?"**, not "what's the competitor running?" Answering that well means knowing each competitor's *pattern*: when they go on sale, how deep they go, how long it lasts and whether they're always on promo.

That history usually lives in screenshots and a spreadsheet someone updates by hand. This tool collects it automatically, so promo planning starts from evidence instead of memory. It's the same thinking behind the margin-first promo strategy in my [Growth Strategy case study](https://adelawlam.wordpress.com/promotionstrategy/).

## What it tracks

| Signal | Example | Where it comes from |
|---|---|---|
| Deepest advertised discount | "Up to 40% off" | Homepage banners and headlines |
| Dollar savings | "Save $300" | Homepage text |
| Promo codes | `BFCM26` | "Use code…" messages |
| Sale events | Black Friday, Boxing Day | Event names on the page |
| Perks | Free gift, bundle, buy one get one | Offer wording |
| Urgency | "Ends tonight", "Last chance" | Offer wording |
| Share of catalogue on sale + average markdown | 61% of products, avg 46% off | Public product feed (Shopify stores) |

## How it works

```
competitors.txt ──► GitHub Action (daily, free) ──► public/data/history.json ──► Vercel redeploys ──► dashboard
                                                                                     ▲
paste any link ──────────────────────► /api/check (Vercel function, on demand) ──────┘
```

1. **Daily check.** `.github/workflows/daily-scrape.yml` runs every morning, checks each site in `competitors.txt` and commits a snapshot to `public/data/history.json`.
2. **Instant check.** `api/check.mjs` reads any public link on demand. It accepts public websites only, has a short timeout and limits how often one visitor can use it.
3. **Dashboard.** A static page (`public/`) with no framework and no tracking. It shows a discount trend line, a promo calendar heatmap and the latest snapshot per brand.

The list ships with **example brands from different categories** (footwear, beauty, cookware, luggage, jewellery, activewear), picked only to show how it works. If the list is empty, the dashboard falls back to clearly labelled demo data with fictional brands.

## Track your own competitors

1. Open `competitors.txt` on GitHub and click the pencil icon.
2. Add one line per brand, name then link:
   ```
   Brand name, https://www.brand.com
   ```
3. Commit. The next morning's run picks it up. To run it straight away, open the **Actions** tab, choose **Daily competitor scrape** and click **Run workflow**.

## Responsible scraping

- Reads **public pages only**: no logins, no checkout, no personal data.
- Identifies itself honestly as `PromoTrackerBot` and **follows each site's robots.txt**.
- Visits each site once a day and waits between sites.
- Results are automated signals. Confirm anything important on the site itself, and check a site's terms before relying on it commercially.

## Run it locally

```bash
npm install
npm run dev          # preview on http://localhost:3000
npm run scrape       # run the daily check once
npm test             # unit tests for the extractor and robots.txt rules
```

## Built with

Plain HTML, CSS and JavaScript · Node.js · [cheerio](https://cheerio.js.org) · GitHub Actions · Vercel serverless functions.

## License

MIT
