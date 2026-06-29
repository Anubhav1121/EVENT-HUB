const os = require('os');

function getLanIP() {
    const interfaces = os.networkInterfaces();
    for (const iface of Object.values(interfaces)) {
        for (const alias of iface) {
            if (alias.family === 'IPv4' && !alias.internal) {
                return alias.address;
            }
        }
    }
    return 'localhost';
}

function safeJsonParse(str) {
    try { return JSON.parse(str || '[]'); } catch (e) { return []; }
}

module.exports = { getLanIP, safeJsonParse };

