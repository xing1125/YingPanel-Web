// Generate dist/_app.config.js without esno (compatible with Node 22+)
const fs = require('fs');
const path = require('path');
const dotenv = require('dotenv');

const root = process.cwd();
let envConfig = {};
for (const file of ['.env', '.env.production']) {
  const p = path.join(root, file);
  if (fs.existsSync(p)) envConfig = { ...envConfig, ...dotenv.parse(fs.readFileSync(p)) };
}
for (const key of Object.keys(envConfig)) {
  if (!key.startsWith('VITE_GLOB_')) delete envConfig[key];
}
const configName = '__PRODUCTION__' + String(envConfig.VITE_GLOB_APP_SHORT_NAME || 'LUMIWEB').toUpperCase() + '__CONF__';
const windowConf = 'window.' + configName;
let configStr = windowConf + '=' + JSON.stringify(envConfig) + ';';
configStr += ('\n      Object.freeze(' + windowConf + ');\n      Object.defineProperty(window, "' + configName + '", {\n        configurable: false,\n        writable: false,\n      });\n    ').replace(/\s/g, '');
const outDir = path.join(root, 'dist');
fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, '_app.config.js'), configStr);
console.log('[write-glob-config] generated dist/_app.config.js -> ' + windowConf);
