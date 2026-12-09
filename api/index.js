// Vercel entry: the same Express app `npm start` runs, as one serverless function.
// vercel.json rewrites every /api/* request here; Vercel serves the built page from dist/.
import { readFileSync } from 'node:fs';
import { cleanUsage } from '../server/clean.js';
import { createApp } from '../server/app.js';

const DATA_FILE = new URL('../service-usage.json', import.meta.url);
const { rows, issues } = cleanUsage(JSON.parse(readFileSync(DATA_FILE, 'utf8')));

export default createApp({ rows, issues });
