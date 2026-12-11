// src/screens/Cam/camGridLayout.ts

export type CamGridCell = { x: number; y: number; width: number; height: number };

export type CamGridLayout = {
  width: number;
  height: number;
  cells: CamGridCell[];
};

/** Space around and between the player cards; `label` = height under each square. */
export type CamGridSpacing = { top: number; side: number; bottom: number; gap: number; label?: number };

/**
 * Square player cards, row by row, centred in the area: two columns, or three
 * when that gives bigger squares (many players on a short screen). A last row
 * that is not full is centred too.
 */
export function computeCamSquareLayout(
  count: number,
  width: number,
  height: number,
  spacing: CamGridSpacing,
): CamGridLayout {
  const { top, side, bottom, gap, label = 0 } = spacing;
  const innerW = width - side * 2;
  const innerH = height - top - bottom;
  const fit = (cols: number) => {
    const rows = Math.ceil(count / cols);
    const size = Math.min(
      (innerW - gap * (cols - 1)) / cols,
      (innerH - gap * (rows - 1)) / rows - label,
    );
    return { cols, rows, size: Math.max(0, size) };
  };
  const two = fit(2);
  const three = fit(3);
  const { cols, rows, size } = count > 4 && three.size > two.size ? three : two;

  const cellH = size + label;
  const gridH = rows * cellH + gap * (rows - 1);
  const y0 = top + Math.max(0, (innerH - gridH) / 2);
  const cells: CamGridCell[] = [];
  for (let i = 0; i < count; i++) {
    const row = Math.floor(i / cols);
    const inRow = Math.min(cols, count - row * cols);
    const rowW = inRow * size + gap * (inRow - 1);
    const x0 = side + (innerW - rowW) / 2;
    cells.push({
      x: x0 + (i % cols) * (size + gap),
      y: y0 + row * (cellH + gap),
      width: size,
      height: cellH,
    });
  }
  return { width, height, cells };
}
