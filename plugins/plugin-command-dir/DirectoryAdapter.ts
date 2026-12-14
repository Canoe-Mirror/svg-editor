import * as fs from 'fs';
import * as path from 'path';
import type { DirectoryEntry, DirectoryAdapter } from './index';

export class NodeDirectoryAdapter implements DirectoryAdapter {
  list(dirPath: string): DirectoryEntry[] {
    const names = fs.readdirSync(dirPath);
    return names
      .filter(name => name !== '.' && name !== '..')
      .map(name => {
        const fullPath = path.join(dirPath, name);
        const stat = fs.statSync(fullPath);
        return { name, isDirectory: stat.isDirectory() };
      });
  }
}
