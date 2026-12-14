import { Command } from './Command';
import type { AttributeHandler } from '../core/AttributeHandler';
import type { SvgDocument } from '../model/SvgDocument';

export class AttributeSetCommand implements Command {
  private doc: SvgDocument;
  private handler: AttributeHandler;
  private shapeId: string;
  private attr: string;
  private value: string;
  private snapshot: Map<string, Record<string, string>> = new Map();

  constructor(doc: SvgDocument, handler: AttributeHandler, shapeId: string, attr: string, value: string) {
    this.doc = doc;
    this.handler = handler;
    this.shapeId = shapeId;
    this.attr = attr;
    this.value = value;
  }

  execute(): string {
    this.snapshot = this.captureSnapshot();
    try {
      this.handler.apply(this.doc, this.shapeId, this.attr, this.value);
      return `${this.shapeId} updated: ${this.attr}=${this.value}`;
    } catch (error) {
      this.restoreSnapshot();
      throw error;
    }
  }

  undo(): string {
    this.restoreSnapshot();
    return `${this.shapeId} updated: ${this.attr} reverted`;
  }

  private captureSnapshot(): Map<string, Record<string, string>> {
    const snap = new Map<string, Record<string, string>>();
    const shape = this.doc.findById(this.shapeId);
    if (shape) {
      snap.set(shape.id, shape.saveGeometry());
      if (shape.isGroup()) {
        for (const child of shape.allDescendants()) {
          snap.set(child.id, child.saveGeometry());
        }
      }
    }
    return snap;
  }

  private restoreSnapshot(): void {
    for (const [id, geo] of this.snapshot) {
      const shape = this.doc.findById(id);
      if (shape) shape.restoreGeometry(geo);
    }
  }
}
