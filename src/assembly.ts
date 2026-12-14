import { PluginRegistry } from './core/PluginRegistry';
import { registerBuiltinShapes } from './builtin/shapes';
import { Editor } from './app/Editor';

export function createDefaultRegistry(): PluginRegistry {
  const registry = new PluginRegistry();
  registerBuiltinShapes(registry);
  return registry;
}

export function createEditor(registry?: PluginRegistry): Editor {
  return new Editor(registry ?? createDefaultRegistry());
}
