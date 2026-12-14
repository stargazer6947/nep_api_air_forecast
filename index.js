/**
 * NEP-API Frontend Platform
 * Concurrent API execution via Promise.all with 3 active Chart.js visualizations,
 * dynamic station switching (Ipil, Liloy, Plaridel), and an At-A-Glance guide.
 */

document.addEventListener('DOMContentLoaded', () => {
    // 1. Monitoring Stations (matches the <option> values in index.html)
    const STATIONS = {
        'station-1': { name: 'Ipil', lat: 7.31, lon: 125.68 },
        'station-2': { name: 'Liloy', lat: 8.11, lon: 122.63 },
        'station-3': { name: 'Plaridel', lat: 8.61, lon: 123.58 }
    };

    const state = {
        theme: localStorage.getItem('nep_theme') || 'light',
        selectedStation: 'station-1',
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

    // DOM References
    const htmlElement = document.documentElement;
    const themeToggleBtn = document.getElementById('theme-toggle');
    const stationSelect = document.getElementById('station-select');
    const lastUpdateEl = document.getElementById('last-update-time');
    const forecastContainer = document.getElementById('forecast-cards-container');
    const stripContainer = document.getElementById('hourly-glance-strip');

    let chartAirQuality = null;
    let chartTemperature = null;
    let chartHumidityPrecip = null;

    // --- BUILD DYNAMIC OPEN-METEO URLS FOR SELECTED STATION ---
    function buildApiUrls(stationKey) {
        const station = STATIONS[stationKey] || STATIONS['station-1'];
        const params = `latitude=${station.lat}&longitude=${station.lon}&timezone=Asia%2FManila`;

        return {
            station,
            airQuality: `https://air-quality-api.open-meteo.com/v1/air-quality?${params}&hourly=pm2_5`,
            forecast: `https://api.open-meteo.com/v1/forecast?${params}&hourly=temperature_2m,precipitation,relative_humidity_2m&forecast_days=7`
        };
    }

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

    // --- STATION SELECTOR LISTENER ---
    if (stationSelect) {
        stationSelect.addEventListener('change', (e) => {
            state.selectedStation = e.target.value;
            // Destroy existing charts before redrawing for the new station
            destroyAllCharts();
            initAllCharts();
            fetchLiveApiData();
        });
    }

    // --- AQI & TIME HELPERS ---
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

    // Finds the index in Open-Meteo's hourly.time array closest to the current hour
    function getCurrentHourIndex(isoTimes) {
        if (!isoTimes || !isoTimes.length) return 0;
        const now = Date.now();
        let closestIdx = 0;
        let smallestDiff = Infinity;

        for (let i = 0; i < Math.min(isoTimes.length, 48); i++) {
            const diff = Math.abs(new Date(isoTimes[i]).getTime() - now);
            if (diff < smallestDiff) {
                smallestDiff = diff;
                closestIdx = i;
            }
        }
        return closestIdx;
    }

    // --- AT-A-GLANCE PLAIN-ENGLISH GUIDE ---
    function renderAtAGlanceGuide() {
        const { aqi, labels24h, temp_24h, precip_24h } = state.data;
        const category = getAQICategory(aqi);
        const stationName = (STATIONS[state.selectedStation] || STATIONS['station-1']).name;

        // 1. Air Safety Card
        const airHeadlineEl = document.getElementById('glance-air-headline');
        const airDetailEl = document.getElementById('glance-air-detail');
        if (aqi <= 50) {
            airHeadlineEl.textContent = `Safe in ${stationName}`;
            airDetailEl.textContent = 'Air looks clean right now—good for walking, school, or errands.';
        } else if (aqi <= 100) {
            airHeadlineEl.textContent = `Moderate in ${stationName}`;
            airDetailEl.textContent = 'Fair air quality; sensitive people may feel mild irritation.';
        } else {
            airHeadlineEl.textContent = `Use Caution in ${stationName}`;
            airDetailEl.textContent = 'Higher particle levels detected; keep long outdoor stays brief.';
        }

        // 2. Rain Timing Card
        const rainHeadlineEl = document.getElementById('glance-rain-headline');
        const rainDetailEl = document.getElementById('glance-rain-detail');
        const rainySlots = [];

        for (let i = 0; i < precip_24h.length; i++) {
            if ((precip_24h[i] || 0) >= 0.2) {
                rainySlots.push({
                    index: i,
                    time: labels24h[i] || `Hour ${i + 1}`,
                    mm: precip_24h[i]
                });
            }
        }

        if (rainySlots.length === 0) {
            rainHeadlineEl.textContent = 'Mostly Dry Today';
            rainDetailEl.textContent = `No notable rain expected in ${stationName} over the next 24 hours.`;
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

        const soonRain = rainySlots.some((r) => r.index < 6);
        commuteEl.textContent = soonRain ? '☂️ Bring Umbrella' : '✅ Dry & Clear';
        exerciseEl.textContent = aqi <= 100 ? `✅ ${category.label}` : '⚠️ Take Care';
        laundryEl.textContent = rainySlots.length > 0 ? '⚠️ Rain Risk Today' : '☀️ Good for Drying';
    }

    // --- PROMISE.ALL CONCURRENT FETCH WITH ERROR HANDLING ---
    async function fetchLiveApiData() {
        const { station, airQuality, forecast } = buildApiUrls(state.selectedStation);

        if (lastUpdateEl) {
            lastUpdateEl.textContent = `Loading ${station.name}...`;
        }

        try {
            const [aqResponse, forecastResponse] = await Promise.all([
                fetch(airQuality),
                fetch(forecast)
            ]);

            if (!aqResponse.ok || !forecastResponse.ok) {
                throw new Error(`HTTP error while fetching ${station.name}`);
            }

            const aqData = await aqResponse.json();
            const forecastData = await forecastResponse.json();

            const rawTimes = aqData.hourly?.time || [];
            const rawPm25 = aqData.hourly?.pm2_5 || [];

            const temps = forecastData.hourly?.temperature_2m || [];
            const humids = forecastData.hourly?.relative_humidity_2m || [];
            const precips = forecastData.hourly?.precipitation || [];
            const fcTimes = forecastData.hourly?.time || [];

            // Start 24-hour window from the current hour so charts & strip show upcoming hours
            const nowIdx = getCurrentHourIndex(fcTimes);
            const sliceEnd = nowIdx + 24;

            const labels24h = fcTimes.slice(nowIdx, sliceEnd).map((iso) =>
                new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
            );

            const pm25_24h = rawPm25
                .slice(nowIdx, sliceEnd)
                .map((val) => (val === null || val === undefined ? 0 : Number(val)));

            const currentPm25 = rawPm25[nowIdx] ?? pm25_24h[0] ?? 0;

            state.data.pm25 = Number(Number(currentPm25).toFixed(1));
            state.data.tempC = temps[nowIdx] ?? null;
            state.data.humidity = humids[nowIdx] ?? null;
            state.data.precipMm = precips[nowIdx] ?? null;

            state.data.labels24h = labels24h;
            state.data.pm25_24h = pm25_24h;
            state.data.temp_24h = temps.slice(nowIdx, sliceEnd).map((v) => (v === null || v === undefined ? 0 : Number(v)));
            state.data.humidity_24h = humids.slice(nowIdx, sliceEnd).map((v) => (v === null || v === undefined ? 0 : Number(v)));
            state.data.precip_24h = precips.slice(nowIdx, sliceEnd).map((v) => (v === null || v === undefined ? 0 : Number(v)));

            state.data.aqi = pm25ToApproxAqi(state.data.pm25);
            state.data.dailyForecast = build7DaySummary(fcTimes, temps, precips);

            renderAtAGlanceGuide();
            updateDashboardUI(station.name);
            renderForecast();
            updateAllCharts();
        } catch (error) {
            console.error('Error loading Open-Meteo data:', error);
            document.getElementById('aqi-advice').textContent =
                `Could not reach Open-Meteo for ${station.name}. Check your internet connection and try again.`;
            if (lastUpdateEl) {
                lastUpdateEl.textContent = 'Connection error';
            }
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

    function updateDashboardUI(stationName) {
        const { aqi, pm25, tempC, humidity, precipMm } = state.data;
        const category = getAQICategory(aqi);

        const roleBadge = document.getElementById('user-role-badge');
        if (roleBadge) {
            roleBadge.textContent = `${stationName} · Public View`;
        }

        document.getElementById('current-aqi').textContent = aqi;
        document.getElementById('val-pm25').childNodes[0].nodeValue = `${pm25} `;
        document.getElementById('val-pm10').childNodes[0].nodeValue = `${tempC !== null ? tempC : '--'} `;
        document.getElementById('val-no2').childNodes[0].nodeValue = `${humidity !== null ? humidity : '--'} `;
        document.getElementById('val-o3').childNodes[0].nodeValue = `${precipMm !== null ? precipMm : '--'} `;

        const statusTag = document.getElementById('aqi-status-text');
        statusTag.textContent = category.label;
        statusTag.className = `aqi-status-tag ${category.class}`;

        document.getElementById('aqi-advice').textContent = category.advice;
        if (lastUpdateEl) {
            lastUpdateEl.textContent = `${stationName} · ${new Date().toLocaleTimeString([], {
                hour: '2-digit',
                minute: '2-digit'
            })}`;
        }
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

    // --- CHART LIFECYCLE (DESTROY & RE-INIT ON STATION CHANGE) ---
    function destroyAllCharts() {
        if (chartAirQuality) {
            chartAirQuality.destroy();
            chartAirQuality = null;
        }
        if (chartTemperature) {
            chartTemperature.destroy();
            chartTemperature = null;
        }
        if (chartHumidityPrecip) {
            chartHumidityPrecip.destroy();
            chartHumidityPrecip = null;
        }
    }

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
            options: getCommonChartOptions(gridColor, textColor, 'PM2.5 (µg/m³)')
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
            options: getCommonChartOptions(gridColor, textColor, 'Temperature (°C)')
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
                    x: {
                        grid: { color: gridColor },
                        ticks: { color: textColor },
                        title: { display: true, text: 'Time (Asia/Manila)', color: textColor }
                    },
                    y: {
                        type: 'linear',
                        position: 'left',
                        grid: { color: gridColor },
                        ticks: { color: textColor },
                        title: { display: true, text: 'Humidity (%)', color: textColor },
                        suggestedMin: 0,
                        suggestedMax: 100
                    },
                    y1: {
                        type: 'linear',
                        position: 'right',
                        grid: { drawOnChartArea: false },
                        ticks: { color: textColor },
                        title: { display: true, text: 'Precipitation (mm)', color: textColor },
                        suggestedMin: 0
                    }
                }
            }
        });
    }

    function getCommonChartOptions(gridColor, textColor, yAxisLabel) {
        return {
            responsive: true,
            maintainAspectRatio: false,
            plugins: { legend: { labels: { color: textColor } } },
            scales: {
                x: {
                    grid: { color: gridColor },
                    ticks: { color: textColor, font: { family: 'Inter' } },
                    title: { display: true, text: 'Time (Asia/Manila)', color: textColor }
                },
                y: {
                    grid: { color: gridColor },
                    ticks: { color: textColor, font: { family: 'Inter' } },
                    title: { display: true, text: yAxisLabel, color: textColor },
                    suggestedMin: 0
                }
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
            if (chart.options.scales.x.title) chart.options.scales.x.title.color = textColor;
            if (chart.options.scales.y) {
                chart.options.scales.y.grid.color = gridColor;
                chart.options.scales.y.ticks.color = textColor;
                if (chart.options.scales.y.title) chart.options.scales.y.title.color = textColor;
            }
            if (chart.options.scales.y1 && chart.options.scales.y1.title) {
                chart.options.scales.y1.title.color = textColor;
                chart.options.scales.y1.ticks.color = textColor;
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
