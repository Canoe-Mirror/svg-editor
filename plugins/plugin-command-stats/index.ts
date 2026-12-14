import type { Plugin, PluginContext } from '../../src/core/PluginContext';
import type { CommandPlugin, CommandContext } from '../../src/core/CommandPlugin';
import type { Shape } from '../../src/model/Shape';

class StatsCommand implements CommandPlugin {
  readonly name = 'stats';
  readonly helpText = 'stats                    — show shape statistics';

  execute(args: string[], ctx: CommandContext): string {
    if (args.length !== 0) throw new Error('usage: stats');
    if (!ctx.doc) return "error: no document. use 'init' or 'read' first";

    const typeCounts = new Map<string, number>();
    let containers = 0;
    let total = 0;

    const visit = (shape: Shape): void => {
      if (shape.isGroup()) {
        containers++;
        for (const child of shape.children) {
          visit(child);
        }
      } else {
        total++;
        const type = shape.type;
        typeCounts.set(type, (typeCounts.get(type) || 0) + 1);
      }
    };

    for (const child of ctx.doc.children) {
      visit(child);
    }

    if (total === 0 && containers === 0) {
      return `(total 0, containers 0)`;
    }

    const parts: string[] = [];
    for (const [type, count] of typeCounts) {
      parts.push(`${type}: ${count}`);
    }
    parts.push(`(total ${total}, containers ${containers})`);
    return parts.join('  ');
  }
}

const plugin: Plugin = {
  name: 'plugin-command-stats',
  activate(ctx: PluginContext): void {
    ctx.registry.registerCommand(new StatsCommand());
  },
};

export default plugin;
