import path from 'node:path';

export function resolvePath(currentDir, targetPath) {
  if (!targetPath) {
    throw new Error('Path is required');
  }

  if (path.isAbsolute(targetPath)) {
    return path.normalize(targetPath);
  }

  return path.resolve(currentDir, targetPath);
}
