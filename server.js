const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');

const app = express();
const PORT = process.env.PORT || 3000;

// Ensure upload directory exists
const uploadDir = path.join(__dirname, 'public', 'uploads');
if (!fs.existsSync(uploadDir)) {
    fs.mkdirSync(uploadDir, { recursive: true });
}

// Set up storage for multer
const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        cb(null, uploadDir);
    },
    filename: (req, file, cb) => {
        // Keep original filename or sanitize
        cb(null, file.originalname);
    }
});

const upload = multer({ 
    storage: storage,
    fileFilter: (req, file, cb) => {
        const ext = path.extname(file.originalname).toLowerCase();
        if (ext === '.wgt' || ext === '.xml' || file.mimetype === 'text/xml' || file.mimetype === 'application/xml') {
            cb(null, true);
        } else {
            cb(new Error('Only .wgt and .xml files are allowed!'));
        }
    }
});

app.use(express.urlencoded({ extended: true }));
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// API to handle file uploads
app.post('/upload', upload.fields([
    { name: 'wgtFile', maxCount: 1 },
    { name: 'xmlFile', maxCount: 1 }
]), (req, res) => {
    try {
        const protocol = req.headers['x-forwarded-proto'] || req.protocol;
        const host = req.headers['x-forwarded-host'] || req.get('host');
        const baseUrl = `${protocol}://${host}`;

        let wgtUrl = '';
        let xmlUrl = '';

        if (req.files['wgtFile']) {
            wgtUrl = `${baseUrl}/uploads/${req.files['wgtFile'][0].filename}`;
        }
        if (req.files['xmlFile']) {
            xmlUrl = `${baseUrl}/uploads/${req.files['xmlFile'][0].filename}`;
        }

        // If no xmlFile uploaded but wgtFile is uploaded, auto-generate sssp_config.xml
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

        res.json({
            success: true,
            message: 'Files uploaded successfully!',
            wgtUrl: wgtUrl,
            xmlUrl: xmlUrl,
            baseUrl: baseUrl
        });
    } catch (err) {
        res.status(500).json({ success: false, error: err.message });
    }
});

// API to list uploaded files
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
        res.json({ success: true, files: fileList, baseUrl: baseUrl });
    });
});

app.listen(PORT, () => {
    console.log(`SSSP Dashboard server running on port ${PORT}`);
});
