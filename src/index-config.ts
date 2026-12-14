import * as path from 'path';
import { createDefaultRegistry } from './assembly';
import { Editor } from './app/Editor';
import { Repl } from './app/Repl';
import { loadPlugins } from './loader/PluginLoader';

const args = process.argv.slice(2);
let configPath: string | null = null;

for (let i = 0; i < args.length; i++) {
  if (args[i] === '--config' && i + 1 < args.length) {
    configPath = args[i + 1];
    break;
  }
}

const registry = createDefaultRegistry();

if (configPath) {
  const resolved = path.resolve(configPath);
  loadPlugins(registry, resolved, (msg) => console.error(msg));
}

const editor = new Editor(registry);
const repl = new Repl(editor);
repl.start();
