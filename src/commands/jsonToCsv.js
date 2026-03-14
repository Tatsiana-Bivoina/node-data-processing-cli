import fs from 'node:fs';
import { access } from 'node:fs/promises';
import { resolvePath } from '../utils/pathResolver.js';

function escapeCsvValue(value) {
  const str = value == null ? '' : String(value);
  if (str.includes('"') || str.includes(',') || str.includes('\n') || str.includes('\r')) {
    const escaped = str.replace(/"/g, '""');
    return `"${escaped}"`;
  }
  return str;
}

export async function handleJsonToCsv(currentDir, args) {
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

  let jsonContent = '';

  await new Promise((resolve, reject) => {
    const readStream = fs.createReadStream(inputPath, { encoding: 'utf8' });
    readStream.on('data', (chunk) => {
      jsonContent += chunk;
    });
    readStream.on('error', (err) => reject(err));
    readStream.on('end', () => resolve());
  }).catch(() => {
    throw new Error('Operation failed');
  });

  let data;
  try {
    data = JSON.parse(jsonContent);
  } catch {
    throw new Error('Operation failed');
  }

  if (!Array.isArray(data)) {
    throw new Error('Operation failed');
  }

  const writeStream = fs.createWriteStream(outputPath, { encoding: 'utf8' });

  await new Promise((resolve, reject) => {
    writeStream.on('error', (err) => reject(err));
    writeStream.on('finish', () => resolve());

    if (data.length === 0) {
      writeStream.end('');
      return;
    }

    const headers = Object.keys(data[0]);
    writeStream.write(headers.join(',') + '\n');

    for (const item of data) {
      const row = headers
        .map((header) => escapeCsvValue(item[header]));
      const line = row.join(',') + '\n';
      if (!writeStream.write(line)) {
        writeStream.once('drain', () => {});
      }
    }

    writeStream.end();
  }).catch(() => {
    throw new Error('Operation failed');
  });
}

