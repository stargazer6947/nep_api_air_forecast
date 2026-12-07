# NEP-API | Public Air Quality & Weather Forecast Dashboard

NEP-API is a clean, accessible, mobile-responsive web application designed to provide real-time air quality metrics and weather forecasts for citizens, students, and staff in **Ipil, Zamboanga Sibugay** (Coordinates: `7.31° N, 125.68° E`).

The platform translates scientific atmospheric metrics ($\text{PM}_{2.5}$ in $\mu\text{g/m}^3$, temperature in ${}^\circ\text{C}$, precipitation in $\text{mm}$, relative humidity in $\%$) into plain-English "At-A-Glance" recommendations so anyone can make safe, immediate daily decisions without technical confusion.

---

## 🌟 Key Features

1. **At-A-Glance Everyday Guide (Human-Readable UI)**
   - **Air Safety Card**: Instant recommendation (e.g., *Safe for Outdoor Activities* vs. *Wear a Mask Outside*).
   - **Rain Timing Card**: Scans 24-hour rainfall projections and highlights expected rain windows (e.g., *Light Rain around 10:00 AM*).
   - **Peak Heat & Sun Card**: Identifies daily temperature maximums to help prevent heat stress.
   - **6-Slot Hourly Timeline Strip**: Displays weather icons (☀️, 🌦️, 🌧️, ⛅), condition summaries, and temperatures for the upcoming day.
   - **Everyday Action Checks**: Commute/Walking advisories, Outdoor Exercise safety, and Outdoor Laundry drying risk.

2. **3 Dynamic Data Visualization Charts (Chart.js)**
   - **Chart 1 ($\text{PM}_{2.5}$ Fine Particulate Trend)**: Monitors $\mu\text{g/m}^3$ levels to track respiratory hazards.
   - **Chart 2 (24-Hour Temperature Outlook)**: Tracks hourly temperature (${}^\circ\text{C}$) trends.
   - **Chart 3 (Humidity & Rain Forecast)**: Combines relative humidity ($\%$) and precipitation ($\text{mm}$) to show wash-out trends.

3. **Robust API Integration**
   - Concurrent non-blocking requests using JavaScript `Promise.all`.
   - Automatic conversion of $\text{PM}_{2.5}$ mass concentration into approximate US AQI scores ($0 - 500$).
   - Fallback error handling if API connections are interrupted.

4. **Accessibility & Responsive Design**
   - Core theme colors: **Deep Amethyst (`#8C11A2`)** and **Vibrant Blue (`#1591F3`)**.
   - Accessible WCAG AA contrast ratios, ARIA semantic tags, and skip navigation.
   - Persistent Light/Dark theme switcher stored in `localStorage`.

---

## 📡 API Endpoints & Configuration

### 1. Open-Meteo Air Quality API
- **Base Endpoint**: `https://air-quality-api.open-meteo.com/v1/air-quality`
- **Example URL**:  
  `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=7.31&longitude=125.68&hourly=pm2_5&timezone=Asia%2FManila`
- **Data Retrieved**: Hourly $\text{PM}_{2.5}$ particulate concentration in $\mu\text{g/m}^3$.

### 2. Open-Meteo Weather Forecast API
- **Base Endpoint**: `https://api.open-meteo.com/v1/forecast`
- **Example URL**:  
  `https://api.open-meteo.com/v1/forecast?latitude=7.31&longitude=125.68&hourly=temperature_2m,precipitation,relative_humidity_2m&timezone=Asia%2FManila&forecast_days=7`
- **Data Retrieved**: Hourly 2-meter air temperature (${}^\circ\text{C}$), relative humidity ($\%$), precipitation ($\text{mm}$), and 7-day weather forecast.

---

## 📊 Chart Descriptions & Educational Rationale

### 1. Fine Particulate Matter ($\text{PM}_{2.5}$) Trend
- **Source**: Open-Meteo Air Quality API
- **Rationale**: Microscopic fine particles ($\le 2.5\,\mu\text{m}$) pose severe health risks as they penetrate deep into lungs and bloodstreams. Tracking 24-hour concentration trends helps outdoor workers, athletes, and students schedule outdoor presence during low-pollution windows.

### 2. 24-Hour Temperature Outlook (${}^\circ\text{C}$)
- **Source**: Open-Meteo Weather Forecast API
- **Rationale**: High ambient temperatures increase heat stress and accelerate ground-level ozone chemical reactions. Displaying temperature trends helps citizens prepare for daily thermal peaks and stay hydrated.

### 3. Humidity & Precipitation Forecast
- **Source**: Open-Meteo Weather Forecast API
- **Rationale**: High relative humidity traps airborne dust and smog near ground level due to stagnant air dispersion. Conversely, heavy rainfall creates a natural "wash-out effect" that cleans particles from the atmosphere. Plotting humidity alongside precipitation provides a complete picture of atmospheric moisture dynamics.

---

## 🏗️ Project Architecture

```text
nep-api/
├── client/
│   ├── index.html        # Semantic HTML5 page with At-A-Glance guide & 3 chart canvases
│   ├── index.css         # Styling system (#8C11A2 + #1591F3), dark mode & media queries
│   └── index.js          # Promise.all API fetcher, AQI converter & Chart.js renderer
├── server/
│   ├── server.js         # Express proxy server
│   ├── routes/api.js     # API routing with query parameters validation
│   ├── controllers/      # Controller layer & fallback seed handler
│   ├── middleware/       # Server-side validation middleware
│   └── seed.json         # Static offline fallback seed data
├── .env.example          # Environment variables template
├── PROMPT_LOG.md         # Iterative development & AI prompt engineering log
└── README.md             # Platform documentation and API specification
```

---

## ⚙️ How to Run Locally

### Frontend Only (Static Mode)
1. Open `client/index.html` directly in any web browser.
2. The browser automatically fetches live Open-Meteo data for Ipil (`7.31° N, 125.68° E`).

### Full-Stack Server Mode (Node.js + Express Proxy)
1. Initialize dependencies:
   ```bash
   npm install express dotenv
   ```
2. Create `.env` file based on `.env.example`:
   ```env
   PORT=3000
   TIMEZONE=Asia/Manila
   DEFAULT_LAT=7.31
   DEFAULT_LON=125.68
   ```
3. Start the Express server:
   ```bash
   node server/server.js
   ```
4. Access the application in your browser at `http://localhost:3000`.

---

## 📜 License & Acknowledgments
- Data provided by [Open-Meteo](https://open-meteo.com/) free environmental API services.
- Air Quality index standards referenced from WHO and US EPA guidelines.
