/**
 * NEP-API Frontend (Beginner-Friendly Live API Version)
 * Fetches real Air Quality + Weather Forecast data from Open-Meteo
 * and updates the cards, forecast grid, and Chart.js chart.
 */

document.addEventListener('DOMContentLoaded', () => {
    // 1. Your two real Open-Meteo API endpoints
    const API_URLS = {
        airQuality: 'https://air-quality-api.open-meteo.com/v1/air-quality?latitude=7.31&longitude=125.68&hourly=pm2_5&timezone=Asia%2FManila',
        forecast: 'https://api.open-meteo.com/v1/forecast?latitude=7.31&longitude=125.68&hourly=temperature_2m,precipitation,relative_humidity_2m&timezone=Asia%2FManila&forecast_days=7'
    };

    // 2. Central app state (holds current values + fetched API arrays)
    const state = {
        theme: localStorage.getItem('nep_theme') || 'light',
        activeRange: '24h',
        data: {
            aqi: 25,
            pm25: 0,
            pm10: 0,
            no2: 0,
            o3: 0,
            tempC: null,
            humidity: null,
            precipMm: null,
            labels24h: [],
            pm25_24h: [],
            dailyForecast: []
        }
    };

    // 3. Grab HTML elements we need to update
    const htmlElement = document.documentElement;
    const themeToggleBtn = document.getElementById('theme-toggle');
    const forecastContainer = document.getElementById('forecast-cards-container');
    const tabButtons = document.querySelectorAll('.tab-btn');

    let airChart = null;

    // --- THEME (LIGHT / DARK) ---
    function initTheme() {
        htmlElement.setAttribute('data-theme', state.theme);
    }

    themeToggleBtn.addEventListener('click', () => {
        state.theme = state.theme === 'light' ? 'dark' : 'light';
        htmlElement.setAttribute('data-theme', state.theme);
        localStorage.setItem('nep_theme', state.theme);
        updateChartColors();
    });

    // --- HELPER: APPROXIMATE AQI FROM PM2.5 ---
    // Open-Meteo gives PM2.5 in µg/m³. This maps typical PM2.5 ranges to a clean AQI number.
    function pm25ToApproxAqi(pm25) {
        const clean = Math.max(0, Number(pm25) || 0);
        if (clean <= 12) {
            return Math.round((clean / 12) * 50);
        }
        if (clean <= 35.4) {
            return Math.round(51 + ((clean - 12.1) / (35.4 - 12.1)) * 49);
        }
        if (clean <= 55.4) {
            return Math.round(101 + ((clean - 35.5) / (55.4 - 35.5)) * 49);
        }
        return Math.min(500, Math.round(151 + (clean - 55.5) * 2));
    }

    // --- HELPER: AQI LABEL, COLOR CLASS & ADVICE ---
    function getAQICategory(score) {
        if (score <= 50) {
            return {
                label: 'Good',
                class: 'status-good',
                advice: 'Clean air overall. Safe for classes, commuting, and outdoor activities.'
            };
        }
        if (score <= 100) {
            return {
                label: 'Moderate',
                class: 'status-moderate',
                advice: 'Acceptable air quality. Sensitive groups should watch for mild irritation.'
            };
        }
        if (score <= 150) {
            return {
                label: 'Unhealthy (Sensitive)',
                class: 'status-unhealthy-sensitive',
                advice: 'People with asthma or heart/lung conditions should limit long outdoor exertion.'
            };
        }
        return {
            label: 'Unhealthy',
            class: 'status-unhealthy',
            advice: 'Everyone should reduce prolonged outdoor activity and consider wearing a mask.'
        };
    }

    // --- FETCH REAL DATA FROM BOTH OPEN-METEO APIS ---
    async function fetchLiveApiData() {
        try {
            // Promise.all starts both network requests at the same time
            const [aqResponse, forecastResponse] = await Promise.all([
                fetch(API_URLS.airQuality),
                fetch(API_URLS.forecast)
            ]);

            if (!aqResponse.ok || !forecastResponse.ok) {
                throw new Error('One of the Open-Meteo APIs returned an error.');
            }

            const aqData = await aqResponse.json();
            const forecastData = await forecastResponse.json();

            // Extract first 24 hourly timestamps and PM2.5 numbers
            const rawTimes = aqData.hourly?.time || [];
            const rawPm25 = aqData.hourly?.pm2_5 || [];

            const labels24h = rawTimes.slice(0, 24).map((isoString) => {
                const dateObj = new Date(isoString);
                return dateObj.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
            });

            // Replace null/undefined with 0 so Chart.js draws a smooth line
            const pm25_24h = rawPm25.slice(0, 24).map((val) => (val === null || val === undefined ? 0 : Number(val)));

            // Find the latest non-null PM2.5 reading (or fall back to the first hour)
            const latestPm25 =
                [...rawPm25].reverse().find((val) => val !== null && val !== undefined) ??
                pm25_24h[0] ??
                0;

            // Extract latest weather values from the Forecast API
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
            state.data.aqi = pm25ToApproxAqi(state.data.pm25);

            // Build a 7-day summary using daily average temperature and total rainfall
            state.data.dailyForecast = build7DaySummary(fcTimes, temps, precips);

            updateDashboardUI();
            renderForecast();
            syncChartWithRange();
        } catch (error) {
            console.error('Error loading Open-Meteo data:', error);
            document.getElementById('aqi-advice').textContent =
                'Could not reach Open-Meteo right now. Check your internet connection and try again.';
        }
    }

    // Group hourly forecast entries (24 hours per day) into 7 day cards
    function build7DaySummary(times, temps, precips) {
        const days = [];
        const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

        for (let dayIndex = 0; dayIndex < 7; dayIndex++) {
            const start = dayIndex * 24;
            const end = start + 24;
            const dayIso = times[start];
            if (!dayIso) break;

            const dateObj = new Date(dayIso);
            const dayLabel = dayIndex === 0 ? 'Today' : dayNames[dateObj.getDay()];

            const dayTemps = temps.slice(start, end).filter((v) => v !== null && v !== undefined);
            const dayPrecip = precips.slice(start, end).filter((v) => v !== null && v !== undefined);

            const avgTemp = dayTemps.length
                ? (dayTemps.reduce((sum, n) => sum + n, 0) / dayTemps.length).toFixed(1)
                : '--';
            const totalRain = dayPrecip.length
                ? dayPrecip.reduce((sum, n) => sum + n, 0).toFixed(1)
                : '0.0';

            // Use current AQI as baseline + slight variation for forecast display
            const estimatedAqi = Math.max(15, state.data.aqi + (dayIndex % 3) * 4 - 3);

            days.push({
                day: dayLabel,
                aqi: estimatedAqi,
                tempC: avgTemp,
                rainMm: totalRain
            });
        }

        return days;
    }

    // --- UPDATE CARDS & STATUS TEXT ---
    function updateDashboardUI() {
        const { aqi, pm25, pm10, no2, o3, tempC, humidity } = state.data;
        const category = getAQICategory(aqi);

        document.getElementById('current-aqi').textContent = aqi;
        document.getElementById('val-pm25').childNodes[0].nodeValue = `${pm25} `;

        // Keep existing metric slots clean: show temperature & humidity if available, else 0
        document.getElementById('val-pm10').childNodes[0].nodeValue = `${tempC !== null ? tempC : pm10} `;
        document.querySelector('#val-pm10').nextElementSibling.textContent =
            tempC !== null ? 'Temp (°C)' : 'Coarse Particles';

        document.getElementById('val-no2').childNodes[0].nodeValue = `${humidity !== null ? humidity : no2} `;
        document.querySelector('#val-no2').nextElementSibling.textContent =
            humidity !== null ? 'Humidity (%)' : 'Nitrogen Dioxide';

        document.getElementById('val-o3').childNodes[0].nodeValue = `${o3} `;

        const statusTag = document.getElementById('aqi-status-text');
        statusTag.textContent = category.label;
        statusTag.className = `aqi-status-tag ${category.class}`;

        document.getElementById('aqi-advice').textContent = category.advice;
        document.getElementById('last-update-time').textContent = new Date().toLocaleTimeString([], {
            hour: '2-digit',
            minute: '2-digit'
        });
    }

    // --- RENDER FORECAST CARDS ---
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

    // --- CHART.JS INITIALIZATION & UPDATES ---
    function initChart() {
        const ctx = document.getElementById('airQualityChart').getContext('2d');
        const isDark = state.theme === 'dark';
        const gridColor = isDark ? '#1E293B' : '#E2E8F0';
        const textColor = isDark ? '#94A3B8' : '#475569';

        airChart = new Chart(ctx, {
            type: 'line',
            data: {
                labels: [],
                datasets: [
                    {
                        label: 'PM2.5 (µg/m³)',
                        data: [],
                        borderColor: '#1591F3',
                        backgroundColor: 'rgba(21, 145, 243, 0.12)',
                        borderWidth: 3,
                        fill: true,
                        tension: 0.4,
                        pointRadius: 3,
                        pointHoverRadius: 6,
                        pointBackgroundColor: '#8C11A2'
                    }
                ]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: { display: true, labels: { color: textColor } },
                    tooltip: {
                        mode: 'index',
                        intersect: false,
                        backgroundColor: isDark ? '#141C2E' : '#FFFFFF',
                        titleColor: isDark ? '#F8FAFC' : '#0F172A',
                        bodyColor: isDark ? '#94A3B8' : '#475569',
                        borderColor: gridColor,
                        borderWidth: 1
                    }
                },
                scales: {
                    x: {
                        grid: { color: gridColor },
                        ticks: { color: textColor, font: { family: 'Inter' } }
                    },
                    y: {
                        grid: { color: gridColor },
                        ticks: { color: textColor, font: { family: 'Inter' } },
                        suggestedMin: 0
                    }
                }
            }
        });
    }

    function syncChartWithRange() {
        if (!airChart) return;

        if (state.activeRange === '7d') {
            airChart.data.labels = state.data.dailyForecast.map((d) => d.day);
            airChart.data.datasets[0].label = 'Avg Temp (°C)';
            airChart.data.datasets[0].data = state.data.dailyForecast.map((d) => Number(d.tempC) || 0);
        } else {
            airChart.data.labels = state.data.labels24h;
            airChart.data.datasets[0].label = 'PM2.5 (µg/m³)';
            airChart.data.datasets[0].data = state.data.pm25_24h;
        }

        airChart.update();
    }

    function updateChartColors() {
        if (!airChart) return;
        const isDark = state.theme === 'dark';
        const gridColor = isDark ? '#1E293B' : '#E2E8F0';
        const textColor = isDark ? '#94A3B8' : '#475569';

        airChart.options.plugins.legend.labels.color = textColor;
        airChart.options.scales.x.grid.color = gridColor;
        airChart.options.scales.x.ticks.color = textColor;
        airChart.options.scales.y.grid.color = gridColor;
        airChart.options.scales.y.ticks.color = textColor;
        airChart.update();
    }

    // --- CHART TIMEFRAME TABS ---
    tabButtons.forEach((btn) => {
        btn.addEventListener('click', () => {
            tabButtons.forEach((b) => {
                b.classList.remove('active');
                b.setAttribute('aria-selected', 'false');
            });
            btn.classList.add('active');
            btn.setAttribute('aria-selected', 'true');

            state.activeRange = btn.dataset.range;
            syncChartWithRange();
        });
    });

    // --- START APP ---
    initTheme();
    initChart();
    fetchLiveApiData();
});
