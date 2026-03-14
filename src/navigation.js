import fs from 'node:fs/promises';
import path from 'node:path';

export async function up(currentDir) {
  const parent = path.dirname(currentDir);
  return parent === currentDir ? currentDir : parent;
}

export async function cd(currentDir, targetPath) {
  if (!targetPath) {
    throw new Error('Invalid input');
  }

  const target = path.isAbsolute(targetPath)
    ? path.normalize(targetPath)
    : path.resolve(currentDir, targetPath);

  try {
    const stats = await fs.stat(target);
    if (!stats.isDirectory()) {
      throw new Error('Not a directory');
    }
    return target;
  } catch {
    throw new Error('Operation failed');
  }
}

export async function ls(currentDir) {
  const entries = await fs.readdir(currentDir, { withFileTypes: true });

  const folders = [];
  const files = [];

  for (const entry of entries) {
    const item = {
      name: entry.name,
      type: entry.isDirectory() ? 'folder' : 'file'
    };
    if (entry.isDirectory()) {
      folders.push(item);
    } else {
      files.push(item);
    }
  }

  folders.sort((a, b) => a.name.localeCompare(b.name));
  files.sort((a, b) => a.name.localeCompare(b.name));

  return [...folders, ...files];
}
