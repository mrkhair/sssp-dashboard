# Commercial TV Fleet Dashboard (Samsung SSSP & LG webOS)

Unified web dashboard for managing, uploading, and deploying applications and target URLs to **Samsung SSSP** (Tizen Hospitality TVs) and **LG webOS Signage / Hospitality TVs**.

## Features

- **Samsung SSSP Support**: Upload `.wgt` widget packages and auto-generate or upload `sssp_config.xml`.
- **LG webOS Signage Support**: Upload `.ipk` application packages and auto-generate or upload `appinfo.json`.
- **Device & URL Fleet Manager**: Register and track display devices, assign target deployment URLs, and monitor platforms (Samsung SSSP vs LG webOS).
- **Server File Repository**: Browse, download, and manage all uploaded application packages and config files.
- **Modern Responsive UI**: Built with Express, Tailwind CSS, and clean REST APIs.

---

## Getting Started

### Installation & Run

```bash
git clone https://github.com/mrkhair/sssp-dashboard.git
cd sssp-dashboard
npm install
npm start
```

Open your browser at `http://localhost:3000`.

---

## Commercial TV Deployment Guide

### 1. Samsung SSSP (Tizen Hospitality TVs - Method 1)
1. Open the TV Hospitality Menu (e.g. `MUTE` -> `1` -> `9` -> `7` -> `ENTER` on remote).
2. Navigate to **SSSP** / **URL Launcher** settings.
3. Enter your generated Config XML URL (`sssp_config.xml`) or Widget URL (`.wgt`).
4. Save and reboot the TV.

### 2. LG webOS Signage / Hospitality TVs
1. Access the LG webOS Signage Settings / SI Server Settings.
2. Configure the **Local Application Upgrade** or **URL Launcher** setting.
3. Enter your generated `appinfo.json` URL, `.ipk` package URL, or direct remote web app URL.
4. Save and apply settings to install/launch the application.
