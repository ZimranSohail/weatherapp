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