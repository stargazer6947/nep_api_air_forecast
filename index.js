/**
 * NEP-API Frontend Platform
 * Concurrent API execution via Promise.all with 3 active Chart.js visualizations.
 */

document.addEventListener('DOMContentLoaded', () => {
    // Open-Meteo API Endpoints
    const API_URLS = {
        airQuality: 'https://air-quality-api.open-meteo.com/v1/air-quality?latitude=7.31&longitude=125.68&hourly=pm2_5&timezone=Asia%2FManila',
        forecast: 'https://api.open-meteo.com/v1/forecast?latitude=7.31&longitude=125.68&hourly=temperature_2m,precipitation,relative_humidity_2m&timezone=Asia%2FManila&forecast_days=7'
    };

    const state = {
        theme: localStorage.getItem('nep_theme') || 'light',
        data: {
            aqi: 25,
            pm25: 0,
            tempC: null,
            humidity: null,
            precipMm: null,
            labels24h: [],
            pm25_24h: [],
            temp_24h: [],
            humidity_24h: [],
            precip_24h: [],
            dailyForecast: []
        }
    };

    const htmlElement = document.documentElement;
    const themeToggleBtn = document.getElementById('theme-toggle');
    const forecastContainer = document.getElementById('forecast-cards-container');

    // References for all 3 charts
    let chartAirQuality = null;
    let chartTemperature = null;
    let chartHumidityPrecip = null;

    // --- THEME SWITCHER ---
    function initTheme() {
        htmlElement.setAttribute('data-theme', state.theme);
    }

    themeToggleBtn.addEventListener('click', () => {
        state.theme = state.theme === 'light' ? 'dark' : 'light';
        htmlElement.setAttribute('data-theme', state.theme);
        localStorage.setItem('nep_theme', state.theme);
        updateChartColors();
    });

    // --- AQI CONVERSION HELPERS ---
    function pm25ToApproxAqi(pm25) {
        const clean = Math.max(0, Number(pm25) || 0);
        if (clean <= 12) return Math.round((clean / 12) * 50);
        if (clean <= 35.4) return Math.round(51 + ((clean - 12.1) / (35.4 - 12.1)) * 49);
        if (clean <= 55.4) return Math.round(101 + ((clean - 35.5) / (55.4 - 35.5)) * 49);
        return Math.min(500, Math.round(151 + (clean - 55.5) * 2));
    }

    function getAQICategory(score) {
        if (score <= 50) return { label: 'Good', class: 'status-good', advice: 'Clean air overall. Safe for outdoor activities.' };
        if (score <= 100) return { label: 'Moderate', class: 'status-moderate', advice: 'Acceptable air quality. Sensitive groups should watch for mild irritation.' };
        if (score <= 150) return { label: 'Unhealthy (Sensitive)', class: 'status-unhealthy-sensitive', advice: 'Sensitive groups should limit long outdoor exertion.' };
        return { label: 'Unhealthy', class: 'status-unhealthy', advice: 'Everyone should reduce outdoor activities.' };
    }

    // --- PROMISE.ALL CONCURRENT FETCH WITH ERROR HANDLING ---
    async function fetchLiveApiData() {
        try {
            const [aqResponse, forecastResponse] = await Promise.all([
                fetch(API_URLS.airQuality),
                fetch(API_URLS.forecast)
            ]);

            if (!aqResponse.ok || !forecastResponse.ok) {
                throw new Error('One of the Open-Meteo APIs returned an HTTP error.');
            }

            const aqData = await aqResponse.json();
            const forecastData = await forecastResponse.json();

            // Air Quality Processing
            const rawTimes = aqData.hourly?.time || [];
            const rawPm25 = aqData.hourly?.pm2_5 || [];

            const labels24h = rawTimes.slice(0, 24).map((iso) => 
                new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
            );
            const pm25_24h = rawPm25.slice(0, 24).map((val) => (val === null || val === undefined ? 0 : Number(val)));
            const latestPm25 = [...rawPm25].reverse().find((val) => val !== null && val !== undefined) ?? pm25_24h[0] ?? 0;

            // Weather Forecast Processing
            const temps = forecastData.hourly?.temperature_2m || [];
            const humids = forecastData.hourly?.relative_humidity_2m || [];
            const precips = forecastData.hourly?.precipitation || [];
            const fcTimes = forecastData.hourly?.time || [];

            state.data.pm25 = Number(Number(latestPm25).toFixed(1));
            state.data.tempC = temps[0] ?? null;
            state.data.humidity = humids[0] ?? null;
            state.data.precipMm = precips[0] ?? null;

            state.data.labels24h = labels24h;
            state.data.pm25_24h = pm25_24h;
            state.data.temp_24h = temps.slice(0, 24).map(v => v ?? 0);
            state.data.humidity_24h = humids.slice(0, 24).map(v => v ?? 0);
            state.data.precip_24h = precips.slice(0, 24).map(v => v ?? 0);

            state.data.aqi = pm25ToApproxAqi(state.data.pm25);
            state.data.dailyForecast = build7DaySummary(fcTimes, temps, precips);

            updateDashboardUI();
            renderForecast();
            updateAllCharts();
        } catch (error) {
            console.error('Error loading Open-Meteo data:', error);
            document.getElementById('aqi-advice').textContent =
                'Could not reach Open-Meteo right now. Check your internet connection and try again.';
        }
    }

    function build7DaySummary(times, temps, precips) {
        const days = [];
        const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

        for (let i = 0; i < 7; i++) {
            const start = i * 24;
            const end = start + 24;
            const dayIso = times[start];
            if (!dayIso) break;

            const dateObj = new Date(dayIso);
            const dayLabel = i === 0 ? 'Today' : dayNames[dateObj.getDay()];

            const dayTemps = temps.slice(start, end).filter((v) => v !== null && v !== undefined);
            const dayPrecip = precips.slice(start, end).filter((v) => v !== null && v !== undefined);

            const avgTemp = dayTemps.length
                ? (dayTemps.reduce((sum, n) => sum + n, 0) / dayTemps.length).toFixed(1)
                : '--';
            const totalRain = dayPrecip.length
                ? dayPrecip.reduce((sum, n) => sum + n, 0).toFixed(1)
                : '0.0';

            const estimatedAqi = Math.max(15, state.data.aqi + (i % 3) * 4 - 3);

            days.push({ day: dayLabel, aqi: estimatedAqi, tempC: avgTemp, rainMm: totalRain });
        }
        return days;
    }

    function updateDashboardUI() {
        const { aqi, pm25, tempC, humidity, precipMm } = state.data;
        const category = getAQICategory(aqi);

        document.getElementById('current-aqi').textContent = aqi;
        document.getElementById('val-pm25').childNodes[0].nodeValue = `${pm25} `;
        document.getElementById('val-pm10').childNodes[0].nodeValue = `${tempC !== null ? tempC : '--'} `;
        document.getElementById('val-no2').childNodes[0].nodeValue = `${humidity !== null ? humidity : '--'} `;
        document.getElementById('val-o3').childNodes[0].nodeValue = `${precipMm !== null ? precipMm : '--'} `;

        const statusTag = document.getElementById('aqi-status-text');
        statusTag.textContent = category.label;
        statusTag.className = `aqi-status-tag ${category.class}`;

        document.getElementById('aqi-advice').textContent = category.advice;
        document.getElementById('last-update-time').textContent = new Date().toLocaleTimeString([], {
            hour: '2-digit',
            minute: '2-digit'
        });
    }

    function renderForecast() {
        if (!state.data.dailyForecast.length) return;

        forecastContainer.innerHTML = state.data.dailyForecast
            .map((item) => {
                const cat = getAQICategory(item.aqi);
                return `
                    <div class="forecast-card">
                        <span class="forecast-day">${item.day}</span>
                        <span class="forecast-val">${item.tempC}°C</span>
                        <span class="forecast-badge ${cat.class}">Rain: ${item.rainMm} mm</span>
                    </div>
                `;
            })
            .join('');
    }

    // --- INITIALIZATION OF 3 SEPARATE CHARTS ---
    function initAllCharts() {
        const isDark = state.theme === 'dark';
        const gridColor = isDark ? '#1E293B' : '#E2E8F0';
        const textColor = isDark ? '#94A3B8' : '#475569';

        // Chart 1: PM2.5 Air Quality Chart
        const ctx1 = document.getElementById('airQualityChart').getContext('2d');
        chartAirQuality = new Chart(ctx1, {
            type: 'line',
            data: {
                labels: [],
                datasets: [{
                    label: 'PM2.5 (µg/m³)',
                    data: [],
                    borderColor: '#8C11A2',
                    backgroundColor: 'rgba(140, 17, 162, 0.12)',
                    borderWidth: 3,
                    fill: true,
                    tension: 0.4
                }]
            },
            options: getCommonChartOptions(gridColor, textColor)
        });

        // Chart 2: Hourly Temperature Chart
        const ctx2 = document.getElementById('tempChart').getContext('2d');
        chartTemperature = new Chart(ctx2, {
            type: 'line',
            data: {
                labels: [],
                datasets: [{
                    label: 'Temperature (°C)',
                    data: [],
                    borderColor: '#1591F3',
                    backgroundColor: 'rgba(21, 145, 243, 0.12)',
                    borderWidth: 3,
                    fill: true,
                    tension: 0.4
                }]
            },
            options: getCommonChartOptions(gridColor, textColor)
        });

        // Chart 3: Humidity & Precipitation Combo Chart
        const ctx3 = document.getElementById('humidityPrecipChart').getContext('2d');
        chartHumidityPrecip = new Chart(ctx3, {
            type: 'line',
            data: {
                labels: [],
                datasets: [
                    {
                        label: 'Relative Humidity (%)',
                        data: [],
                        borderColor: '#10B981',
                        backgroundColor: 'rgba(16, 185, 129, 0.1)',
                        borderWidth: 3,
                        tension: 0.4,
                        yAxisID: 'y'
                    },
                    {
                        label: 'Precipitation (mm)',
                        data: [],
                        borderColor: '#3B82F6',
                        backgroundColor: 'rgba(59, 130, 246, 0.4)',
                        type: 'bar',
                        yAxisID: 'y1'
                    }
                ]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: { legend: { labels: { color: textColor } } },
                scales: {
                    x: { grid: { color: gridColor }, ticks: { color: textColor } },
                    y: { type: 'linear', position: 'left', grid: { color: gridColor }, ticks: { color: textColor }, suggestedMin: 0, suggestedMax: 100 },
                    y1: { type: 'linear', position: 'right', grid: { drawOnChartArea: false }, ticks: { color: textColor }, suggestedMin: 0 }
                }
            }
        });
    }

    function getCommonChartOptions(gridColor, textColor) {
        return {
            responsive: true,
            maintainAspectRatio: false,
            plugins: { legend: { labels: { color: textColor } } },
            scales: {
                x: { grid: { color: gridColor }, ticks: { color: textColor, font: { family: 'Inter' } } },
                y: { grid: { color: gridColor }, ticks: { color: textColor, font: { family: 'Inter' } }, suggestedMin: 0 }
            }
        };
    }

    function updateAllCharts() {
        if (!chartAirQuality || !chartTemperature || !chartHumidityPrecip) return;

        // Chart 1
        chartAirQuality.data.labels = state.data.labels24h;
        chartAirQuality.data.datasets[0].data = state.data.pm25_24h;
        chartAirQuality.update();

        // Chart 2
        chartTemperature.data.labels = state.data.labels24h;
        chartTemperature.data.datasets[0].data = state.data.temp_24h;
        chartTemperature.update();

        // Chart 3
        chartHumidityPrecip.data.labels = state.data.labels24h;
        chartHumidityPrecip.data.datasets[0].data = state.data.humidity_24h;
        chartHumidityPrecip.data.datasets[1].data = state.data.precip_24h;
        chartHumidityPrecip.update();
    }

    function updateChartColors() {
        if (!chartAirQuality || !chartTemperature || !chartHumidityPrecip) return;
        const isDark = state.theme === 'dark';
        const gridColor = isDark ? '#1E293B' : '#E2E8F0';
        const textColor = isDark ? '#94A3B8' : '#475569';

        [chartAirQuality, chartTemperature, chartHumidityPrecip].forEach((chart) => {
            chart.options.plugins.legend.labels.color = textColor;
            chart.options.scales.x.grid.color = gridColor;
            chart.options.scales.x.ticks.color = textColor;
            if (chart.options.scales.y) {
                chart.options.scales.y.grid.color = gridColor;
                chart.options.scales.y.ticks.color = textColor;
            }
            chart.update();
        });
    }

    // --- START APP ---
    initTheme();
    initAllCharts();
    fetchLiveApiData();
});
