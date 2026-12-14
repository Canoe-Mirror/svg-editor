import type { ShapeProvider } from './ShapeProvider';
import type { CommandPlugin } from './CommandPlugin';
import type { TreeDecorator } from './TreeDecorator';
import type { AttributeHandler } from './AttributeHandler';

export class PluginRegistry {
  private _shapes = new Map<string, ShapeProvider>();
  private _commands = new Map<string, CommandPlugin>();
  private _decorators = new Map<string, TreeDecorator>();
  private _attributes: AttributeHandler[] = [];
  private _attributeNames = new Set<string>();

  registerShape(provider: ShapeProvider): void {
    if (this._shapes.has(provider.type)) {
      throw new Error(`duplicate registration: shapes/${provider.type}`);
    }
    this._shapes.set(provider.type, provider);
  }

  registerCommand(plugin: CommandPlugin): void {
    if (this._commands.has(plugin.name)) {
      throw new Error(`duplicate registration: commands/${plugin.name}`);
    }
    this._commands.set(plugin.name, plugin);
  }

  registerDecorator(decorator: TreeDecorator): void {
    if (this._decorators.has(decorator.name)) {
      throw new Error(`duplicate registration: decorators/${decorator.name}`);
    }
    this._decorators.set(decorator.name, decorator);
  }

  registerAttribute(handler: AttributeHandler): void {
    if (this._attributeNames.has(handler.name)) {
      throw new Error(`duplicate registration: attributes/${handler.name}`);
    }
    this._attributeNames.add(handler.name);
    this._attributes.push(handler);
  }

  getShape(type: string): ShapeProvider | undefined {
    return this._shapes.get(type);
  }

  getCommand(name: string): CommandPlugin | undefined {
    return this._commands.get(name);
  }

  get shapes(): ReadonlyMap<string, ShapeProvider> { return this._shapes; }
  get commands(): ReadonlyMap<string, CommandPlugin> { return this._commands; }
  get decorators(): ReadonlyMap<string, TreeDecorator> { return this._decorators; }
  get attributes(): readonly AttributeHandler[] { return this._attributes; }

  unregisterShape(type: string): void { this._shapes.delete(type); }
  unregisterCommand(name: string): void { this._commands.delete(name); }
  unregisterDecorator(name: string): void { this._decorators.delete(name); }
  unregisterAttribute(name: string): void {
    this._attributeNames.delete(name);
    const idx = this._attributes.findIndex(h => h.name === name);
    if (idx !== -1) this._attributes.splice(idx, 1);
  }
}
