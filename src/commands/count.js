import fs from 'node:fs';
import { access } from 'node:fs/promises';
import { pipeline } from 'node:stream/promises';
import { Transform } from 'node:stream';
import { resolvePath } from '../utils/pathResolver.js';

class CountTransform extends Transform {
  constructor() {
    super();
    this.lines = 0;
    this.words = 0;
    this.chars = 0;
    this._inWord = false;
  }

  _transform(chunk, encoding, callback) {
    try {
      const text = chunk.toString('utf8');

      for (let i = 0; i < text.length; i++) {
        const ch = text[i];
        this.chars += 1;

        if (ch === '\n') {
          this.lines += 1;
        }

        if (/\s/.test(ch)) {
          if (this._inWord) {
            this.words += 1;
            this._inWord = false;
          }
        } else {
          this._inWord = true;
        }
      }

      callback();
    } catch (err) {
      callback(err);
    }
  }

  _flush(callback) {
    try {
      if (this._inWord) {
        this.words += 1;
        this._inWord = false;
      }
      callback();
    } catch (err) {
      callback(err);
    }
  }
}

export async function handleCount(currentDir, args) {
  const inputArg = args.input;

  if (!inputArg) {
    throw new Error('Invalid input');
  }

  const inputPath = resolvePath(currentDir, inputArg);

  try {
    await access(inputPath);
  } catch {
    throw new Error('Operation failed');
  }

  const readStream = fs.createReadStream(inputPath);
  const counter = new CountTransform();

  try {
    await pipeline(readStream, counter);
  } catch {
    throw new Error('Operation failed');
  }

  console.log(`Lines: ${counter.lines}`);
  console.log(`Words: ${counter.words}`);
  console.log(`Characters: ${counter.chars}`);
}

