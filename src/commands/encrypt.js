import fs from 'node:fs';
import { access } from 'node:fs/promises';
import { randomBytes, scrypt as _scrypt, createCipheriv } from 'node:crypto';
import { promisify } from 'node:util';
import { resolvePath } from '../utils/pathResolver.js';

const scrypt = promisify(_scrypt);

export async function handleEncrypt(currentDir, args) {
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

  const salt = randomBytes(16);
  const iv = randomBytes(12);

  let key;
  try {
    key = await scrypt(password, salt, 32);
  } catch {
    throw new Error('Operation failed');
  }

  const cipher = createCipheriv('aes-256-gcm', key, iv);

  await new Promise((resolve, reject) => {
    const readStream = fs.createReadStream(inputPath);
    const writeStream = fs.createWriteStream(outputPath);

    writeStream.write(salt);
    writeStream.write(iv);

    readStream.on('error', reject);
    writeStream.on('error', reject);
    cipher.on('error', reject);

    readStream.pipe(cipher).pipe(writeStream);

    writeStream.on('finish', () => {
      try {
        const authTag = cipher.getAuthTag();
        const appendStream = fs.createWriteStream(outputPath, { flags: 'a' });
        appendStream.on('error', reject);
        appendStream.end(authTag, (err) => {
          if (err) {
            reject(err);
          } else {
            resolve();
          }
        });
      } catch (err) {
        reject(err);
      }
    });
  }).catch(() => {
    throw new Error('Operation failed');
  });
}

