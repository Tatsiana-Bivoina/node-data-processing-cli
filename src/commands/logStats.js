// for running this command, you need to have a file called logs.txt in the workspace directory
// then run log-stats --input workspace/logs.txt --output workspace/stats.json

import fs from 'node:fs';
import { access, stat } from 'node:fs/promises';
import { Worker } from 'node:worker_threads';
import os from 'node:os';
import { resolvePath } from '../utils/pathResolver.js';

const workerUrl = new URL('../workers/logWorker.js', import.meta.url);

function findChunkBoundaries(filePath, totalLines, n) {
  return new Promise((resolve, reject) => {
    const chunkSize = Math.ceil(totalLines / n);
    const boundaries = [0];
    let lineCount = 0;
    let offset = 0;
    const stream = fs.createReadStream(filePath);

    stream.on('data', (chunk) => {
      const str = chunk.toString('utf8');
      for (let i = 0; i < str.length; i++) {
        if (str[i] === '\n') {
          lineCount += 1;
          if (lineCount % chunkSize === 0 && lineCount < totalLines) {
            boundaries.push(offset + i + 1);
          }
        }
      }
      offset += chunk.length;
    });

    stream.on('end', () => {
      resolve(boundaries);
    });
    stream.on('error', reject);
  });
}

function countLines(filePath) {
  return new Promise((resolve, reject) => {
    let count = 0;
    const stream = fs.createReadStream(filePath);
    stream.on('data', (chunk) => {
      for (let i = 0; i < chunk.length; i++) {
        if (chunk[i] === 0x0a) count += 1;
      }
    });
    stream.on('end', () => resolve(count));
    stream.on('error', reject);
  });
}

export async function handleLogStats(currentDir, args) {
  const inputArg = args.input;
  const outputArg = args.output;

  if (!inputArg || !outputArg) {
    throw new Error('Invalid input');
  }

  const inputPath = resolvePath(currentDir, inputArg);
  const outputPath = resolvePath(currentDir, outputArg);

  try {
    await access(inputPath);
  } catch {
    throw new Error('Operation failed');
  }

  const fileSize = (await stat(inputPath)).size;
  if (fileSize === 0) {
    const result = {
      total: 0,
      levels: {},
      status: {},
      topPaths: [],
      avgResponseTimeMs: 0
    };
    await fs.promises.writeFile(outputPath, JSON.stringify(result, null, 2), 'utf8');
    return;
  }

  let totalLines;
  try {
    totalLines = await countLines(inputPath);
  } catch {
    throw new Error('Operation failed');
  }

  const n = Math.min(os.cpus().length, Math.max(1, totalLines));
  const boundaries = await findChunkBoundaries(inputPath, totalLines, n);
  boundaries.push(fileSize);

  const workers = [];
  for (let i = 0; i < boundaries.length - 1; i++) {
    const startByte = boundaries[i];
    const endByte = boundaries[i + 1] - 1;
    if (startByte > endByte) continue;
    workers.push(
      new Promise((resolve, reject) => {
        let settled = false;
        const settle = (err, result) => {
          if (settled) return;
          settled = true;
          if (err) reject(err);
          else resolve(result);
        };
        try {
          const worker = new Worker(workerUrl, {
            workerData: { filePath: inputPath, startByte, endByte }
          });
          worker.on('message', (msg) => {
            if (msg.error) settle(new Error(msg.error));
            else settle(null, msg);
          });
          worker.on('error', (err) => settle(err));
          worker.on('exit', (code) => {
            if (!settled && code !== 0) settle(new Error(`Worker exited with code ${code}`));
          });
        } catch (err) {
          settle(err);
        }
      })
    );
  }

  let partials;
  try {
    partials = await Promise.all(workers);
  } catch {
    throw new Error('Operation failed');
  }

  let total = 0;
  const levels = Object.create(null);
  const status = Object.create(null);
  const pathCounts = Object.create(null);
  let responseTimeSum = 0;

  for (const p of partials) {
    total += p.total;
    responseTimeSum += p.responseTimeSum;
    for (const [k, v] of Object.entries(p.levels || {})) {
      levels[k] = (levels[k] || 0) + v;
    }
    for (const [k, v] of Object.entries(p.status || {})) {
      status[k] = (status[k] || 0) + v;
    }
    for (const [k, v] of Object.entries(p.pathCounts || {})) {
      pathCounts[k] = (pathCounts[k] || 0) + v;
    }
  }

  const topPaths = Object.entries(pathCounts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)
    .map(([pathName, count]) => ({ path: pathName, count }));

  const avgResponseTimeMs = total > 0 ? Math.round((responseTimeSum / total) * 100) / 100 : 0;

  const result = {
    total,
    levels,
    status,
    topPaths,
    avgResponseTimeMs
  };

  try {
    await fs.promises.writeFile(outputPath, JSON.stringify(result, null, 2), 'utf8');
  } catch {
    throw new Error('Operation failed');
  }
}
