import { Group } from '../../src/model/Group';
import { Rect } from '../../src/model/Rect';
import { TextShape } from '../../src/model/TextShape';
import { SvgValue } from '../../src/model/SvgValue';

export class BoxShape extends Group {
  static readonly DEFAULT_FILL = '#4a90d9';
  static readonly TEXT_OFFSET_X = 20;
  static readonly TEXT_OFFSET_Y_FROM_BOTTOM = 25;

  constructor(id: string) {
    super(id);
  }

  get type(): string { return 'box'; }

  canUngroup(): boolean { return false; }

  get rectChild(): Rect {
    return this.children.find(c => c.id === `${this.id}-rect`) as Rect;
  }

  get labelChild(): TextShape {
    return this.children.find(c => c.id === `${this.id}-label`) as TextShape;
  }

  static create(id: string, x: number, y: number, w: number, h: number, title: string): BoxShape {
    const box = new BoxShape(id);
    const rect = new Rect(id + '-rect', x, y, w, h, BoxShape.DEFAULT_FILL);
    const text = new TextShape(id + '-label',
      x + BoxShape.TEXT_OFFSET_X,
      y + h - BoxShape.TEXT_OFFSET_Y_FROM_BOTTOM,
      title);
    box.addChild(rect);
    box.addChild(text);
    return box;
  }

  treeLabel(): string {
    return `g#${this.id}`;
  }

  creationSummary(): string {
    return ` (g#${this.id} + rect#${this.id}-rect + text#${this.id}-label)`;
  }

  showDetails(): string {
    const lines: string[] = [];
    lines.push(`box#${this.id}  parent=${this.parentLabel()}`);
    const rect = this.rectChild;
    const label = this.labelChild;
    if (rect) lines.push(`  rect: x=${rect.x} y=${rect.y} w=${rect.width} h=${rect.height} fill=${rect.fill ?? '(unset)'}`);
    if (label) lines.push(`  label: "${label.content}"`);
    lines.push(`  children: ${this.children.map(c => `${c.type}#${c.id}`).join(', ')}`);
    return lines.join('\n');
  }

  toSvgElement(indent: string): string {
    let s = `${indent}<g id="${this.svgId()}" data-kind="box"`;
    s += this.commonSvgAttrs();
    s += '>\n';
    for (const child of this.children) {
      s += child.toSvgElement(indent + '  ') + '\n';
    }
    s += `${indent}</g>`;
    return s;
  }
}
