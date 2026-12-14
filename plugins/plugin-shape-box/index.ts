import type { Plugin, PluginContext } from '../../src/core/PluginContext';
import type { ShapeProvider } from '../../src/core/ShapeProvider';
import type { AttributeHandler } from '../../src/core/AttributeHandler';
import type { TreeDecorator } from '../../src/core/TreeDecorator';
import type { Shape } from '../../src/model/Shape';
import type { SvgDocument } from '../../src/model/SvgDocument';
import { BoxShape } from './BoxShape';
import { SvgValue } from '../../src/model/SvgValue';

class BoxShapeProvider implements ShapeProvider {
  readonly type = 'box';

  create(id: string): Shape {
    return new BoxShape(id);
  }

  createFromArgs(id: string, params: string[]): Shape {
    if (params.length < 5 || params.length > 5) {
      throw new Error('usage: create box <id> <x> <y> <w> <h> "<title>"');
    }
    const x = SvgValue.number(params[0], 'x');
    const y = SvgValue.number(params[1], 'y');
    const w = SvgValue.positive(params[2], 'width');
    const h = SvgValue.positive(params[3], 'height');
    const title = params[4];
    return BoxShape.create(id, x, y, w, h, title);
  }
}

class BoxFillHandler implements AttributeHandler {
  readonly name = 'box-fill';

  handles(doc: SvgDocument, shapeId: string, attr: string): boolean {
    if (attr !== 'fill') return false;
    const shape = doc.findById(shapeId);
    return shape instanceof BoxShape;
  }

  apply(doc: SvgDocument, shapeId: string, _attr: string, value: string): void {
    const box = doc.findById(shapeId) as BoxShape;
    const rect = box.rectChild;
    if (!rect) throw new Error(`box ${shapeId} missing rect child`);
    SvgValue.text(value);
    rect.setAttribute('fill', value);
  }
}

class BoxLabelHandler implements AttributeHandler {
  readonly name = 'box-label';

  handles(doc: SvgDocument, shapeId: string, attr: string): boolean {
    if (attr !== 'label') return false;
    const shape = doc.findById(shapeId);
    return shape instanceof BoxShape;
  }

  apply(doc: SvgDocument, shapeId: string, _attr: string, value: string): void {
    const box = doc.findById(shapeId) as BoxShape;
    const label = box.labelChild;
    if (!label) throw new Error(`box ${shapeId} missing label child`);
    label.setAttribute('text', value);
  }
}

class BoxTypeDecorator implements TreeDecorator {
  readonly name = 'box-type-label';

  decorate(shape: Shape | null, _doc: SvgDocument): string {
    if (shape instanceof BoxShape) return '(box)';
    return '';
  }
}

const plugin: Plugin = {
  name: 'plugin-shape-box',
  activate(ctx: PluginContext): void {
    ctx.registry.registerShape(new BoxShapeProvider());
    ctx.registry.registerAttribute(new BoxFillHandler());
    ctx.registry.registerAttribute(new BoxLabelHandler());
    ctx.registry.registerDecorator(new BoxTypeDecorator());
  },
};

export default plugin;
