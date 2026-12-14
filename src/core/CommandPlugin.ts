import type { SvgDocument } from '../model/SvgDocument';
import type { CommandHistory } from '../command/CommandHistory';

export interface CommandContext {
  readonly doc: SvgDocument | null;
  readonly history: CommandHistory;
}

export interface CommandPlugin {
  readonly name: string;
  readonly helpText: string;
  execute(args: string[], ctx: CommandContext): string;
}
