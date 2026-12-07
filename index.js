/**
 * NEP-API Frontend Platform
 * Concurrent API execution via Promise.all with 3 active Chart.js visualizations
 * and an At-A-Glance plain-English guide for everyday decisions.
 */

document.addEventListener('DOMContentLoaded', () => {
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
    const stripContainer = document.getElementById('hourly-glance-strip');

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

    // --- AT-A-GLANCE PLAIN-ENGLISH GUIDE ---
    function renderAtAGlanceGuide() {
        const { aqi, labels24h, temp_24h, precip_24h } = state.data;
        const category = getAQICategory(aqi);

        // 1. Air Safety Card
        const airHeadlineEl = document.getElementById('glance-air-headline');
        const airDetailEl = document.getElementById('glance-air-detail');
        if (aqi <= 50) {
            airHeadlineEl.textContent = 'Safe for Outdoor Activities';
            airDetailEl.textContent = 'Air looks clean right now—good for walking, school, or errands.';
        } else if (aqi <= 100) {
            airHeadlineEl.textContent = 'Generally Safe (Watch Sensitivity)';
            airDetailEl.textContent = 'Fair air quality; sensitive people may feel mild irritation.';
        } else {
            airHeadlineEl.textContent = 'Use Caution / Wear a Mask';
            airDetailEl.textContent = 'Higher particle levels detected; keep long outdoor stays brief.';
        }

        // 2. Rain Timing Card
        const rainHeadlineEl = document.getElementById('glance-rain-headline');
        const rainDetailEl = document.getElementById('glance-rain-detail');
        const rainySlots = [];

        for (let i = 0; i < precip_24h.length; i++) {
            if ((precip_24h[i] || 0) >= 0.2) {
                rainySlots.push({
                    time: labels24h[i] || `Hour ${i + 1}`,
                    mm: precip_24h[i]
                });
            }
        }

        if (rainySlots.length === 0) {
            rainHeadlineEl.textContent = 'Mostly Dry Today';
            rainDetailEl.textContent = 'No notable rain expected over the next 24 hours.';
        } else {
            const firstRain = rainySlots[0];
            const rainType = firstRain.mm >= 2.5 ? 'Rain' : 'Light rain / drizzle';
            rainHeadlineEl.textContent = `${rainType} around ${firstRain.time}`;
            rainDetailEl.textContent = `Rain appears in ${rainySlots.length} hour slot(s) today—bring an umbrella.`;
        }

        // 3. Sunny / Warmest Time Card
        const sunHeadlineEl = document.getElementById('glance-sun-headline');
        const sunDetailEl = document.getElementById('glance-sun-detail');
        let warmestTemp = -Infinity;
        let warmestIndex = 0;

        for (let i = 0; i < temp_24h.length; i++) {
            if (temp_24h[i] > warmestTemp) {
                warmestTemp = temp_24h[i];
                warmestIndex = i;
            }
        }

        if (warmestTemp > -Infinity) {
            const peakTime = labels24h[warmestIndex] || `Hour ${warmestIndex + 1}`;
            const heatNote = warmestTemp >= 31 ? 'Warm / sunny peak—drink water.' : 'Mild to warm daylight hours.';
            sunHeadlineEl.textContent = `Warmest around ${peakTime} (${warmestTemp.toFixed(0)}°C)`;
            sunDetailEl.textContent = heatNote;
        }

        // 4. Upcoming Hours Strip (6 evenly spaced slots across the next 24h)
        if (stripContainer && labels24h.length) {
            const slotHtml = [];
            for (let step = 0; step < 6; step++) {
                const idx = Math.min(labels24h.length - 1, step * 4);
                const t = labels24h[idx];
                const temp = temp_24h[idx] ?? 0;
                const rain = precip_24h[idx] ?? 0;

                let icon = '☀️';
                let weatherWord = 'Sunny / Clear';
                if (rain >= 2.5) {
                    icon = '🌧️';
                    weatherWord = 'Rainy';
                } else if (rain >= 0.2) {
                    icon = '🌦️';
                    weatherWord = 'Light Rain';
                } else if (temp < 26) {
                    icon = '⛅';
                    weatherWord = 'Cooler / Cloudy';
                }

                slotHtml.push(`
                    <div class="timeline-slot">
                        <span class="slot-time">${t}</span>
                        <span class="slot-icon" aria-hidden="true">${icon}</span>
                        <span class="slot-label">${weatherWord}</span>
                        <span class="slot-sub">${Math.round(temp)}°C · ${rain > 0 ? rain.toFixed(1) + 'mm' : 'Dry'}</span>
                    </div>
                `);
            }
            stripContainer.innerHTML = slotHtml.join('');
        }

        // 5. Everyday Action Pills
        const commuteEl = document.getElementById('action-commute');
        const exerciseEl = document.getElementById('action-exercise');
        const laundryEl = document.getElementById('action-laundry');

        const soonRain = rainySlots.some((r, idx) => idx < 4);
        commuteEl.textContent = soonRain ? '☂️ Bring Umbrella' : '✅ Dry & Clear';
        exerciseEl.textContent = aqi <= 100 ? `✅ ${category.label}` : '⚠️ Take Care';
        laundryEl.textContent = rainySlots.length > 0 ? '⚠️ Rain Risk Today' : '☀️ Good for Drying';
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

            const rawTimes = aqData.hourly?.time || [];
            const rawPm25 = aqData.hourly?.pm2_5 || [];

            const labels24h = rawTimes.slice(0, 24).map((iso) =>
                new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
            );
            const pm25_24h = rawPm25.slice(0, 24).map((val) => (val === null || val === undefined ? 0 : Number(val)));
            const latestPm25 = [...rawPm25].reverse().find((val) => val !== null && val !== undefined) ?? pm25_24h[0] ?? 0;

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
            state.data.temp_24h = temps.slice(0, 24).map((v) => (v === null || v === undefined ? 0 : Number(v)));
            state.data.humidity_24h = humids.slice(0, 24).map((v) => (v === null || v === undefined ? 0 : Number(v)));
            state.data.precip_24h = precips.slice(0, 24).map((v) => (v === null || v === undefined ? 0 : Number(v)));

            state.data.aqi = pm25ToApproxAqi(state.data.pm25);
            state.data.dailyForecast = build7DaySummary(fcTimes, temps, precips);

            renderAtAGlanceGuide();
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

        chartAirQuality.data.labels = state.data.labels24h;
        chartAirQuality.data.datasets[0].data = state.data.pm25_24h;
        chartAirQuality.update();

        chartTemperature.data.labels = state.data.labels24h;
        chartTemperature.data.datasets[0].data = state.data.temp_24h;
        chartTemperature.update();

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
    
    // Automatically fetch fresh Open-Meteo data every 15 minutes (900,000 ms)
setInterval(fetchLiveApiData, 900000);
    
});
