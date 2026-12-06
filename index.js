/**
 * NEP-API Frontend Application Controller
 * Handles theme switching, dynamic Chart.js rendering, client-side validations,
 * modal dialog interactions, and role switching.
 */

document.addEventListener('DOMContentLoaded', () => {
    // --- Application State ---
    const state = {
        theme: localStorage.getItem('nep_theme') || 'light',
        isAdminLoggedIn: false,
        activeRange: '24h',
        mockData: {
            aqi: 42,
            pm25: 10.2,
            pm10: 24.5,
            no2: 12.0,
            o3: 28.4,
            hourly: [35, 38, 40, 42, 45, 48, 50, 47, 44, 42, 39, 41, 43, 46, 42, 40, 38, 42, 45, 44, 42, 40, 39, 42],
            forecast: [
                { day: 'Mon', aqi: 42, status: 'Good' },
                { day: 'Tue', aqi: 48, status: 'Good' },
                { day: 'Wed', aqi: 55, status: 'Moderate' },
                { day: 'Thu', aqi: 62, status: 'Moderate' },
                { day: 'Fri', aqi: 40, status: 'Good' },
                { day: 'Sat', aqi: 35, status: 'Good' },
                { day: 'Sun', aqi: 45, status: 'Good' }
            ]
        }
    };

    // --- DOM Elements ---
    const htmlElement = document.documentElement;
    const themeToggleBtn = document.getElementById('theme-toggle');
    const adminModalBtn = document.getElementById('admin-modal-btn');
    const adminModal = document.getElementById('admin-modal');
    const modalCloseBtn = document.getElementById('modal-close');
    const adminAuthView = document.getElementById('admin-auth-view');
    const adminDataView = document.getElementById('admin-data-view');
    const adminLoginForm = document.getElementById('admin-login-form');
    const aqiUpdateForm = document.getElementById('aqi-update-form');
    const adminLogoutBtn = document.getElementById('admin-logout-btn');
    const userRoleBadge = document.getElementById('user-role-badge');
    const forecastContainer = document.getElementById('forecast-cards-container');
    const tabButtons = document.querySelectorAll('.tab-btn');

    let airChart = null;

    // --- Theme Management ---
    function initTheme() {
        htmlElement.setAttribute('data-theme', state.theme);
    }

    themeToggleBtn.addEventListener('click', () => {
        state.theme = state.theme === 'light' ? 'dark' : 'light';
        htmlElement.setAttribute('data-theme', state.theme);
        localStorage.setItem('nep_theme', state.theme);
        updateChartColors();
    });

    // --- AQI Status Helpers ---
    function getAQICategory(score) {
        if (score <= 50) return { label: 'Good', class: 'status-good', advice: 'Air quality is satisfactory. Safe for all outdoor activities.' };
        if (score <= 100) return { label: 'Moderate', class: 'status-moderate', advice: 'Air quality is acceptable. Sensitive individuals should consider limiting exposure.' };
        if (score <= 150) return { label: 'Unhealthy (Sensitive)', class: 'status-unhealthy-sensitive', advice: 'Members of sensitive groups may experience health effects.' };
        return { label: 'Unhealthy', class: 'status-unhealthy', advice: 'Everyone may begin to experience health effects.' };
    }

    // --- Render Live Dashboard UI ---
    function updateDashboardUI() {
        const { aqi, pm25, pm10, no2, o3 } = state.mockData;
        const category = getAQICategory(aqi);

        document.getElementById('current-aqi').textContent = aqi;
        document.getElementById('val-pm25').childNodes[0].nodeValue = `${pm25} `;
        document.getElementById('val-pm10').childNodes[0].nodeValue = `${pm10} `;
        document.getElementById('val-no2').childNodes[0].nodeValue = `${no2} `;
        document.getElementById('val-o3').childNodes[0].nodeValue = `${o3} `;
        
        const statusTag = document.getElementById('aqi-status-text');
        statusTag.textContent = category.label;
        statusTag.className = `aqi-status-tag ${category.class}`;
        
        document.getElementById('aqi-advice').textContent = category.advice;
        document.getElementById('last-update-time').textContent = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    }

    function renderForecast() {
        forecastContainer.innerHTML = state.mockData.forecast.map(item => {
            const cat = getAQICategory(item.aqi);
            return `
                <div class="forecast-card">
                    <span class="forecast-day">${item.day}</span>
                    <span class="forecast-val">${item.aqi}</span>
                    <span class="forecast-badge ${cat.class}">${cat.label}</span>
                </div>
            `;
        }).join('');
    }

    // --- Chart.js Setup & Rendering ---
    function initChart() {
        const ctx = document.getElementById('airQualityChart').getContext('2d');
        const isDark = state.theme === 'dark';
        const gridColor = isDark ? '#1E293B' : '#E2E8F0';
        const textColor = isDark ? '#94A3B8' : '#475569';

        const labels = Array.from({ length: 24 }, (_, i) => `${i}:00`);

        airChart = new Chart(ctx, {
            type: 'line',
            data: {
                labels: labels,
                datasets: [{
                    label: 'AQI Level',
                    data: state.mockData.hourly,
                    borderColor: '#1591F3',
                    backgroundColor: 'rgba(21, 145, 243, 0.1)',
                    borderWidth: 3,
                    fill: true,
                    tension: 0.4,
                    pointRadius: 3,
                    pointHoverRadius: 6,
                    pointBackgroundColor: '#8C11A2'
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: { display: false },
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
                        suggestedMin: 0,
                        suggestedMax: 100
                    }
                }
            }
        });
    }

    function updateChartColors() {
        if (!airChart) return;
        const isDark = state.theme === 'dark';
        const gridColor = isDark ? '#1E293B' : '#E2E8F0';
        const textColor = isDark ? '#94A3B8' : '#475569';

        airChart.options.scales.x.grid.color = gridColor;
        airChart.options.scales.x.ticks.color = textColor;
        airChart.options.scales.y.grid.color = gridColor;
        airChart.options.scales.y.ticks.color = textColor;
        airChart.update();
    }

    // --- Modal & Admin Handlers ---
    function openModal() {
        adminModal.classList.add('active');
        adminModal.setAttribute('aria-hidden', 'false');
    }

    function closeModal() {
        adminModal.classList.remove('active');
        adminModal.setAttribute('aria-hidden', 'true');
    }

    adminModalBtn.addEventListener('click', openModal);
    modalCloseBtn.addEventListener('click', closeModal);

    // Client-side authentication logic
    adminLoginForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const email = document.getElementById('admin-email').value;
        const password = document.getElementById('admin-password').value;
        const emailError = document.getElementById('email-error');
        const passwordError = document.getElementById('password-error');

        emailError.textContent = '';
        passwordError.textContent = '';

        let isValid = true;

        if (!email || !email.includes('@')) {
            emailError.textContent = 'Please enter a valid admin email address.';
            isValid = false;
        }

        if (!password || password.length < 6) {
            passwordError.textContent = 'Password must be at least 6 characters.';
            isValid = false;
        }

        if (isValid) {
            // Mock successful authorization
            state.isAdminLoggedIn = true;
            userRoleBadge.textContent = 'Admin Portal Active';
            userRoleBadge.style.color = '#1591F3';
            adminAuthView.classList.remove('active');
            adminDataView.classList.add('active');
            
            // Populate form with current values
            document.getElementById('input-aqi').value = state.mockData.aqi;
            document.getElementById('input-pm25').value = state.mockData.pm25;
            document.getElementById('input-pm10').value = state.mockData.pm10;
            document.getElementById('input-no2').value = state.mockData.no2;
        }
    });

    // Handle Admin Sensor Update Form
    aqiUpdateForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const newAqi = parseFloat(document.getElementById('input-aqi').value);
        const newPm25 = parseFloat(document.getElementById('input-pm25').value);
        const newPm10 = parseFloat(document.getElementById('input-pm10').value);
        const newNo2 = parseFloat(document.getElementById('input-no2').value);

        if (isNaN(newAqi) || newAqi < 0 || newAqi > 500) {
            document.getElementById('aqi-error').textContent = 'Enter a valid AQI between 0 and 500.';
            return;
        }

        // Apply state updates
        state.mockData.aqi = newAqi;
        state.mockData.pm25 = newPm25;
        state.mockData.pm10 = newPm10;
        state.mockData.no2 = newNo2;
        state.mockData.hourly[state.mockData.hourly.length - 1] = newAqi;

        updateDashboardUI();
        airChart.update();
        closeModal();
    });

    adminLogoutBtn.addEventListener('click', () => {
        state.isAdminLoggedIn = false;
        userRoleBadge.textContent = 'Public View';
        userRoleBadge.style.color = 'var(--primary-purple)';
        adminDataView.classList.remove('active');
        adminAuthView.classList.add('active');
        closeModal();
    });

    // Timeframe Tabs Switcher
    tabButtons.forEach(btn => {
        btn.addEventListener('click', () => {
            tabButtons.forEach(b => {
                b.classList.remove('active');
                b.setAttribute('aria-selected', 'false');
            });
            btn.classList.add('active');
            btn.setAttribute('aria-selected', 'true');
            
            // Adjust visualization based on timeframe selection
            state.activeRange = btn.dataset.range;
            if (state.activeRange === '7d') {
                airChart.data.labels = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
                airChart.data.datasets[0].data = [42, 48, 55, 62, 40, 35, 45];
            } else if (state.activeRange === '24h') {
                airChart.data.labels = Array.from({ length: 24 }, (_, i) => `${i}:00`);
                airChart.data.datasets[0].data = state.mockData.hourly;
            }
            airChart.update();
        });
    });

    // Initialization Call
    initTheme();
    updateDashboardUI();
    renderForecast();
    initChart();
});