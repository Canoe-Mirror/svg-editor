import type { Shape } from '../model/Shape';
import type { SvgDocument } from '../model/SvgDocument';

export interface TreeDecorator {
  readonly name: string;
  decorate(shape: Shape | null, doc: SvgDocument): string;
}
