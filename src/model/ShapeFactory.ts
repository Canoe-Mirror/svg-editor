import type { PluginRegistry } from '../core/PluginRegistry';
import { Shape } from './Shape';

export class ShapeFactory {
  constructor(private registry: PluginRegistry) {}

  create(type: string, id: string): Shape {
    const provider = this.registry.getShape(type);
    if (!provider) {
      throw new Error(`unknown shape type: ${type} (is the plugin loaded?)`);
    }
    return provider.create(id);
  }

  createFromArgs(type: string, id: string, params: string[]): Shape {
    const provider = this.registry.getShape(type);
    if (!provider) {
      throw new Error(`unknown shape type: ${type} (is the plugin loaded?)`);
    }
    return provider.createFromArgs(id, params);
  }
}
