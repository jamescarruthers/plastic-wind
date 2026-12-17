// Bore cross-sections shared by the body and the printed pipe fittings.

/** Unit cross-section of the bore. "lemon" is pointed at ±z, "drop" at +z only,
 *  with the radius scaled so the area matches a circle of the nominal radius. */
export function boreProfile(shape: 'round' | 'lemon' | 'drop', n: number): { pts: [number, number][]; scale: number } {
  const pts: [number, number][] = [];
  const q = Math.PI / 4;
  for (let i = 0; i < n; i++) {
    const phi = (2 * Math.PI * i) / n;
    let rho = 1;
    const s = Math.sin(phi);
    const top = s > Math.sin(q) + 1e-9;
    const bottom = s < -Math.sin(q) - 1e-9;
    if ((shape === 'lemon' && (top || bottom)) || (shape === 'drop' && top)) {
      const ref = top ? (phi < Math.PI / 2 + 1e-9 ? q : 3 * q) : phi < (3 * Math.PI) / 2 + 1e-9 ? 5 * q : 7 * q;
      rho = 1 / Math.cos(phi - ref);
    }
    pts.push([rho * Math.cos(phi), rho * Math.sin(phi)]);
  }
  const extra = 1 - Math.PI / 4; // cap area per pointed side, × r²
  const caps = shape === 'lemon' ? 2 : shape === 'drop' ? 1 : 0;
  return { pts, scale: 1 / Math.sqrt(1 + (caps * extra) / Math.PI) };
}


/**
 * A round hole that lies level when printed sags at the top. This outline
 * is the round of radius r with a roof that rises at 45° from it and is
 * bridged flat `rise` above it, apex towards +v. A pipe of radius r still
 * fits, and the gap left over it is about what the fit clearance leaves.
 */
export function flatTopOutline(r: number, n: number, rise = 0.3): [number, number][] {
  const pts: [number, number][] = [];
  const q = Math.PI / 4;
  const top = r + rise;
  const corner = Math.atan2(top, r * Math.SQRT2 - top); // where the slope meets the flat
  const angles: number[] = [];
  for (let i = 0; i < n; i++) angles.push((2 * Math.PI * i) / n);
  // Exact vertices at the roof's four corners.
  angles.push(q, corner, Math.PI - corner, Math.PI - q);
  angles.sort((a, b) => a - b);
  let last = -1;
  for (const phi of angles) {
    if (phi - last < 1e-9) continue;
    last = phi;
    const s = Math.sin(phi);
    const c = Math.cos(phi);
    let rho = r;
    if (phi > q && phi < Math.PI - q) rho = Math.min((r * Math.SQRT2) / (Math.abs(c) + s), top / s);
    pts.push([rho * c, rho * s]);
  }
  return pts;
}
