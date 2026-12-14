# Skate Weather (Web & Mobile PWA)

A mobile-first, zero-build Progressive Web App port of the [`vince.skate-weather`](https://github.com/vincepall/omarchy-skate-weather) Omarchy shell plugin. Ready to host directly on **GitHub Pages**.

## Features

- **Dry-ground skate score (0–100):** Factors in today's rain, yesterday's rain, and concrete drying speed based on temperature, sunshine, relative humidity, and wind.
- **Hourly drying & best skate window:** Simulates surface moisture hour-by-hour across all 7 days with a visual hourly timeline bar, real local sunrise/sunset, and optional per-spot floodlight cutoffs (`21:00`–`24:00`).
- **Interactive 7-day forecast:** Tap any day to switch the hero card, hourly timeline, and spot rankings to that day, plus expand its rain/humidity/wind breakdown.
- **Ranked saved spots:** Save up to 12 spots, tag each as **Outdoor**, **Covered**, or **Indoor**, set floodlight hours, and rank them Best to Low.
- **Mobile GPS & offline-friendly PWA:** Uses browser geolocation (with reverse geocoding) and caches the app shell + last forecast locally so it opens fast and can be installed to your phone's Home Screen.
- **Customizable preferences:** `°C`/`°F`, Auto/Dark/Light theme, preferred Min/Max skating temperatures, and 30-minute auto-refresh.

## Hosting on GitHub Pages

No build step or dependencies are required — everything is static HTML, CSS, and ES modules.

1. Create a new GitHub repository (e.g. `skate-weather`).
2. Push this directory to the `main` branch:
   ```bash
   git remote add origin https://github.com/<your-username>/skate-weather.git
   git push -u origin main
   ```
3. In your GitHub repo, go to **Settings → Pages**.
4. Under **Build and deployment**, set **Source** to **Deploy from a branch**, select **`main`** and **`/ (root)`**, and click **Save**.
5. Open `https://<your-username>.github.io/skate-weather/` on your phone and use **Add to Home Screen** (iOS Safari: Share → Add to Home Screen; Android Chrome: Menu → Install app).

## Local Preview

```bash
python3 -m http.server 8080
```

Then open `http://localhost:8080`.

## Attribution

Weather data by [Open-Meteo.com](https://open-meteo.com/) ([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)).
