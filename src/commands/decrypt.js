import fs from 'node:fs';
import { access, stat } from 'node:fs/promises';
import { randomBytes, scrypt as _scrypt, createDecipheriv } from 'node:crypto';
import { promisify } from 'node:util';
import { resolvePath } from '../utils/pathResolver.js';

const scrypt = promisify(_scrypt);

export async function handleDecrypt(currentDir, args) {
  const inputArg = args.input;
  const outputArg = args.output;
  const password = args.password;

  if (!inputArg || !outputArg || !password) {
    throw new Error('Invalid input');
  }

  const inputPath = resolvePath(currentDir, inputArg);
  const outputPath = resolvePath(currentDir, outputArg);

  try {
    await access(inputPath);
  } catch {
    throw new Error('Operation failed');
  }

  let fileStats;
  try {
    fileStats = await stat(inputPath);
  } catch {
    throw new Error('Operation failed');
  }

  const totalSize = fileStats.size;
  if (totalSize < 16 + 12 + 16) {
    throw new Error('Operation failed');
  }

  const header = await new Promise((resolve, reject) => {
    const headerStream = fs.createReadStream(inputPath, { start: 0, end: 16 + 12 - 1 });
    const chunks = [];

    headerStream.on('data', (chunk) => chunks.push(chunk));
    headerStream.on('error', reject);
    headerStream.on('end', () => resolve(Buffer.concat(chunks)));
  }).catch(() => {
    throw new Error('Operation failed');
  });

  const salt = header.subarray(0, 16);
  const iv = header.subarray(16, 16 + 12);

  const authTag = await new Promise((resolve, reject) => {
    const tagStream = fs.createReadStream(inputPath, {
      start: totalSize - 16,
      end: totalSize - 1
    });
    const chunks = [];

    tagStream.on('data', (chunk) => chunks.push(chunk));
    tagStream.on('error', reject);
    tagStream.on('end', () => resolve(Buffer.concat(chunks)));
  }).catch(() => {
    throw new Error('Operation failed');
  });

  let key;
  try {
    key = await scrypt(password, salt, 32);
  } catch {
    throw new Error('Operation failed');
  }

  const decipher = createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(authTag);

  await new Promise((resolve, reject) => {
    const ciphertextStream = fs.createReadStream(inputPath, {
      start: 16 + 12,
      end: totalSize - 16 - 1
    });
    const writeStream = fs.createWriteStream(outputPath);

    ciphertextStream.on('error', reject);
    writeStream.on('error', reject);
    decipher.on('error', reject);

    ciphertextStream.pipe(decipher).pipe(writeStream);

    writeStream.on('finish', resolve);
  }).catch(() => {
    throw new Error('Operation failed');
  });
}
