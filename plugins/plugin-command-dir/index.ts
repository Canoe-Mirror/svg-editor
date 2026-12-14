import type { Plugin, PluginContext } from '../../src/core/PluginContext';
import type { CommandPlugin, CommandContext } from '../../src/core/CommandPlugin';
import { NodeDirectoryAdapter } from './DirectoryAdapter';

export interface DirectoryEntry {
  name: string;
  isDirectory: boolean;
}

export interface DirectoryAdapter {
  list(dirPath: string): DirectoryEntry[];
}

class DirCommand implements CommandPlugin {
  readonly name = 'dir';
  readonly helpText = 'dir                      — list current directory';
  private adapter: DirectoryAdapter;

  constructor(adapter: DirectoryAdapter) {
    this.adapter = adapter;
  }

  execute(args: string[], _ctx: CommandContext): string {
    if (args.length !== 0) throw new Error('usage: dir');

    const cwd = process.cwd();
    let entries: DirectoryEntry[];
    try {
      entries = this.adapter.list(cwd);
    } catch {
      return `error: cannot read directory: ${cwd}`;
    }

    if (entries.length === 0) return '(empty directory)';

    const dirs = entries.filter(e => e.isDirectory).sort((a, b) => a.name.localeCompare(b.name));
    const files = entries.filter(e => !e.isDirectory).sort((a, b) => a.name.localeCompare(b.name));
    const lines: string[] = [];
    for (const d of dirs) lines.push(`[DIR]  ${d.name}`);
    for (const f of files) lines.push(`[FILE] ${f.name}`);
    return lines.join('\n');
  }
}

const plugin: Plugin = {
  name: 'plugin-command-dir',
  activate(ctx: PluginContext): void {
    const adapter = (ctx.options?.adapter as DirectoryAdapter) ?? new NodeDirectoryAdapter();
    ctx.registry.registerCommand(new DirCommand(adapter));
  },
};

export default plugin;
export { DirCommand };
