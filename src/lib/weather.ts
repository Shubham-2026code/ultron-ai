import type { WeatherReport } from "./types";

const WMO_CODES: Record<number, string> = {
  0: "Clear sky",
  1: "Mainly clear",
  2: "Partly cloudy",
  3: "Overcast",
  45: "Foggy",
  48: "Depositing rime fog",
  51: "Light drizzle",
  53: "Moderate drizzle",
  55: "Dense drizzle",
  61: "Light rain",
  63: "Moderate rain",
  65: "Heavy rain",
  71: "Light snow",
  73: "Moderate snow",
  75: "Heavy snow",
  80: "Rain showers",
  81: "Heavy showers",
  82: "Violent showers",
  95: "Thunderstorm",
  96: "Thunderstorm with hail",
  99: "Severe thunderstorm",
};

export async function fetchWeather(cityInput: string): Promise<WeatherReport> {
  const city = (cityInput || "Mumbai").trim().slice(0, 80);

  const geoRes = await fetch(
    `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(city)}&count=1&language=en&format=json`,
    { cache: "no-store" }
  );
  if (!geoRes.ok) {
    throw new Error(`Geocoding failed (${geoRes.status})`);
  }

  const geoJson = (await geoRes.json()) as {
    results?: Array<{
      name: string;
      admin1?: string;
      country?: string;
      latitude: number;
      longitude: number;
    }>;
  };

  const place = geoJson.results?.[0];
  if (!place) {
    throw new Error(`City "${city}" not found. Try Mumbai, Delhi, Pune, or Bengaluru.`);
  }

  const wxRes = await fetch(
    `https://api.open-meteo.com/v1/forecast?latitude=${place.latitude}&longitude=${place.longitude}&current=temperature_2m,relative_humidity_2m,apparent_temperature,is_day,weather_code,wind_speed_10m&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max&timezone=auto&forecast_days=1`,
    { cache: "no-store" }
  );
  if (!wxRes.ok) {
    throw new Error(`Weather API error (${wxRes.status})`);
  }

  const wx = (await wxRes.json()) as {
    current: {
      temperature_2m: number;
      relative_humidity_2m: number;
      apparent_temperature: number;
      is_day: number;
      weather_code: number;
      wind_speed_10m: number;
    };
    daily: {
      temperature_2m_max: number[];
      temperature_2m_min: number[];
      precipitation_probability_max: number[];
    };
  };

  const temp = Math.round(wx.current.temperature_2m);
  const feels = Math.round(wx.current.apparent_temperature);
  const precip = Math.round(wx.daily.precipitation_probability_max?.[0] ?? 0);
  const condition = WMO_CODES[wx.current.weather_code] || "Mixed conditions";

  let advice = "Comfortable conditions for heading out.";
  if (precip >= 55) advice = "High chance of rain — carry an umbrella.";
  else if (temp >= 36) advice = "Very hot outside — stay hydrated and avoid peak sun.";
  else if (temp <= 14) advice = "Cool weather — consider a light jacket.";
  else if (wx.current.wind_speed_10m >= 30) advice = "Breezy/windy conditions outdoors.";

  return {
    city: place.name,
    region: place.admin1,
    country: place.country,
    temperatureC: temp,
    feelsLikeC: feels,
    humidity: Math.round(wx.current.relative_humidity_2m),
    windKph: Math.round(wx.current.wind_speed_10m),
    condition,
    isDay: wx.current.is_day === 1,
    highC: Math.round(wx.daily.temperature_2m_max?.[0] ?? temp),
    lowC: Math.round(wx.daily.temperature_2m_min?.[0] ?? temp),
    precipChance: precip,
    advice,
    fetchedAt: new Date().toISOString(),
  };
}
