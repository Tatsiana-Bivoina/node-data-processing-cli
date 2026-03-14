import fs from 'node:fs';
import { access } from 'node:fs/promises';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';
import { createHash } from 'node:crypto';
import { resolvePath } from '../utils/pathResolver.js';

const SUPPORTED_ALGOS = new Set(['sha256', 'md5', 'sha512']);

export async function handleHash(currentDir, args) {
  const inputArg = args.input;
  const algorithm = args.algorithm ? String(args.algorithm).toLowerCase() : 'sha256';
  const saveFlag = Boolean(args.save);

  if (!inputArg) {
    throw new Error('Invalid input');
  }

  if (!SUPPORTED_ALGOS.has(algorithm)) {
    throw new Error('Operation failed');
  }

  const inputPath = resolvePath(currentDir, inputArg);

  try {
    await access(inputPath);
  } catch {
    throw new Error('Operation failed');
  }

  const readStream = fs.createReadStream(inputPath);
  const hash = createHash(algorithm);
  hash.setEncoding('hex');

  try {
    await pipeline(readStream, hash);
  } catch {
    throw new Error('Operation failed');
  }

  const digest = hash.read();

  console.log(`${algorithm}: ${digest}`);

  if (saveFlag) {
    const { dir, base } = path.parse(inputPath);
    const hashFilePath = path.join(dir, `${base}.${algorithm}`);
    const writeStream = fs.createWriteStream(hashFilePath, { encoding: 'utf8' });

    await new Promise((resolve, reject) => {
      writeStream.on('error', reject);
      writeStream.on('finish', resolve);
      writeStream.write(String(digest) + '\n');
      writeStream.end();
    }).catch(() => {
      throw new Error('Operation failed');
    });
  }
}

