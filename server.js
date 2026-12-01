const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');

const app = express();
const PORT = process.env.PORT || 3000;

// Ensure upload and data directory exists
const uploadDir = path.join(__dirname, 'public', 'uploads');
const tmpDir = path.join(uploadDir, '.tmp'); // multer writes here first, files are then moved into the app folder
fs.mkdirSync(tmpDir, { recursive: true });

const dataFile = path.join(__dirname, 'devices.json');
if (!fs.existsSync(dataFile)) {
    fs.writeFileSync(dataFile, JSON.stringify([], null, 2));
}

const upload = multer({
    dest: tmpDir,
    limits: { fileSize: 2 * 1024 * 1024 * 1024 }, // 2 GB per file
    fileFilter: (req, file, cb) => {
        const allowed = { wgtFile: '.wgt', xmlFile: '.xml', ipkFile: '.ipk', jsonFile: '.json' };
        const ext = path.extname(file.originalname).toLowerCase();
        if (allowed[file.fieldname] === ext) {
            cb(null, true);
        } else {
            cb(new Error(`${file.originalname}: expected a ${allowed[file.fieldname] || '.wgt/.xml/.ipk/.json'} file`));
        }
    }
});

app.use(express.urlencoded({ extended: true }));
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public'), { dotfiles: 'ignore' }));

// ---------- Helpers ----------
const VERSION_RE = /^\d+(\.\d+){0,3}$/;

function getBaseUrl(req) {
    const protocol = req.headers['x-forwarded-proto'] || req.protocol;
    const host = req.headers['x-forwarded-host'] || req.get('host');
    return `${protocol}://${host}`;
}

// App name from the package filename, restricted to characters that are safe in URLs, XML and folder names
function appNameFrom(originalname) {
    const base = path.basename(originalname, path.extname(originalname));
    return base.replace(/[^A-Za-z0-9_-]+/g, '_').replace(/^_+|_+$/g, '') || `app_${Date.now()}`;
}

function bumpVersion(ver) {
    const parts = ver.split('.').map(Number);
    while (parts.length < 3) parts.push(0);
    parts[parts.length - 1] += 1;
    return parts.join('.');
}

// Explicit version wins; otherwise bump the version found in the previous manifest, or start at 1.0.0
function resolveVersion(requested, previous) {
    if (requested) return requested;
    return previous && VERSION_RE.test(previous) ? bumpVersion(previous) : '1.0.0';
}

function readPreviousXmlVersion(file) {
    if (!fs.existsSync(file)) return null;
    const m = fs.readFileSync(file, 'utf8').match(/<ver>\s*([^<\s]+)\s*<\/ver>/);
    return m ? m[1] : null;
}

function readPreviousJsonVersion(file) {
    try { return JSON.parse(fs.readFileSync(file, 'utf8')).version || null; } catch { return null; }
}

function cleanupTmp(files) {
    Object.values(files || {}).flat().forEach(f => fs.rm(f.path, { force: true }, () => {}));
}

// ---------- Upload API ----------
const uploadFields = upload.fields([
    { name: 'wgtFile', maxCount: 1 },
    { name: 'xmlFile', maxCount: 1 },
    { name: 'ipkFile', maxCount: 1 },
    { name: 'jsonFile', maxCount: 1 }
]);

app.post('/upload', (req, res, next) => {
    // Run multer manually so its errors come back as JSON instead of an HTML error page
    uploadFields(req, res, (err) => {
        if (err) {
            cleanupTmp(req.files);
            const message = err.code === 'LIMIT_FILE_SIZE' ? 'File is too large (max 2 GB).' : err.message;
            return res.status(400).json({ success: false, error: message });
        }
        next();
    });
}, (req, res) => {
    const files = req.files || {};
    try {
        const wgt = files.wgtFile?.[0];
        const xml = files.xmlFile?.[0];
        const ipk = files.ipkFile?.[0];
        const json = files.jsonFile?.[0];

        if (!wgt && !ipk) {
            cleanupTmp(files);
            return res.status(400).json({ success: false, error: 'Please choose a .wgt or .ipk package to upload.' });
        }

        const requestedVersion = (req.body.version || '').trim();
        if (requestedVersion && !VERSION_RE.test(requestedVersion)) {
            cleanupTmp(files);
            return res.status(400).json({ success: false, error: 'Version must look like 1.0.0' });
        }

        const baseUrl = getBaseUrl(req);
        const result = { success: true, baseUrl };

        // ----- Samsung SSSP -----
        // The TV's URL Launcher is pointed at a folder; it reads <folder>/sssp_config.xml and then
        // downloads <folder>/<widgetname>.wgt, so both files live together in uploads/<widgetname>/.
        if (wgt) {
            const name = appNameFrom(wgt.originalname);
            const appDir = path.join(uploadDir, name);
            fs.mkdirSync(appDir, { recursive: true });
            const configPath = path.join(appDir, 'sssp_config.xml');
            fs.renameSync(wgt.path, path.join(appDir, `${name}.wgt`));

            if (xml) {
                fs.renameSync(xml.path, configPath);
                result.version = readPreviousXmlVersion(configPath) || '';
                result.xmlGenerated = false;
            } else {
                const version = resolveVersion(requestedVersion, readPreviousXmlVersion(configPath));
                fs.writeFileSync(configPath, `<?xml version="1.0" encoding="UTF-8"?>
<widget>
    <ver>${version}</ver>
    <size>${wgt.size}</size>
    <widgetname>${name}</widgetname>
    <webtype>tizen</webtype>
</widget>
`);
                result.version = version;
                result.xmlGenerated = true;
            }

            result.appName = name;
            result.ssspFolderUrl = `${baseUrl}/uploads/${name}/`;
            result.wgtUrl = `${baseUrl}/uploads/${name}/${name}.wgt`;
            result.xmlUrl = `${baseUrl}/uploads/${name}/sssp_config.xml`;
        } else if (xml) {
            fs.rm(xml.path, { force: true }, () => {});
        }

        // ----- LG webOS -----
        if (ipk) {
            const name = appNameFrom(ipk.originalname);
            const appDir = path.join(uploadDir, name);
            fs.mkdirSync(appDir, { recursive: true });
            const infoPath = path.join(appDir, 'appinfo.json');
            fs.renameSync(ipk.path, path.join(appDir, `${name}.ipk`));

            if (json) {
                fs.renameSync(json.path, infoPath);
                result.lgVersion = readPreviousJsonVersion(infoPath) || '';
                result.jsonGenerated = false;
            } else {
                const version = resolveVersion(requestedVersion, readPreviousJsonVersion(infoPath));
                fs.writeFileSync(infoPath, JSON.stringify({
                    id: `com.signage.${name.toLowerCase().replace(/_/g, '.')}`,
                    version,
                    type: 'web',
                    title: name,
                    main: 'index.html',
                    package: `${baseUrl}/uploads/${name}/${name}.ipk`,
                    size: ipk.size
                }, null, 2) + '\n');
                result.lgVersion = version;
                result.jsonGenerated = true;
            }

            result.lgAppName = name;
            result.ipkUrl = `${baseUrl}/uploads/${name}/${name}.ipk`;
            result.jsonUrl = `${baseUrl}/uploads/${name}/appinfo.json`;
        } else if (json) {
            fs.rm(json.path, { force: true }, () => {});
        }

        result.message = 'Files uploaded and processed successfully!';
        res.json(result);
    } catch (err) {
        cleanupTmp(files);
        res.status(500).json({ success: false, error: err.message });
    }
});

// ---------- Files list API ----------
function walk(dir, rel = '') {
    return fs.readdirSync(dir, { withFileTypes: true })
        .filter(e => !e.name.startsWith('.'))
        .flatMap(e => {
            const relPath = rel ? `${rel}/${e.name}` : e.name;
            return e.isDirectory() ? walk(path.join(dir, e.name), relPath) : [relPath];
        });
}

app.get('/files', (req, res) => {
    try {
        const baseUrl = getBaseUrl(req);
        const fileList = walk(uploadDir)
            .map(rel => {
                const stat = fs.statSync(path.join(uploadDir, rel));
                return {
                    name: rel,
                    url: `${baseUrl}/uploads/${rel.split('/').map(encodeURIComponent).join('/')}`,
                    size: stat.size,
                    updatedAt: stat.mtime
                };
            })
            .sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt));
        res.json({ success: true, files: fileList, baseUrl });
    } catch (err) {
        res.status(500).json({ success: false, error: 'Unable to scan directory' });
    }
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
