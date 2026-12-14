import type { Plugin, PluginContext } from '../../src/core/PluginContext';
import type { TreeDecorator } from '../../src/core/TreeDecorator';
import type { Shape } from '../../src/model/Shape';
import type { SvgDocument } from '../../src/model/SvgDocument';

class ModifiedStarDecorator implements TreeDecorator {
  readonly name = 'modified-star';
  private savedState: Map<string, Record<string, string>> = new Map();
  private hasSaved = false;

  decorate(shape: Shape | null, doc: SvgDocument): string {
    if (!this.hasSaved) return '*';

    if (shape === null) {
      for (const child of doc.children) {
        if (this.isModified(child)) return '*';
      }
      return '';
    }

    return this.isModified(shape) ? '*' : '';
  }

  private isModified(shape: Shape): boolean {
    const savedGeo = this.savedState.get(shape.id);
    if (!savedGeo) return true;

    const currentGeo = shape.saveGeometry();
    for (const key of Object.keys(currentGeo)) {
      if (currentGeo[key] !== savedGeo[key]) return true;
    }
    for (const key of Object.keys(savedGeo)) {
      if (!(key in currentGeo)) return true;
    }

    if (shape.isGroup()) {
      for (const child of shape.children) {
        if (this.isModified(child)) return true;
      }
    }

    return false;
  }

  onDocumentChange(_event: string): void {
    this.savedState.clear();
    this.hasSaved = false;
  }

  onSave(): void {
    this.savedState.clear();
    this.hasSaved = true;
  }

  onSaveCapture(doc: SvgDocument): void {
    this.savedState.clear();
    this.hasSaved = true;
    for (const shape of doc.orderedShapes()) {
      this.savedState.set(shape.id, shape.saveGeometry());
    }
  }
}

const plugin: Plugin = {
  name: 'plugin-tree-star',
  activate(ctx: PluginContext): void {
    ctx.registry.registerDecorator(new ModifiedStarDecorator());
  },
};

export default plugin;
