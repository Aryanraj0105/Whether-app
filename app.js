const cityInput = document.getElementById('city-input');
const searchBtn = document.getElementById('search-btn');
const geoBtn = document.getElementById('geo-btn');
const unitToggle = document.getElementById('unit-toggle');
const weatherContent = document.getElementById('weather-content');
const loadingSpinner = document.getElementById('loading');
const errorMessage = document.getElementById('error-message');
const body = document.getElementById('body-bg');

// Elements to update
const cityNameEl = document.getElementById('city-name');
const dateTimeEl = document.getElementById('date-time');
const tempEl = document.getElementById('temperature');
const conditionEl = document.getElementById('condition');
const weatherIconEl = document.getElementById('weather-icon');
const windSpeedEl = document.getElementById('wind-speed');
const humidityEl = document.getElementById('humidity');
const feelsLikeEl = document.getElementById('feels-like');
const pressureEl = document.getElementById('pressure');
const forecastContainer = document.getElementById('forecast-container');

// State
let currentUnit = 'C'; // 'C' or 'F'
let currentCity = 'New York'; // Default city

// --- Helper Functions ---

function formatDate(date, timezone) {
    const options = {
        weekday: 'long',
        day: 'numeric',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
        timeZone: timezone
    };
    return new Intl.DateTimeFormat('en-US', options).format(date);
}

function convertTemp(temp, unit) {
    if (unit === 'F') {
        return Math.round((temp * 9 / 5) + 32);
    }
    return Math.round(temp);
}

// Map WMO codes to OpenWeatherMap icon codes and background styles
function getWeatherCodeInfo(code, isDay = 1) {
    let iconCode = '01d';
    let bgClass = 'bg-sunny';
    let condition = 'Clear Sky';

    // WMO Code Table
    // 0: Clear sky
    // 1-3: Mainly clear, partly cloudy, overcast
    // 45,48: Fog
    // 51-55: Drizzle
    // 61-65: Rain
    // 71-77: Snow
    // 80-82: Showers
    // 95-99: Thunderstorm

    if (code === 0) {
        iconCode = isDay ? '01d' : '01n';
        bgClass = isDay ? 'bg-sunny' : 'bg-night';
        condition = isDay ? 'Sunny' : 'Clear Night';
    } else if (code === 1) {
        iconCode = isDay ? '02d' : '02n';
        bgClass = 'bg-cloudy';
        condition = 'Mainly Clear';
    } else if (code === 2) {
        iconCode = isDay ? '03d' : '03n';
        bgClass = 'bg-cloudy';
        condition = 'Partly Cloudy';
    } else if (code === 3) {
        iconCode = isDay ? '04d' : '04n';
        bgClass = 'bg-cloudy';
        condition = 'Overcast';
    } else if ([45, 48].includes(code)) {
        iconCode = isDay ? '50d' : '50n';
        bgClass = 'bg-cloudy';
        condition = 'Fog';
    } else if ([51, 53, 55, 61, 63, 65, 80, 81, 82].includes(code)) {
        iconCode = isDay ? '10d' : '10n'; // Rain
        bgClass = 'bg-rainy';
        condition = 'Rain';
    } else if ([71, 73, 75, 77, 85, 86].includes(code)) {
        iconCode = isDay ? '13d' : '13n';
        bgClass = 'bg-snow';
        condition = 'Snow';
    } else if ([95, 96, 99].includes(code)) {
        iconCode = isDay ? '11d' : '11n';
        bgClass = 'bg-night'; // Thunderstorms feel dark
        condition = 'Thunderstorm';
    }

    const iconUrl = `https://openweathermap.org/img/wn/${iconCode}@4x.png`;
    return { icon: iconUrl, bgClass, condition };
}

// --- API Calls ---

async function fetchGeocoding(city) {
    try {
        const response = await fetch(`https://geocoding-api.open-meteo.com/v1/search?name=${city}&count=1&language=en&format=json`);
        const data = await response.json();
        if (!data.results || data.results.length === 0) {
            throw new Error('City not found');
        }
        return data.results[0];
    } catch (error) {
        showError(true);
        console.error(error);
        return null;
    }
}

async function fetchWeather(lat, lon, cityName) {
    showLoading(true);
    showError(false);

    try {
        const response = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,relative_humidity_2m,apparent_temperature,is_day,precipitation,rain,showers,snowfall,weather_code,cloud_cover,pressure_msl,surface_pressure,wind_speed_10m,wind_direction_10m&daily=weather_code,temperature_2m_max,temperature_2m_min&timezone=auto`);
        const data = await response.json();

        updateUI(data, cityName);
    } catch (error) {
        console.error('Error fetching weather:', error);
        showError(true);
    } finally {
        showLoading(false);
    }
}

// --- UI Updates ---

function updateUI(data, cityName) {
    const current = data.current;
    const daily = data.daily;
    const timezone = data.timezone; // "America/New_York"

    // Update Main Info
    cityNameEl.textContent = cityName;
    dateTimeEl.textContent = formatDate(new Date(), timezone);

    const tempValue = convertTemp(current.temperature_2m, currentUnit);
    tempEl.innerHTML = `${tempValue}°`;

    // Condition & Icon
    const weatherInfo = getWeatherCodeInfo(current.weather_code, current.is_day);
    conditionEl.textContent = weatherInfo.condition;
    weatherIconEl.src = weatherInfo.icon;

    // Background Theme UPDATE
    // Only update if changed to avoid jitter
    if (!body.classList.contains(weatherInfo.bgClass)) {
        // Remove old bg classes
        body.classList.remove('bg-sunny', 'bg-cloudy', 'bg-rainy', 'bg-night', 'bg-snow');
        body.classList.add(weatherInfo.bgClass);
    }

    // Details - with fallback for missing data
    windSpeedEl.textContent = `${current.wind_speed_10m || 0} km/h`;
    humidityEl.textContent = `${current.relative_humidity_2m || 0}%`;

    const feelsLikeVal = convertTemp(current.apparent_temperature, currentUnit);
    feelsLikeEl.textContent = `${feelsLikeVal}°`;

    pressureEl.textContent = `${current.pressure_msl || current.surface_pressure || 1013} hPa`;

    // Forecast
    forecastContainer.innerHTML = '';

    // We display 5 days starting from 'tomorrow' (index 1)
    for (let i = 1; i <= 5; i++) {
        if (!daily.time[i]) break;

        // Create date object from date string (YYYY-MM-DD)
        // We append 'T00:00:00' to ensure local parsing or standard parsing, 
        // but here just parsing the string is enough for weekday.
        const dateObj = new Date(daily.time[i] + 'T00:00:00');
        const options = { weekday: 'short' };
        const dateStr = new Intl.DateTimeFormat('en-US', options).format(dateObj);

        const maxTemp = convertTemp(daily.temperature_2m_max[i], currentUnit);
        const minTemp = convertTemp(daily.temperature_2m_min[i], currentUnit);
        const code = daily.weather_code[i];

        // Always show day icon for forecast
        const info = getWeatherCodeInfo(code, 1);

        const forecastItem = document.createElement('div');
        forecastItem.className = 'glass-card flex flex-col items-center gap-2 p-3 rounded-xl hover:bg-white/20 transition duration-300 fade-in';
        forecastItem.style.animationDelay = `${i * 0.1}s`;

        forecastItem.innerHTML = `
            <p class="text-sm font-medium opacity-90">${dateStr}</p>
            <img src="${info.icon}" class="w-10 h-10 drop-shadow-md" alt="${info.condition}">
            <div class="text-sm font-bold flex gap-2">
                <span>${maxTemp}°</span>
                <span class="opacity-60 font-normal">${minTemp}°</span>
            </div>
        `;
        forecastContainer.appendChild(forecastItem);
    }
}

function showLoading(show) {
    if (show) {
        loadingSpinner.classList.remove('hidden');
        weatherContent.classList.add('opacity-0');
        errorMessage.classList.add('hidden');
    } else {
        loadingSpinner.classList.add('hidden');
        weatherContent.classList.remove('opacity-0');
    }
}

function showError(show) {
    if (show) {
        errorMessage.classList.remove('hidden');
        loadingSpinner.classList.add('hidden');
    } else {
        errorMessage.classList.add('hidden');
    }
}

// --- Event Listeners ---

searchBtn.addEventListener('click', () => {
    const city = cityInput.value.trim();
    if (city) {
        handleCitySearch(city);
    }
});

cityInput.addEventListener('keypress', (e) => {
    if (e.key === 'Enter') {
        const city = cityInput.value.trim();
        if (city) {
            handleCitySearch(city);
        }
    }
});

async function handleCitySearch(city) {
    // Basic interaction feedback
    searchBtn.classList.add('scale-90');
    setTimeout(() => searchBtn.classList.remove('scale-90'), 150);

    const locationData = await fetchGeocoding(city);
    if (locationData) {
        currentCity = locationData.name;
        // Optionally append state/country
        if (locationData.admin1) currentCity += `, ${locationData.admin1}`;
        else if (locationData.country_code) currentCity += `, ${locationData.country_code}`;

        fetchWeather(locationData.latitude, locationData.longitude, locationData.name); // Pass original name for cleaner display? or full?
        // Let's pass the formatted name
        // actually simpler to just show City Name as header
        fetchWeather(locationData.latitude, locationData.longitude, locationData.name);
    }
}

unitToggle.addEventListener('click', () => {
    currentUnit = currentUnit === 'C' ? 'F' : 'C';
    unitToggle.textContent = `°${currentUnit}`;

    // Quick re-update if data was stored, but re-fetching is safer for sync
    // Ideally we store 'lastFetchedData' globally to avoid API spam.
    // Let's optimize:
    if (lastFetchedData && lastFetchedCity) {
        updateUI(lastFetchedData, lastFetchedCity);
    } else {
        handleCitySearch(currentCity); // Fallback
    }
});

// Cache for unit toggle
let lastFetchedData = null;
let lastFetchedCity = "";

// Wrap original updateUI to cache data
const originalUpdateUI = updateUI;
updateUI = (data, city) => {
    lastFetchedData = data;
    lastFetchedCity = city;
    originalUpdateUI(data, city);
};


geoBtn.addEventListener('click', () => {
    if (navigator.geolocation) {
        showLoading(true);
        navigator.geolocation.getCurrentPosition(async (position) => {
            const { latitude, longitude } = position.coords;
            // No reverse geocoding in this free tier easily, so we use a placeholder or coordinates
            // Actually, we can use the geocoding API to reverse? No, Open-Meteo Geocoding is search only.
            // We'll just say "My Location"
            fetchWeather(latitude, longitude, "My Location");
        }, (error) => {
            console.error(error);
            alert("Unable to retrieve your location. Check browser permissions.");
            showLoading(false);
        });
    } else {
        alert("Geolocation is not supported by this browser.");
    }
});

// Initial Load
document.addEventListener('DOMContentLoaded', () => {
    handleCitySearch('New York');
});
