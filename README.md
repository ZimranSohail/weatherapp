# Azure Static Web Apps Workshop — Recap & Full Code Guide (Weather App + OpenWeatherMap API Key)

Thanks for coming to the workshop! Below is the complete step-by-step guide we worked through together — every file, the full code, and the exact commands — so you can rebuild the app at your own pace, revisit anything you didn't finish live, or use it as a reference for your own projects.

If you got through the whole thing during the session, feel free to skip straight to the **Troubleshooting** section at the bottom and bookmark this doc for later.

Also the following is the official Microsoft resources which was adapted for this workshop:
https://learn.microsoft.com/azure/static-web-apps/deploy-web-framework?tabs=bash&pivots=vanilla-js&wt.mc_id=studentamb_513012
Feel free to check that out too

---

## Prerequisites (recap — you should already have these installed)

- Node.js (LTS — 18.x or 20.x recommended)
- Git installed and configured (`git config --global user.name/user.email`)
- GitHub account
- Azure account/subscription
- VS Code with:
  - Azure Static Web Apps extension
  - Azure Functions extension
- Azure CLI installed locally *(optional — Cloud Shell in the portal works without this)*
- An OpenWeatherMap account + API key (see Part 3 below if you didn't finish this during the session)

If you're missing any of these, grab them before working back through the steps — everything else assumes they're in place.

---

## Part 1 — Scaffold the project (Vite + React)

```bash
npm create vite@latest weatherapp -- --template react
cd weatherapp
npm install
```

**Git init + push to your own repo:**
```bash
git init
git add .
git commit -m "Initial commit"
```
- Create a blank repo on GitHub named `weatherapp` (no README/.gitignore/license)
```bash
git remote add origin https://github.com/<your-username>/weatherapp.git
git branch -M main
git push -u origin main
```

---

## Part 2 — Create the Static Web App in Azure

Azure portal → **Create a Resource** → **Static Web Apps** → **Create**

| Setting | Value |
|---|---|
| Resource Group | new → `weatherapp` |
| Name | `weatherapp` |
| Plan type | Free |
| Source | GitHub → your repo → branch `main` |
| Build Preset | Vite (or Custom) |
| App location | `/` |
| Api location | leave empty for now |
| Output location | `dist` |

Create → wait for the auto-generated GitHub Actions workflow to run once → confirm the default page loads at the generated URL.

**Sync your local repo** with the workflow file Azure just committed:
```bash
git pull origin main
```

---

## Part 3 — Get an OpenWeatherMap API key

1. Sign up free at openweathermap.org
2. Go to your account → **API keys** tab → copy the default key (or generate a new one)
3. **New keys can take up to a couple of hours to activate** — if yours still isn't working, that's likely why, just give it a bit more time
4. You only need the free **Current Weather Data** + **5 Day / 3 Hour Forecast** endpoints — no credit card required for these

---

## Part 4 — Create the API function

### 4a. Scaffold via VS Code
`F1` → **Azure Static Web Apps: Create HTTP Function...** → Language: JavaScript → Name: `weather`

This creates `api/src/functions/weather.js` and sets up `api/package.json`, `host.json`, `local.settings.json`.


### 4b. Replace the contents of `api/src/functions/weather.js`

```javascript
const { app } = require('@azure/functions');

const CITIES = {
    lahore: { name: 'Lahore', lat: 31.55, lon: 74.34 },
    karachi: { name: 'Karachi', lat: 24.86, lon: 67.01 },
    islamabad: { name: 'Islamabad', lat: 33.68, lon: 73.05 },
    london: { name: 'London', lat: 51.51, lon: -0.13 },
    newyork: { name: 'New York', lat: 40.71, lon: -74.01 },
};

app.http('weather', {
    methods: ['GET'],
    authLevel: 'anonymous',
    handler: async (request, context) => {
        const cityKey = (request.query.get('city') || 'lahore').toLowerCase();
        const city = CITIES[cityKey];
        if (!city) return { status: 400, jsonBody: { error: 'Unknown city.' } };

        const apiKey = process.env.OPENWEATHER_API_KEY;
        if (!apiKey) {
            return { status: 500, jsonBody: { error: 'Missing OPENWEATHER_API_KEY setting.' } };
        }

        try {
            const currentUrl = `https://api.openweathermap.org/data/2.5/weather?lat=${city.lat}&lon=${city.lon}&units=metric&appid=${apiKey}`;
            const forecastUrl = `https://api.openweathermap.org/data/2.5/forecast?lat=${city.lat}&lon=${city.lon}&units=metric&appid=${apiKey}`;

            const [currentRes, forecastRes] = await Promise.all([fetch(currentUrl), fetch(forecastUrl)]);
            const current = await currentRes.json();
            const forecast = await forecastRes.json();

            if (current.cod !== 200) {
                return { status: 500, jsonBody: { error: current.message || 'OpenWeather error' } };
            }

            // Aggregate 3-hour forecast entries into daily min/max (next 3 days, picking the midday entry for the icon)
            const dayMap = {};
            forecast.list.forEach((entry) => {
                const date = entry.dt_txt.split(' ')[0];
                if (!dayMap[date]) dayMap[date] = { temps: [], middayEntry: null };
                dayMap[date].temps.push(entry.main.temp);
                if (entry.dt_txt.includes('12:00:00')) dayMap[date].middayEntry = entry;
            });

            const today = new Date().toISOString().split('T')[0];
            const nextDays = Object.keys(dayMap).filter((d) => d !== today).slice(0, 3);
            const dailyForecast = nextDays.map((date) => {
                const day = dayMap[date];
                const rep = day.middayEntry || forecast.list.find((e) => e.dt_txt.startsWith(date));
                return {
                    date,
                    max: Math.round(Math.max(...day.temps)),
                    min: Math.round(Math.min(...day.temps)),
                    code: rep.weather[0].id,
                };
            });

            return {
                status: 200,
                jsonBody: {
                    city: city.name,
                    current: {
                        temp: Math.round(current.main.temp),
                        feelsLike: Math.round(current.main.feels_like),
                        humidity: current.main.humidity,
                        wind: Math.round(current.wind.speed * 3.6), // m/s -> km/h
                        code: current.weather[0].id,
                    },
                    forecast: dailyForecast,
                },
            };
        } catch (err) {
            context.log('ERROR:', err.message);
            return { status: 500, jsonBody: { error: err.message } };
        }
    },
});
```

### 4d. Update the workflow YAML
Open `.github/workflows/azure-static-web-apps-*.yml`, set:
```yaml
app_location: "/"
api_location: "api"
output_location: "dist"
```

---

## Part 5 — Frontend files

### 5a. Replace `src/App.jsx`

```jsx
import { useState } from 'react';
import './App.css';

const CITIES = [
  { key: 'lahore', label: 'Lahore' },
  { key: 'karachi', label: 'Karachi' },
  { key: 'islamabad', label: 'Islamabad' },
  { key: 'london', label: 'London' },
  { key: 'newyork', label: 'New York' },
];

// OpenWeatherMap condition-id ranges -> emoji + label + theme
function getWeather(id) {
  if (id >= 200 && id < 300) return { icon: '⛈️', label: 'Thunderstorm', theme: 'stormy' };
  if (id >= 300 && id < 400) return { icon: '🌦️', label: 'Drizzle', theme: 'rainy' };
  if (id >= 500 && id < 600) return { icon: '🌧️', label: 'Rain', theme: 'rainy' };
  if (id >= 600 && id < 700) return { icon: '🌨️', label: 'Snow', theme: 'snowy' };
  if (id >= 700 && id < 800) return { icon: '🌫️', label: 'Fog/Haze', theme: 'cloudy' };
  if (id === 800) return { icon: '☀️', label: 'Clear sky', theme: 'sunny' };
  if (id > 800) return { icon: '⛅', label: 'Cloudy', theme: 'cloudy' };
  return { icon: '🌡️', label: 'Unknown', theme: 'cloudy' };
}

const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function App() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [activeCity, setActiveCity] = useState(null);

  const fetchWeather = async (cityKey) => {
    setLoading(true);
    setActiveCity(cityKey);
    const res = await fetch(`/api/weather?city=${cityKey}`);
    const json = await res.json();
    setData(json);
    setLoading(false);
  };

  const theme = data ? getWeather(data.current.code).theme : 'sunny';

  return (
    <div className={`sky sky--${theme}`}>
      <div className="app">
        <h1 className="eyebrow">SkyCheck</h1>
        <p className="tagline">Pick a city, get the forecast</p>

        <div className="city-row">
          {CITIES.map((c) => (
            <button
              key={c.key}
              className={`city-pill ${activeCity === c.key ? 'active' : ''}`}
              onClick={() => fetchWeather(c.key)}
            >
              {c.label}
            </button>
          ))}
        </div>

        {loading && <p className="status">Loading…</p>}

        {data && !loading && (
          <>
            <div className="current-card">
              <div className="current-icon">{getWeather(data.current.code).icon}</div>
              <div className="current-temp">{data.current.temp}°</div>
              <div className="current-label">{data.city} · {getWeather(data.current.code).label}</div>
              <div className="stat-row">
                <div className="stat"><span>Feels like</span><strong>{data.current.feelsLike}°</strong></div>
                <div className="stat"><span>Humidity</span><strong>{data.current.humidity}%</strong></div>
                <div className="stat"><span>Wind</span><strong>{data.current.wind} km/h</strong></div>
              </div>
            </div>

            <div className="forecast-row">
              {data.forecast.map((day) => {
                const d = new Date(day.date);
                const w = getWeather(day.code);
                return (
                  <div className="forecast-day" key={day.date}>
                    <div className="fd-name">{DAY_NAMES[d.getDay()]}</div>
                    <div className="fd-icon">{w.icon}</div>
                    <div className="fd-temps"><strong>{day.max}°</strong> <span>{day.min}°</span></div>
                  </div>
                );
              })}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

export default App;
```

### 5b. Replace `src/App.css`

```css
@import url('https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@500;700&family=Inter:wght@400;500;600&display=swap');

* { box-sizing: border-box; margin: 0; padding: 0; }
body { font-family: 'Inter', system-ui, sans-serif; }

.sky {
  min-height: 100vh;
  display: flex;
  justify-content: center;
  align-items: center;
  padding: 40px 20px;
  transition: background 0.6s ease;
}

.sky--sunny  { background: linear-gradient(160deg, #ffb347 0%, #ff7e5f 45%, #4a90a4 100%); }
.sky--cloudy { background: linear-gradient(160deg, #8e9eab 0%, #5c6b73 50%, #2c3e50 100%); }
.sky--rainy  { background: linear-gradient(160deg, #4b6cb7 0%, #3a4a6b 50%, #182848 100%); }
.sky--snowy  { background: linear-gradient(160deg, #bdc3c7 0%, #7f8c9a 50%, #4a5a68 100%); }
.sky--stormy { background: linear-gradient(160deg, #2c3e50 0%, #1a1a2e 60%, #0f0f1a 100%); }

.app { width: 100%; max-width: 420px; text-align: center; }

.eyebrow {
  font-family: 'Space Grotesk', sans-serif;
  font-weight: 700;
  font-size: 28px;
  color: white;
  letter-spacing: -0.5px;
}

.tagline {
  color: rgba(255,255,255,0.75);
  font-size: 14px;
  margin-top: 4px;
  margin-bottom: 24px;
}

.city-row {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  justify-content: center;
  margin-bottom: 28px;
}

.city-pill {
  padding: 8px 16px;
  border: 1px solid rgba(255,255,255,0.35);
  border-radius: 999px;
  background: rgba(255,255,255,0.12);
  color: white;
  font-size: 13px;
  font-weight: 500;
  cursor: pointer;
  backdrop-filter: blur(6px);
  transition: all 0.2s ease;
}

.city-pill:hover { background: rgba(255,255,255,0.25); }
.city-pill.active { background: white; color: #2c3e50; }

.status { color: white; font-size: 14px; }

.current-card {
  background: rgba(255,255,255,0.14);
  backdrop-filter: blur(14px);
  border: 1px solid rgba(255,255,255,0.25);
  border-radius: 20px;
  padding: 32px 24px;
  color: white;
  animation: rise 0.4s ease;
}

@keyframes rise {
  from { opacity: 0; transform: translateY(10px); }
  to { opacity: 1; transform: translateY(0); }
}

.current-icon { font-size: 56px; }

.current-temp {
  font-family: 'Space Grotesk', sans-serif;
  font-size: 64px;
  font-weight: 700;
  line-height: 1;
  margin: 8px 0 4px;
}

.current-label {
  font-size: 14px;
  color: rgba(255,255,255,0.85);
  margin-bottom: 20px;
}

.stat-row {
  display: flex;
  justify-content: space-around;
  border-top: 1px solid rgba(255,255,255,0.2);
  padding-top: 16px;
}

.stat { display: flex; flex-direction: column; gap: 4px; }
.stat span { font-size: 11px; color: rgba(255,255,255,0.65); text-transform: uppercase; letter-spacing: 0.5px; }
.stat strong { font-family: 'Space Grotesk', sans-serif; font-size: 18px; }

.forecast-row { display: flex; gap: 10px; margin-top: 16px; }

.forecast-day {
  flex: 1;
  background: rgba(255,255,255,0.1);
  border: 1px solid rgba(255,255,255,0.2);
  border-radius: 14px;
  padding: 14px 8px;
  color: white;
}

.fd-name { font-size: 12px; color: rgba(255,255,255,0.7); margin-bottom: 6px; }
.fd-icon { font-size: 22px; margin-bottom: 6px; }
.fd-temps strong { font-size: 14px; }
.fd-temps span { font-size: 12px; color: rgba(255,255,255,0.6); margin-left: 4px; }

@media (max-width: 400px) {
  .current-temp { font-size: 52px; }
}
```

---

## Part 6 — Configure the API key (local + production)

### 6a. Local — `api/local.settings.json`

```json
{
  "IsEncrypted": false,
  "Values": {
    "AzureWebJobsStorage": "",
    "FUNCTIONS_WORKER_RUNTIME": "node",
    "OPENWEATHER_API_KEY": "<your real key here>"
  }
}
```
Replace the whole placeholder (including `< >`) with your real key as a plain string.

**Before doing anything else, confirm this file is git-ignored:**
```powershell
Select-String -Path .gitignore -Pattern "local.settings.json"
```
- If it prints a matching line → safe, it's ignored
- If it prints nothing → add it before you commit anything:
```powershell
Add-Content .gitignore "`napi/local.settings.json"
```
Then confirm with `git status` that `api/local.settings.json` never appears in the list of files to be committed.

### 6b. Test locally
```bash
npm run build
swa start dist --api-location api
```
Click a city at `http://localhost:4280` — confirm real OpenWeatherMap data returns (not the "Missing OPENWEATHER_API_KEY setting" error).

### 6c. Production — Azure portal

1. Azure portal → open your Static Web App resource
2. **Settings → Environment variables**
3. Confirm you're on the **Production** tab
4. **+ Add**
5. Name: `OPENWEATHER_API_KEY` (exact spelling — must match `process.env.OPENWEATHER_API_KEY` in the code)
6. Value: your real key
7. Click **Apply** on that panel
8. Click the outer **Apply** button on the Environment variables page too — this second click is the one that actually saves it

> Environment variable changes apply without needing a new deploy — you don't have to push again just to pick this up.

### 6d. Verify directly (bypasses the frontend, shows the raw API response)
```
https://<your-site>.azurestaticapps.net/api/weather?city=lahore
```
Should return real weather JSON. If you still see `{"error":"Missing OPENWEATHER_API_KEY setting."}`, the portal setting didn't save — go back and check for typos or a missed second Apply click.

**Recap:** the key never appears in `App.jsx`, never appears in the GitHub repo, and never reaches the browser. The frontend only ever calls your own `/api/weather` — your Function is the only thing that knows the real key, reads it via `process.env.OPENWEATHER_API_KEY`, and uses it server-side to call OpenWeatherMap. That's the entire reason this needs a backend instead of calling OpenWeatherMap directly from the browser.

---

## Part 7 — Test locally before every push

```bash
npm run build
swa start dist --api-location api
```
Open `http://localhost:4280`, click 2–3 city buttons, confirm the background shifts and the forecast strip populates with real numbers. Ctrl+C to stop.

---

## Part 8 — Push and deploy

```bash
git add .
git commit -m "feat: weather app with OpenWeatherMap API key config"
git push
```

Then:
- GitHub repo → **Actions** tab → watch the workflow run go green
- Confirm the portal environment variable from Part 6c is set (if not done already)
- Visit your Static Web App's live URL
- Click through the same cities you tested locally to confirm the deployed API responds correctly

---

### Optional — Configure App Settings via Azure CLI

Instead of the Azure Portal, you can also set, view, and delete app settings from the command line (via Cloud Shell or local Azure CLI).

**Set (add or update) the API key:**
```bash
az staticwebapp appsettings set --name weatherapp --setting-names "OPENWEATHER_API_KEY=your_real_key_here"
```
> Replace `weatherapp` with your actual app name, and `your_real_key_here` with your real OpenWeatherMap key. Multiple settings can be set at once by passing multiple `name=value` pairs to `--setting-names`.

**View all settings (confirms the key is set):**
```bash
az staticwebapp appsettings list --name weatherapp
```

**Delete the key (if you ever need to rotate or remove it):**
```bash
az staticwebapp appsettings delete --name weatherapp --setting-names "OPENWEATHER_API_KEY"
```

**Note:** `set` and `delete` redact their output for security — you won't see the actual key value echoed back. Use `list` to confirm the real value is set correctly.

---


## Where to go from here

- Swap in more cities, or let users type any city name and geocode it via OpenWeatherMap's geocoding endpoint
- Add a simple loading skeleton instead of the plain "Loading…" text
- Try deploying a second, unrelated API function to the same Static Web App to see how routing under `/api/*` scales

Thanks again for joining — reach out if you get stuck rebuilding any part of this on your own.
