import { parentPort, workerData } from 'node:worker_threads';
import fs from 'node:fs';

const { filePath, startByte, endByte } = workerData;

function statusClass(code) {
  const n = Number(code);
  if (!Number.isFinite(n)) return null;
  const first = Math.floor(n / 100);
  if (first >= 2 && first <= 5) return `${first}xx`;
  return null;
}

function parseLine(line) {
  const parts = line.trim().split(/\s+/);
  if (parts.length < 7) return null;
  const [, level, , statusCode, responseTimeMs, , ...pathParts] = parts;
  const path = pathParts.join(' ');
  const status = statusClass(statusCode);
  const responseTime = Number(responseTimeMs);
  if (!status || !Number.isFinite(responseTime)) return null;
  return { level, status, path, responseTime };
}

const levels = Object.create(null);
const status = Object.create(null);
const pathCounts = Object.create(null);
let total = 0;
let responseTimeSum = 0;

const stream = fs.createReadStream(filePath, { start: startByte, end: endByte });
let buffer = '';

stream.on('data', (chunk) => {
  buffer += chunk.toString('utf8');
});

stream.on('end', () => {
  const lines = buffer.split('\n');
  const lastIdx = buffer.endsWith('\n') ? lines.length : lines.length - 1;

  for (let i = 0; i < lastIdx; i++) {
    const line = lines[i];
    const parsed = parseLine(line);
    if (!parsed) continue;
    total += 1;
    levels[parsed.level] = (levels[parsed.level] || 0) + 1;
    status[parsed.status] = (status[parsed.status] || 0) + 1;
    pathCounts[parsed.path] = (pathCounts[parsed.path] || 0) + 1;
    responseTimeSum += parsed.responseTime;
  }

  parentPort.postMessage({
    total,
    levels,
    status,
    pathCounts,
    responseTimeSum
  });
});

stream.on('error', (err) => {
  parentPort.postMessage({ error: err.message });
});
