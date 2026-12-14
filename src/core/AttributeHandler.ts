import type { SvgDocument } from '../model/SvgDocument';

export interface AttributeHandler {
  readonly name: string;
  handles(doc: SvgDocument, shapeId: string, attr: string): boolean;
  apply(doc: SvgDocument, shapeId: string, attr: string, value: string): void;
}
