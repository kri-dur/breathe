# Breathe backend

Express API for today’s weather / air quality (`GET /api/weatherToday`).

## Environment setup (Krishna)

Secrets live only in a local `.env` file — **do not commit keys**.

1. From `src/backend`, ensure `.env` exists (copy from the example if needed):

   ```bash
   cp .env.example .env
   ```

2. Set **OpenWeather** (required for temperature / humidity / rain, and for the AQI fallback):

   ```env
   OPENWEATHER_API_KEY=your_openweather_key
   ```

3. **Prefer EPA AirNow** for glanceable 0–500 AQI on Track:

   - Request a free key: [AirNow API signup](https://docs.airnowapi.org/account/request/)
   - Add to `.env` (no quotes):

     ```env
     AIRNOW_API_KEY=your_airnow_key
     ```

4. Restart the server so it picks up the key:

   ```bash
   npm start
   ```

5. Confirm in the startup log:

   - `AirNow AQI enabled (EPA 0–500 scale)` → Track strip label **AQI** with EPA colors  
   - `AirNow key not set — using OpenWeather AQI index 1–5 (labeled)` → strip shows **OWM 1–5**

6. Confirm a live call returns EPA metadata (no secrets in the URL):

   ```bash
   curl -s 'http://127.0.0.1:3000/api/weatherToday?lat=37.7749&lon=-122.4194&units=imperial'
   ```

   Expect `aqiScale: "epa"` and `aqiSource: "airnow"` when the key works. The backend uses AirNow’s post-2026 `/aq/observation/current/ziplatlong/` endpoint (legacy `latLong/current` returns HTTP 410).

There is **no map** — air is glanceable on the Track status strip only (pastel cell + high-contrast icon/value ink).

## Endpoints

- `GET /` — health check  
- `GET /api/weatherToday?lat=&lon=&units=metric|imperial` — temp, humidity, rain, and AQI (`aqiScale`: `epa` | `openweather`)
