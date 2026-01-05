// start-server.js - Simple Node.js HTTP server for testing
const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = 8000;

const MIME_TYPES = {
    '.html': 'text/html',
    '.js': 'application/javascript',
    '.json': 'application/json',
    '.css': 'text/css',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.gif': 'image/gif',
    '.svg': 'image/svg+xml',
    '.ico': 'image/x-icon'
};

const server = http.createServer((req, res) => {
    // Remove query string and decode URL
    let filePath = '.' + decodeURIComponent(req.url.split('?')[0]);
    
    // Default to index.html
    if (filePath === './' || filePath === '.') {
        filePath = './index.html';
    }
    
    // Get file extension
    const ext = path.extname(filePath).toLowerCase();
    const contentType = MIME_TYPES[ext] || 'application/octet-stream';
    
    // Read file
    fs.readFile(filePath, (error, content) => {
        if (error) {
            if (error.code === 'ENOENT') {
                res.writeHead(404, { 'Content-Type': 'text/html' });
                res.end('<h1>404 - File Not Found</h1>', 'utf-8');
            } else {
                res.writeHead(500);
                res.end(`Server Error: ${error.code}`, 'utf-8');
            }
        } else {
            res.writeHead(200, { 'Content-Type': contentType });
            res.end(content, 'utf-8');
        }
    });
});

server.listen(PORT, () => {
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('🚀 Mee-mops Test Server');
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log('');
    console.log(`✅ Server running at http://localhost:${PORT}`);
    console.log('');
    console.log('📋 Available pages:');
    console.log(`   • Main simulation: http://localhost:${PORT}/index.html`);
    console.log(`   • Test runner demo: http://localhost:${PORT}/test-runner-demo.html`);
    console.log('');
    console.log('📁 Test files available at:');
    console.log(`   • http://localhost:${PORT}/tests/`);
    console.log('');
    console.log('🧪 To test the runner:');
    console.log(`   1. Open http://localhost:${PORT}/index.html`);
    console.log('   2. Open browser console (F12)');
    console.log(`   3. Run: fetch('tests/test-example.json').then(r => r.text()).then(json => runTest(loadTest(json)))`);
    console.log('');
    console.log('Press Ctrl+C to stop the server');
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
});

