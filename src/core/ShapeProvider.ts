import type { Shape } from '../model/Shape';

export interface ShapeProvider {
  readonly type: string;
  create(id: string): Shape;
  createFromArgs(id: string, params: string[]): Shape;
}
