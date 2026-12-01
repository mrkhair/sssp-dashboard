const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');

const app = express();
const PORT = process.env.PORT || 3000;

// Ensure upload and data directory exists
const uploadDir = path.join(__dirname, 'public', 'uploads');
if (!fs.existsSync(uploadDir)) {
    fs.mkdirSync(uploadDir, { recursive: true });
}

const dataFile = path.join(__dirname, 'devices.json');
if (!fs.existsSync(dataFile)) {
    fs.writeFileSync(dataFile, JSON.stringify([], null, 2));
}

// Set up storage for multer
const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        cb(null, uploadDir);
    },
    filename: (req, file, cb) => {
        cb(null, file.originalname);
    }
});

const upload = multer({ 
    storage: storage,
    fileFilter: (req, file, cb) => {
        const ext = path.extname(file.originalname).toLowerCase();
        if (['.wgt', '.xml', '.ipk', '.json'].includes(ext) || 
            file.mimetype.includes('xml') || 
            file.mimetype.includes('json') ||
            file.mimetype.includes('octet-stream') ||
            file.mimetype.includes('zip')) {
            cb(null, true);
        } else {
            cb(new Error('Allowed file types: .wgt, .xml, .ipk, .json'));
        }
    }
});

app.use(express.urlencoded({ extended: true }));
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// Upload API
app.post('/upload', upload.fields([
    { name: 'wgtFile', maxCount: 1 },
    { name: 'xmlFile', maxCount: 1 },
    { name: 'ipkFile', maxCount: 1 },
    { name: 'jsonFile', maxCount: 1 }
]), (req, res) => {
    try {
        const protocol = req.headers['x-forwarded-proto'] || req.protocol;
        const host = req.headers['x-forwarded-host'] || req.get('host');
        const baseUrl = `${protocol}://${host}`;

        let wgtUrl = '';
        let xmlUrl = '';
        let ipkUrl = '';
        let jsonUrl = '';

        if (req.files['wgtFile']) {
            wgtUrl = `${baseUrl}/uploads/${req.files['wgtFile'][0].filename}`;
        }
        if (req.files['xmlFile']) {
            xmlUrl = `${baseUrl}/uploads/${req.files['xmlFile'][0].filename}`;
        }
        if (req.files['ipkFile']) {
            ipkUrl = `${baseUrl}/uploads/${req.files['ipkFile'][0].filename}`;
        }
        if (req.files['jsonFile']) {
            jsonUrl = `${baseUrl}/uploads/${req.files['jsonFile'][0].filename}`;
        }

        // Auto-generate Samsung SSSP config.xml if wgt uploaded without xml
        if (req.files['wgtFile'] && !req.files['xmlFile']) {
            const wgtName = req.files['wgtFile'][0].filename;
            const xmlContent = `<?xml version="1.0" encoding="UTF-8"?>
<widgetlist>
    <widget id="SSSP_APP_01">
        <title>Samsung Hospitality SSSP App</title>
        <type>application/widget</type>
        <size>${req.files['wgtFile'][0].size}</size>
        <appurl>${baseUrl}/uploads/${wgtName}</appurl>
        <ver>1.0.0</ver>
    </widget>
</widgetlist>`;
            const autoXmlPath = path.join(uploadDir, 'sssp_config.xml');
            fs.writeFileSync(autoXmlPath, xmlContent);
            xmlUrl = `${baseUrl}/uploads/sssp_config.xml`;
        }

        // Auto-generate LG webOS appinfo.json if ipk uploaded without json
        if (req.files['ipkFile'] && !req.files['jsonFile']) {
            const ipkName = req.files['ipkFile'][0].filename;
            const appInfoContent = JSON.stringify({
                "id": "com.lg.signage.app",
                "version": "1.0.0",
                "type": "web",
                "title": "LG webOS Signage App",
                "icon": "icon.png",
                "main": `${baseUrl}/uploads/${ipkName}`
            }, null, 2);
            const autoJsonPath = path.join(uploadDir, 'appinfo.json');
            fs.writeFileSync(autoJsonPath, appInfoContent);
            jsonUrl = `${baseUrl}/uploads/appinfo.json`;
        }

        res.json({
            success: true,
            message: 'Files uploaded and processed successfully!',
            wgtUrl,
            xmlUrl,
            ipkUrl,
            jsonUrl,
            baseUrl
        });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

// Files list API
app.get('/files', (req, res) => {
    fs.readdir(uploadDir, (err, files) => {
        if (err) {
            return res.status(500).json({ success: false, error: 'Unable to scan directory' });
        }
        const protocol = req.headers['x-forwarded-proto'] || req.protocol;
        const host = req.headers['x-forwarded-host'] || req.get('host');
        const baseUrl = `${protocol}://${host}`;

        const fileList = files.map(file => ({
            name: file,
            url: `${baseUrl}/uploads/${file}`,
            size: fs.statSync(path.join(uploadDir, file)).size,
            updatedAt: fs.statSync(path.join(uploadDir, file)).mtime
        }));
        res.json({ success: true, files: fileList, baseUrl });
    });
});

// Device Management APIs
app.get('/api/devices', (req, res) => {
    try {
        const devices = JSON.parse(fs.readFileSync(dataFile, 'utf8'));
        res.json({ success: true, devices });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

app.post('/api/devices', (req, res) => {
    try {
        const { name, platform, url, ip, notes } = req.body;
        if (!name || !platform || !url) {
            return res.status(400).json({ success: false, error: 'Name, platform, and URL are required' });
        }
        const devices = JSON.parse(fs.readFileSync(dataFile, 'utf8'));
        const newDevice = {
            id: Date.now().toString(),
            name,
            platform, // 'Samsung SSSP' or 'LG webOS'
            url,
            ip: ip || '',
            notes: notes || '',
            updatedAt: new Date().toISOString()
        };
        devices.push(newDevice);
        fs.writeFileSync(dataFile, JSON.stringify(devices, null, 2));
        res.json({ success: true, device: newDevice });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

app.delete('/api/devices/:id', (req, res) => {
    try {
        const { id } = req.params;
        let devices = JSON.parse(fs.readFileSync(dataFile, 'utf8'));
        devices = devices.filter(d => d.id !== id);
        fs.writeFileSync(dataFile, JSON.stringify(devices, null, 2));
        res.json({ success: true, message: 'Device deleted successfully' });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

app.listen(PORT, () => {
    console.log(`SSSP & webOS Dashboard server running on port ${PORT}`);
});
