import { readFileSync } from 'node:fs';
import { cleanUsage } from './clean.js';
import { createApp } from './app.js';

const DATA_FILE = new URL('../service-usage.json', import.meta.url);
const PORT = Number(process.env.PORT) || 3000;

const { rows, issues } = cleanUsage(JSON.parse(readFileSync(DATA_FILE, 'utf8')));

createApp({ rows, issues }).listen(PORT, () => {
  console.log(`Loaded ${rows.length} rows (${issues.length} data notes).`);
  console.log(`Morning check is up at http://localhost:${PORT}`);
});
