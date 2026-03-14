import fs from 'node:fs';
import { access } from 'node:fs/promises';
import { Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { resolvePath } from '../utils/pathResolver.js';

class CsvToJsonTransform extends Transform {
  constructor() {
    super();
    this._leftover = '';
    this._headers = null;
    this._openedArray = false;
    this._firstItem = true;
  }

  _processLine(line) {
    const trimmed = line.trim();
    if (!trimmed) {
      return;
    }

    if (!this._headers) {
      this._headers = trimmed.split(',');
      return;
    }

    const values = trimmed.split(',');
    const obj = {};

    for (let i = 0; i < this._headers.length; i++) {
      const key = this._headers[i];
      const value = values[i] ?? '';
      obj[key] = value;
    }

    if (!this._openedArray) {
      this.push('[\n');
      this._openedArray = true;
      this._firstItem = true;
    }

    const entries = Object.entries(obj).map(
      ([key, value]) => `"${key}": "${String(value)}"`
    );
    const json = `{ ${entries.join(', ')} }`;

    if (this._firstItem) {
      this.push(`  ${json}`);
      this._firstItem = false;
    } else {
      this.push(`,\n  ${json}`);
    }
  }

  _transform(chunk, encoding, callback) {
    try {
      const data = this._leftover + chunk.toString('utf8');
      const lines = data.split(/\r?\n/);
      this._leftover = lines.pop() ?? '';

      for (const line of lines) {
        this._processLine(line);
      }

      callback();
    } catch (err) {
      callback(err);
    }
  }

  _flush(callback) {
    try {
      if (this._leftover) {
        this._processLine(this._leftover);
        this._leftover = '';
      }

      if (!this._openedArray) {
        this.push('[]\n');
      } else {
        this.push('\n]\n');
      }

      callback();
    } catch (err) {
      callback(err);
    }
  }
}

export async function handleCsvToJson(currentDir, args) {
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

  const readStream = fs.createReadStream(inputPath);
  const transformStream = new CsvToJsonTransform();
  const writeStream = fs.createWriteStream(outputPath);

  try {
    await pipeline(readStream, transformStream, writeStream);
  } catch {
    throw new Error('Operation failed');
  }
}
