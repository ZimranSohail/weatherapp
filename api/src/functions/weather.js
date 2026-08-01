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