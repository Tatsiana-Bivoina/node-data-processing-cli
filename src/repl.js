import readline from 'node:readline';
import os from 'node:os';
import { up, cd, ls } from './navigation.js';
import { parseArgs } from './utils/argParser.js';
import { handleCsvToJson } from './commands/csvToJson.js';
import { handleJsonToCsv } from './commands/jsonToCsv.js';
import { handleCount } from './commands/count.js';
import { handleHash } from './commands/hash.js';
import { handleHashCompare } from './commands/hashCompare.js';
import { handleEncrypt } from './commands/encrypt.js';
import { handleDecrypt } from './commands/decrypt.js';
import { handleLogStats } from './commands/logStats.js';

export function createRepl() {
  let currentDir = os.homedir();

  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
    prompt: '> '
  });

  console.log('Welcome to Data Processing CLI!');
  console.log(`You are currently in ${currentDir}`);
  rl.prompt();

  rl.on('line', async (line) => {
    const trimmed = line.trim();

    if (!trimmed) {
      rl.prompt();
      return;
    }

    if (trimmed === '.exit') {
      rl.close();
      return;
    }

    const [command, ...rest] = trimmed.split(/\s+/);

    try {
      switch (command) {
        case 'up':
          currentDir = await up(currentDir);
          console.log(`You are currently in ${currentDir}`);
          break;
        case 'cd':
          if (rest.length === 0) {
            console.log('Invalid input');
            break;
          }
          try {
            currentDir = await cd(currentDir, rest[0]);
            console.log(`You are currently in ${currentDir}`);
          } catch (err) {
            if (err.message === 'Invalid input') {
              console.log('Invalid input');
            } else {
              console.log('Operation failed');
            }
          }
          break;
        case 'ls': {
          try {
            const items = await ls(currentDir);
            for (const item of items) {
              console.log(
                `${item.name}\t[${item.type}]`
              );
            }
            console.log(`You are currently in ${currentDir}`);
          } catch {
            console.log('Operation failed');
          }
          break;
        }
        case 'csv-to-json':
        case 'json-to-csv':
        case 'count':
        case 'hash':
        case 'hash-compare':
        case 'encrypt':
        case 'decrypt':
        case 'log-stats': {
          const args = parseArgs(rest);
          try {
            switch (command) {
              case 'csv-to-json':
                await handleCsvToJson(currentDir, args);
                break;
              case 'json-to-csv':
                await handleJsonToCsv(currentDir, args);
                break;
              case 'count':
                await handleCount(currentDir, args);
                break;
              case 'hash':
                await handleHash(currentDir, args);
                break;
              case 'hash-compare':
                await handleHashCompare(currentDir, args);
                break;
              case 'encrypt':
                await handleEncrypt(currentDir, args);
                break;
              case 'decrypt':
                await handleDecrypt(currentDir, args);
                break;
              case 'log-stats':
                await handleLogStats(currentDir, args);
                break;
            }
            console.log(`You are currently in ${currentDir}`);
          } catch (err) {
            if (err.message === 'Invalid input') {
              console.log('Invalid input');
            } else {
              console.log('Operation failed');
            }
          }
          break;
        }
        default:
          console.log('Invalid input');
      }
    } catch {
      console.log('Operation failed');
    }

    rl.prompt();
  });

  rl.on('SIGINT', () => {
    rl.close();
  });

  rl.on('close', () => {
    console.log('Thank you for using Data Processing CLI!');
    process.exit(0);
  });
}
