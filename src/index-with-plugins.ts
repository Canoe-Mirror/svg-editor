import * as path from 'path';
import { createDefaultRegistry } from './assembly';
import { Editor } from './app/Editor';
import { Repl } from './app/Repl';
import { activatePlugin } from './loader/PluginLoader';
import boxPlugin from '../plugins/plugin-shape-box/index';
import statsPlugin from '../plugins/plugin-command-stats/index';
import dirPlugin from '../plugins/plugin-command-dir/index';
import starPlugin from '../plugins/plugin-tree-star/index';

const registry = createDefaultRegistry();
const log = (msg: string) => console.error(msg);

const plugins = [
  { plugin: boxPlugin, path: require.resolve('../plugins/plugin-shape-box/index') },
  { plugin: statsPlugin, path: require.resolve('../plugins/plugin-command-stats/index') },
  { plugin: dirPlugin, path: require.resolve('../plugins/plugin-command-dir/index') },
  { plugin: starPlugin, path: require.resolve('../plugins/plugin-tree-star/index') },
];

for (const entry of plugins) {
  activatePlugin(registry, entry.plugin, { modulePath: entry.path, log });
}

const editor = new Editor(registry);
const repl = new Repl(editor);
repl.start();
