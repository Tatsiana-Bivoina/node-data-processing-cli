import fs from 'node:fs';
import { access } from 'node:fs/promises';
import { pipeline } from 'node:stream/promises';
import { createHash } from 'node:crypto';
import { resolvePath } from '../utils/pathResolver.js';

const SUPPORTED_ALGOS = new Set(['sha256', 'md5', 'sha512']);

export async function handleHashCompare(currentDir, args) {
  const inputArg = args.input;
  const hashFileArg = args.hash;
  const algorithm = args.algorithm ? String(args.algorithm).toLowerCase() : 'sha256';

  if (!inputArg || !hashFileArg) {
    throw new Error('Invalid input');
  }

  if (!SUPPORTED_ALGOS.has(algorithm)) {
    throw new Error('Operation failed');
  }

  const inputPath = resolvePath(currentDir, inputArg);
  const hashFilePath = resolvePath(currentDir, hashFileArg);

  try {
    await access(inputPath);
    await access(hashFilePath);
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

  const calculated = String(hash.read() || '').toLowerCase();

  let expectedRaw = '';

  await new Promise((resolve, reject) => {
    const hashReadStream = fs.createReadStream(hashFilePath, { encoding: 'utf8' });
    hashReadStream.on('data', (chunk) => {
      expectedRaw += chunk;
    });
    hashReadStream.on('error', reject);
    hashReadStream.on('end', resolve);
  }).catch(() => {
    throw new Error('Operation failed');
  });

  const expected = expectedRaw.trim().toLowerCase();

  if (calculated === expected) {
    console.log('OK');
  } else {
    console.log('MISMATCH');
  }
}
