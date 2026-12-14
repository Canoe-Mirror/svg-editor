import type { PluginRegistry } from './PluginRegistry';

export interface PluginContext {
  readonly registry: PluginRegistry;
  readonly options?: Record<string, unknown>;
}

export interface Plugin {
  readonly name: string;
  activate(ctx: PluginContext): void;
}
