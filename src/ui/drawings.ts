// Small ink drawings of parts for cards: the blank's outline, bolt holes and any cuts.
import { bounds, circle, type Polygon } from '../game/shapes.ts';
import { cutOutline, type Blank, type Cut } from '../game/parts.ts';

function path(polygon: Polygon): string {
  return `M${polygon.map((p) => `${p.x.toFixed(2)} ${(-p.y).toFixed(2)}`).join('L')}Z`;
}

export function partDrawing(blank: Blank, cuts: Cut[] = [], width = 120, height = 80): string {
  const box = bounds(blank.outline);
  const margin = 6;
  const spanX = box.maxX - box.minX;
  const spanY = box.maxY - box.minY;
  const viewBox = `${(box.minX - margin).toFixed(1)} ${(-box.maxY - margin).toFixed(1)} ${(spanX + margin * 2).toFixed(1)} ${(spanY + margin * 2).toFixed(1)}`;
  const holes = blank.boltHoles.map((hole) => path(circle({ x: hole.x, y: hole.y }, hole.diameter / 2))).join('');
  const cutPaths = cuts.map((cut) => path(cutOutline(cut))).join('');
  // Centre lines through the middle, as on an engineering drawing.
  const cx = (box.minX + box.maxX) / 2;
  const cy = -(box.minY + box.maxY) / 2;
  const reach = margin * 0.7;
  return `<svg viewBox="${viewBox}" width="${width}" height="${height}" class="drawing" aria-hidden="true">
    <path d="M${cx} ${cy - spanY / 2 - reach}V${cy + spanY / 2 + reach}M${box.minX - reach} ${cy}H${box.maxX + reach}" class="drawing-centre"/>
    <path d="${path(blank.outline)}${holes}${cutPaths}" fill-rule="evenodd" class="drawing-part"/>
  </svg>`;
}
