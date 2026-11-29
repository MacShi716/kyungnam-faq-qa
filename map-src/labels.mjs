/** Screen-space label placement. No Three.js, no DOM. */

export function measureLabel(text) {
  let w = 18;
  const value = String(text || "");
  for (const ch of value) {
    w += ch.codePointAt(0) > 0xff ? 12.5 : 7;
  }
  return { w: Math.min(300, Math.ceil(w)), h: 26 };
}

function overlaps(a, b, pad) {
  return !(a.x + a.w + pad <= b.x || b.x + b.w + pad <= a.x || a.y + a.h + pad <= b.y || b.y + b.h + pad <= a.y);
}

function inside(box, bounds) {
  return box.x >= bounds.left
    && box.y >= bounds.top
    && box.x + box.w <= bounds.right
    && box.y + box.h <= bounds.bottom;
}

function anchorInside(x, y, bounds) {
  return x >= bounds.left && x <= bounds.right && y >= bounds.top && y <= bounds.bottom;
}

/**
 * Greedy priority placement.
 * items: { id, priority, x, y, w, h, text, red }
 * x/y is the roof anchor. The pill sits above it.
 *
 * The stem/dot always points at (anchorX, anchorY). When a pill would overflow
 * the viewport horizontally its rectangle is shifted under the anchor instead
 * of the anchor being slid into the box, so the pin never leaves the building.
 * Anchors outside the layout bounds are hidden even at priority 1.
 * Priority 1 stays visible when its anchor is on-screen, even on a collision.
 * Lower priorities are dropped on overlap, obstacle, or visual overflow.
 */
export function layoutLabelBoxes(items, bounds, obstacles) {
  const sorted = [...items].sort((a, b) => a.priority - b.priority || a.y - b.y || String(a.id).localeCompare(String(b.id)));
  const placed = [];
  const visible = [];
  const blocks = obstacles || [];
  const maxWidth = Math.max(0, bounds.right - bounds.left);
  for (const item of sorted) {
    const anchorX = item.x;
    const anchorY = item.y;
    if (!anchorInside(anchorX, anchorY, bounds)) continue;
    const forced = item.priority <= 1;
    const w = Math.min(item.w, maxWidth);
    if (w <= 0) continue;
    const h = item.h;
    // Keep the pill above the pin. Never slide the pin vertically.
    const y = anchorY - h - 8;
    // Shift only the pill rectangle. The anchor must stay between its edges:
    // x in [anchorX - w, anchorX] and x in [bounds.left, bounds.right - w].
    const lowX = Math.max(bounds.left, anchorX - w);
    const highX = Math.min(bounds.right - w, anchorX);
    const x = Math.max(lowX, Math.min(anchorX - w / 2, highX));
    const stemX = anchorX - x;
    const box = {
      id: item.id,
      priority: item.priority,
      text: item.text,
      red: !!item.red,
      x,
      y,
      w,
      h,
      anchorX,
      anchorY,
      stemX,
    };
    if (!forced && !inside(box, bounds)) continue;
    const hit = placed.some((other) => overlaps(box, other, 4));
    const blocked = blocks.some((other) => other && other.w > 1 && other.h > 1 && overlaps(box, other, 2));
    if ((hit || blocked) && !forced) continue;
    placed.push(box);
    visible.push(box);
  }
  return visible;
}
