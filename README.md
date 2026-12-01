# Samsung SSSP Dashboard (Method 1)

Web dashboard for uploading `.wgt` (Tizen Widget) and `sssp_config.xml` files for Samsung Hospitality TV SSSP.

## Public HTTPS URL
- **Dashboard URL**: `https://dull-readers-jam.loca.lt`

## Features
- Upload `.wgt` files.
- Upload or auto-generate `sssp_config.xml`.
- View and copy direct HTTPS URLs for Samsung Hospitality TV SSSP deployment (Method 1).
- Persistent server running via PM2 with localtunnel tunneling.

## Samsung Hospitality TV SSSP Setup (Method 1)
1. Open the TV Hospitality Menu (MUTE -> 1 -> 9 -> 7 -> ENTER or similar service menu sequence depending on model).
2. Navigate to **SSSP** / **Install Web App** / **URL Launcher**.
3. Set the URL to your config XML URL or widget URL:
   - Config XML: `https://dull-readers-jam.loca.lt/uploads/sssp_config.xml`
   - Widget: `https://dull-readers-jam.loca.lt/uploads/your-app.wgt`
4. Save and restart TV.
