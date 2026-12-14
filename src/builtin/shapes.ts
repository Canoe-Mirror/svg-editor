import type { ShapeProvider } from '../core/ShapeProvider';
import type { PluginRegistry } from '../core/PluginRegistry';
import { Shape } from '../model/Shape';
import { Rect } from '../model/Rect';
import { Circle } from '../model/Circle';
import { Ellipse } from '../model/Ellipse';
import { Line } from '../model/Line';
import { TextShape } from '../model/TextShape';
import { Group } from '../model/Group';

function createFromArgs(shape: Shape, type: string, params: string[]): Shape {
  const { required, optional } = shape.creationAttributes();
  if (params.length < required.length || params.length > required.length + optional.length) {
    const syntax = [...required.map(n => `<${n}>`), ...optional.map(n => `[${n}]`)];
    throw new Error(`usage: create ${type} <id> ${syntax.join(' ')}`.trim());
  }
  const attributes = [...required, ...optional];
  params.forEach((value, index) => shape.setAttribute(attributes[index], value));
  return shape;
}

class RectProvider implements ShapeProvider {
  readonly type = 'rect';
  create(id: string): Shape { return new Rect(id, 0, 0, 0, 0); }
  createFromArgs(id: string, params: string[]): Shape {
    return createFromArgs(this.create(id), this.type, params);
  }
}

class CircleProvider implements ShapeProvider {
  readonly type = 'circle';
  create(id: string): Shape { return new Circle(id, 0, 0, 0); }
  createFromArgs(id: string, params: string[]): Shape {
    return createFromArgs(this.create(id), this.type, params);
  }
}

class EllipseProvider implements ShapeProvider {
  readonly type = 'ellipse';
  create(id: string): Shape { return new Ellipse(id, 0, 0, 0, 0); }
  createFromArgs(id: string, params: string[]): Shape {
    return createFromArgs(this.create(id), this.type, params);
  }
}

class LineProvider implements ShapeProvider {
  readonly type = 'line';
  create(id: string): Shape { return new Line(id, 0, 0, 0, 0); }
  createFromArgs(id: string, params: string[]): Shape {
    return createFromArgs(this.create(id), this.type, params);
  }
}

class TextProvider implements ShapeProvider {
  readonly type = 'text';
  create(id: string): Shape { return new TextShape(id, 0, 0, ''); }
  createFromArgs(id: string, params: string[]): Shape {
    return createFromArgs(this.create(id), this.type, params);
  }
}

class GroupProvider implements ShapeProvider {
  readonly type = 'g';
  create(id: string): Shape { return new Group(id); }
  createFromArgs(id: string, params: string[]): Shape {
    return createFromArgs(this.create(id), this.type, params);
  }
}

export function registerBuiltinShapes(registry: PluginRegistry): void {
  registry.registerShape(new RectProvider());
  registry.registerShape(new CircleProvider());
  registry.registerShape(new EllipseProvider());
  registry.registerShape(new LineProvider());
  registry.registerShape(new TextProvider());
  registry.registerShape(new GroupProvider());
}
