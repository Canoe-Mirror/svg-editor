import * as fs from 'fs';
import * as path from 'path';
import type { Plugin, PluginContext } from '../core/PluginContext';
import { PluginRegistry } from '../core/PluginRegistry';

export interface PluginConfigEntry {
  module: string;
  options?: Record<string, unknown>;
  enabled?: boolean;
}

export interface PluginConfig {
  plugins: PluginConfigEntry[];
}

interface RegistrationSnapshot {
  shapes: string[];
  commands: string[];
  decorators: string[];
  attributes: string[];
}

function snapshotRegistry(registry: PluginRegistry): RegistrationSnapshot {
  return {
    shapes: Array.from(registry.shapes.keys()),
    commands: Array.from(registry.commands.keys()),
    decorators: Array.from(registry.decorators.keys()),
    attributes: registry.attributes.map(a => a.name),
  };
}

function diffSnapshot(before: RegistrationSnapshot, after: RegistrationSnapshot): RegistrationSnapshot {
  return {
    shapes: after.shapes.filter(s => !before.shapes.includes(s)),
    commands: after.commands.filter(c => !before.commands.includes(c)),
    decorators: after.decorators.filter(d => !before.decorators.includes(d)),
    attributes: after.attributes.filter(a => !before.attributes.includes(a)),
  };
}

function rollbackDiff(registry: PluginRegistry, diff: RegistrationSnapshot): void {
  for (const s of diff.shapes) registry.unregisterShape(s);
  for (const c of diff.commands) registry.unregisterCommand(c);
  for (const d of diff.decorators) registry.unregisterDecorator(d);
  for (const a of diff.attributes) registry.unregisterAttribute(a);
}

function readManifest(modulePath: string): Record<string, string[]> | null {
  const candidates = [
    path.join(modulePath, 'package.json'),
    path.join(path.dirname(modulePath), 'package.json'),
  ];
  for (const p of candidates) {
    try {
      const raw = fs.readFileSync(p, 'utf-8');
      const pkg = JSON.parse(raw);
      if (pkg.contributes) return pkg.contributes;
    } catch { /* skip */ }
  }
  return null;
}

function formatSet(items: string[]): string {
  return items.length === 0 ? '(none)' : items.join(', ');
}

function checkManifest(
  declared: Record<string, string[]>,
  actual: RegistrationSnapshot,
  pluginName: string
): string | null {
  const categories: Array<{ key: string; actualItems: string[] }> = [
    { key: 'shapes', actualItems: actual.shapes },
    { key: 'commands', actualItems: actual.commands },
    { key: 'decorators', actualItems: actual.decorators },
    { key: 'attributes', actualItems: actual.attributes },
  ];

  for (const { key, actualItems } of categories) {
    const declaredItems = (declared[key] || []).slice().sort();
    const sortedActual = actualItems.slice().sort();
    if (JSON.stringify(declaredItems) !== JSON.stringify(sortedActual)) {
      return `error: plugin manifest mismatch: ${pluginName} (declared: ${key}=[${formatSet(declaredItems)}], registered: ${key}=[${formatSet(sortedActual)}])`;
    }
  }
  return null;
}

export function loadPluginConfig(configPath: string): PluginConfig | null {
  try {
    const raw = fs.readFileSync(configPath, 'utf-8');
    const parsed = JSON.parse(raw);
    if (!parsed || !Array.isArray(parsed.plugins)) {
      return null;
    }
    return parsed as PluginConfig;
  } catch {
    return null;
  }
}

export function activatePlugin(
  registry: PluginRegistry,
  plugin: Plugin,
  opts: {
    options?: Record<string, unknown>;
    modulePath?: string;
    log?: (msg: string) => void;
  } = {}
): boolean {
  const log = opts.log ?? console.error;
  const before = snapshotRegistry(registry);

  try {
    const ctx: PluginContext = { registry, options: opts.options };
    plugin.activate(ctx);
  } catch (err) {
    const diff = diffSnapshot(before, snapshotRegistry(registry));
    rollbackDiff(registry, diff);
    const reason = err instanceof Error ? err.message : String(err);
    log(`error: plugin failed to activate: ${plugin.name} (${reason})`);
    return false;
  }

  const after = snapshotRegistry(registry);
  const diff = diffSnapshot(before, after);

  if (opts.modulePath) {
    const manifest = readManifest(opts.modulePath);
    if (manifest) {
      const mismatch = checkManifest(manifest, diff, plugin.name);
      if (mismatch) {
        rollbackDiff(registry, diff);
        log(mismatch);
        return false;
      }
    }
  }

  return true;
}

export function loadPlugins(
  registry: PluginRegistry,
  configPath: string,
  log: (msg: string) => void = console.error
): void {
  const config = loadPluginConfig(configPath);
  if (!config) {
    log('error: invalid plugin config');
    return;
  }

  const configDir = path.dirname(path.resolve(configPath));

  for (const entry of config.plugins) {
    if (entry.enabled === false) continue;

    let resolvedPath: string;
    try {
      if (entry.module.startsWith('.') || path.isAbsolute(entry.module)) {
        resolvedPath = require.resolve(path.resolve(configDir, entry.module));
      } else {
        resolvedPath = require.resolve(entry.module);
      }
    } catch {
      log(`error: plugin not found: ${entry.module}`);
      continue;
    }

    let mod: unknown;
    try {
      mod = require(resolvedPath);
    } catch {
      log(`error: plugin not found: ${entry.module}`);
      continue;
    }

    const pluginObj = (mod as Record<string, unknown>)?.default ?? mod;
    if (!pluginObj || typeof (pluginObj as Plugin).activate !== 'function' || typeof (pluginObj as Plugin).name !== 'string') {
      log(`error: plugin has no default export: ${entry.module}`);
      continue;
    }

    const plugin = pluginObj as Plugin;

    activatePlugin(registry, plugin, {
      options: entry.options,
      modulePath: resolvedPath,
      log,
    });
  }
}
