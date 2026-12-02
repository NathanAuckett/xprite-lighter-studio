function subtractRegion(region, covered) {
  const left = Math.max(region.x, covered.x);
  const top = Math.max(region.y, covered.y);
  const right = Math.min(region.x + region.width, covered.x + covered.width);
  const bottom = Math.min(region.y + region.height, covered.y + covered.height);

  if (right <= left || bottom <= top) return [region];

  const uncovered = [];
  if (top > region.y) {
    uncovered.push({ x: region.x, y: region.y, width: region.width, height: top - region.y });
  }
  if (bottom < region.y + region.height) {
    uncovered.push({
      x: region.x,
      y: bottom,
      width: region.width,
      height: region.y + region.height - bottom,
    });
  }
  if (left > region.x) {
    uncovered.push({ x: region.x, y: top, width: left - region.x, height: bottom - top });
  }
  if (right < region.x + region.width) {
    uncovered.push({
      x: right,
      y: top,
      width: region.x + region.width - right,
      height: bottom - top,
    });
  }
  return uncovered;
}

export function getUncoveredRegions(region, coverage) {
  let uncovered = [region];
  for (const covered of coverage) {
    uncovered = uncovered.flatMap((piece) => subtractRegion(piece, covered));
    if (uncovered.length === 0) break;
  }
  return uncovered;
}

export function addCoverageRegion(coverage, region) {
  coverage.push(...getUncoveredRegions(region, coverage));

  let merged = true;
  while (merged) {
    merged = false;
    for (let i = 0; i < coverage.length && !merged; i++) {
      for (let j = i + 1; j < coverage.length; j++) {
        const first = coverage[i];
        const second = coverage[j];
        if (first.y === second.y && first.height === second.height) {
          if (first.x + first.width === second.x || second.x + second.width === first.x) {
            coverage[i] = {
              x: Math.min(first.x, second.x),
              y: first.y,
              width: first.width + second.width,
              height: first.height,
            };
          } else {
            continue;
          }
        } else if (first.x === second.x && first.width === second.width) {
          if (first.y + first.height === second.y || second.y + second.height === first.y) {
            coverage[i] = {
              x: first.x,
              y: Math.min(first.y, second.y),
              width: first.width,
              height: first.height + second.height,
            };
          } else {
            continue;
          }
        } else {
          continue;
        }
        coverage.splice(j, 1);
        merged = true;
        break;
      }
    }
  }

  return coverage;
}
