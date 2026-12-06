const express = require('express');
const cors = require('cors');
const axios = require('axios');

require('dotenv').config();

const app = express();
const PORT = 3000;

app.use(cors());
app.use(express.json());

const OPENWEATHER_API_KEY = process.env.OPENWEATHER_API_KEY;
/** Optional: EPA AirNow key. When set, AQI uses 0–500 EPA scale. Never commit secrets. */
const AIRNOW_API_KEY = process.env.AIRNOW_API_KEY;

const cache = {};
const CACHE_TTL = 60 * 5 * 1000; // 5 minutes

const EPA_CATEGORIES = [
  { max: 50, name: 'Good' },
  { max: 100, name: 'Moderate' },
  { max: 150, name: 'Unhealthy for Sensitive Groups' },
  { max: 200, name: 'Unhealthy' },
  { max: 300, name: 'Very Unhealthy' },
  { max: 500, name: 'Hazardous' },
];

function epaCategory(aqi) {
  const n = Number(aqi);
  if (!Number.isFinite(n)) return 'Unknown';
  for (const band of EPA_CATEGORIES) {
    if (n <= band.max) return band.name;
  }
  return 'Hazardous';
}

async function fetchAirNowAqi(lat, lon) {
  if (!AIRNOW_API_KEY) return null;
  try {
    const { data } = await axios.get(
      'https://www.airnowapi.org/aq/observation/latLong/current/',
      {
        params: {
          format: 'application/json',
          latitude: lat,
          longitude: lon,
          distance: 25,
          API_KEY: AIRNOW_API_KEY,
        },
        timeout: 8000,
      }
    );
    if (!Array.isArray(data) || data.length === 0) return null;
    // Prefer highest AQI among pollutants at this station set
    const best = data.reduce((acc, row) => {
      const aqi = Number(row.AQI);
      if (!Number.isFinite(aqi)) return acc;
      if (!acc || aqi > acc.AQI) return row;
      return acc;
    }, null);
    if (!best) return null;
    const aqi = Number(best.AQI);
    const category = best.Category?.Name || epaCategory(aqi);
    const categoryNumber = Number(best.Category?.Number);
    return {
      AQI: aqi,
      category,
      categoryNumber: Number.isFinite(categoryNumber) ? categoryNumber : undefined,
      aqiScale: 'epa',
      aqiSource: 'airnow',
      parameterName: best.ParameterName || undefined,
      reportingArea: best.ReportingArea || undefined,
    };
  } catch (err) {
    console.warn('AirNow AQI unavailable, falling back to OpenWeather:', err.message);
    return null;
  }
}

// default route to check if backend is running
app.get("/", (req, res) => {
  res.send("Backend is running!");
});

app.get('/api/weatherToday', async (req, res) => {
  const { lat, lon, units = "metric" } = req.query;
  const cacheKey = `${lat},${lon},${units}`;
  const now = Date.now();

  if (cache[cacheKey] && now - cache[cacheKey].timestamp < CACHE_TTL) {
    return res.json(cache[cacheKey].data);
  }

  try {
    const [air, current, airNow] = await Promise.all([
      axios.get(`https://api.openweathermap.org/data/2.5/air_pollution`, {
        params: { lat, lon, appid: OPENWEATHER_API_KEY }
      }),
      axios.get(`https://api.openweathermap.org/data/2.5/weather`, {
        params: { lat, lon, appid: OPENWEATHER_API_KEY, units }
      }),
      fetchAirNowAqi(lat, lon),
    ]);

    let aqiBlock;
    if (airNow) {
      aqiBlock = airNow;
    } else {
      const aqi = air.data.list[0].main.aqi;
      const levels = ['Good', 'Fair', 'Moderate', 'Poor', 'Very Poor'];
      aqiBlock = {
        AQI: aqi,
        category: levels[aqi - 1],
        // Honest labeling: OpenWeather Map uses a 1–5 index, not EPA 0–500
        aqiScale: 'openweather',
        aqiSource: 'openweather',
      };
    }

    const weather = {
      ...aqiBlock,
      temp: current.data.main.temp,
      humidity: current.data.main.humidity,
      humidityContext: 'outdoor',
      rain: current.data.rain ? 'Yes' : 'None',
      units,
    };
    cache[cacheKey] = { data: weather, timestamp: now };
    res.json(weather);
  } catch (err) {
    console.error('Weather fetch failed:', err.message);
    res.status(500).json({ error: 'Weather fetch failed' });
  }
});


app.listen(PORT, () => {
  console.log(`Backend running on port ${PORT}`);
  if (AIRNOW_API_KEY) {
    console.log('AirNow AQI enabled (EPA 0–500 scale)');
  } else {
    console.log('AirNow key not set — using OpenWeather AQI index 1–5 (labeled)');
  }
});
