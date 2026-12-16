import { describe, it, expect, beforeAll } from 'vitest';
import { unzipSync, strFromU8 } from 'fflate';
import { DEFAULT_DESIGN, type Design } from '../src/model/design';
import { applyPreset } from '../src/model/presets';
import { generate } from '../src/pipeline';
import { loadManifold, type ManifoldToplevel } from '../src/geometry/manifold';
import { build3mf } from '../src/export/threemf';
import { buildNotesText } from '../src/report';

let M: ManifoldToplevel;
beforeAll(async () => {
  M = await loadManifold();
});

function variants(): [string, Design][] {
  const base = applyPreset({ ...DEFAULT_DESIGN }, 'chalumeau', 'alto');
  return [
    ['halves, round bore', base],
    ['one piece standing, cut with joints', { ...base, split: 'none', bedZ: 150 }],
    ['folded slab, teardrop', { ...applyPreset({ ...DEFAULT_DESIGN }, 'crumhorn', 'bass'), bodyStyle: 'slab', boreShape: 'teardrop' }],
    ['folded web, one piece', { ...applyPreset({ ...DEFAULT_DESIGN }, 'rackett', 'tenor'), bodyStyle: 'web', split: 'none', segment: false }],
    ['membrane, pipe nozzle, auto pipe', { ...base, exciter: 'membrane', membraneNozzle: 'pipe', pipeLengthMode: 'auto' }],
    ['double reed straw with wind cap', { ...base, exciter: 'double-reed', doubleReedSeat: 'straw', windcap: true }],
    ['oboe reed, conical, spigot body fit', { ...applyPreset({ ...DEFAULT_DESIGN }, 'oboe', 'oboe'), pipeLengthMode: 'fixed', pipeLength: 60, bodyFit: 'spigot', boreDiameter: 8 }],
    ['adapter for shop mouthpiece', { ...base, singleReedMode: 'adapter' }],
    ['blocks, folded halves', { ...applyPreset({ ...DEFAULT_DESIGN }, 'crumhorn', 'bass'), bodyStyle: 'blocks' }],
    ['rounded blocks, dulcian with bell turned up', { ...applyPreset({ ...DEFAULT_DESIGN }, 'dulcian', 'alto'), bodyStyle: 'rounded' }],
    ['blocks, straight with pipe and spigot fit', { ...base, bodyStyle: 'blocks', pipeLengthMode: 'fixed', pipeLength: 120, bodyFit: 'spigot', matchPipeBore: false, boreDiameter: 10 }],
    ['loops behind, halves, tube', { ...applyPreset({ ...DEFAULT_DESIGN }, 'rackett', 'tenor'), loopDirection: 'back' }],
    ['loops behind, halves, rounded blocks, bell turned up', { ...applyPreset({ ...DEFAULT_DESIGN }, 'dulcian', 'alto'), loopDirection: 'back', bodyStyle: 'rounded' }],
    ['membrane facing forwards, with pipe', { ...base, exciter: 'membrane', membraneFacing: 'front', pipeLengthMode: 'auto' }],
    ['membrane facing forwards, no pipe, loops behind', { ...applyPreset({ ...DEFAULT_DESIGN }, 'rackett', 'tenor'), exciter: 'membrane', membraneFacing: 'front', loopDirection: 'back', blowTube: 'flat' }],
    ['custom list, no thumb hole', { ...base, rangeMode: 'list', noteList: 'D4 E4 F#4 G4 A4 B4 C#5', thumbHole: false }],
  ];
}

describe('3MF export', () => {
  it.each(variants())('%s', async (_label, d) => {
    const g = await generate(M, d);
    const parts = g.build!.print;
    expect(parts.length).toBeGreaterThan(0);
    // Every part must come back as a valid closed manifold.
    for (const p of parts) {
      const mesh = new M.Mesh({ numProp: 3, vertProperties: p.positions, triVerts: p.indices });
      const m = new M.Manifold(mesh);
      expect(m.status()).toBe('NoError');
      expect(m.volume()).toBeGreaterThan(1);
      // Rests on the bed.
      expect(Math.abs(m.boundingBox().min[2])).toBeLessThan(1e-3);
      // No slivers: every connected piece has real volume.
      const pieces = m.decompose();
      for (const c of pieces) expect(c.volume(), `${p.name} has a sliver`).toBeGreaterThan(1);
      pieces.forEach((c) => c.delete());
      m.delete();
    }
    const zip = unzipSync(build3mf(parts, 'Test', buildNotesText(g)));
    expect(Object.keys(zip).sort()).toEqual(['3D/3dmodel.model', 'Metadata/build-notes.txt', '[Content_Types].xml', '_rels/.rels']);
    const xml = strFromU8(zip['3D/3dmodel.model']);
    expect(xml).toContain('unit="millimeter"');
    expect((xml.match(/<object /g) ?? []).length).toBe(parts.length);
    expect((xml.match(/<item /g) ?? []).length).toBe(parts.length);
    expect(xml).not.toMatch(/NaN|Infinity/);
  });
});

describe('air path is open', () => {
  const P = (fam: string, v: string, patch: Partial<Design>): Design => ({ ...applyPreset({ ...DEFAULT_DESIGN }, fam, v), ...patch }) as Design;
  const one = { split: 'none', segment: false } as const;
  const cases: [string, Design][] = [
    ['straight cylinder, one piece', P('chalumeau', 'alto', one)],
    ['straight, halves, rounded blocks', P('chalumeau', 'alto', { bodyStyle: 'rounded' })],
    ['straight, flat slab', P('chalumeau', 'alto', { ...one, bodyStyle: 'slab' })],
    ['rackett, loops and legs, tube', P('rackett', 'tenor', one)],
    ['rackett, web', P('rackett', 'tenor', { ...one, bodyStyle: 'web' })],
    ['rackett, slab', P('rackett', 'tenor', { ...one, bodyStyle: 'slab' })],
    ['rackett, square blocks', P('rackett', 'tenor', { ...one, bodyStyle: 'blocks' })],
    ['dulcian, bell turned up, tube', P('dulcian', 'alto', one)],
    ['dulcian, bell turned up, slab', P('dulcian', 'alto', { ...one, bodyStyle: 'slab' })],
    ['bass clarinet, rounded blocks', P('clarinet', 'bass', { ...one, bodyStyle: 'rounded' })],
    ['bass oboe, tube', P('oboe', 'bass', one)],
    ['loops behind, rackett, tube', P('rackett', 'tenor', { ...one, loopDirection: 'back' })],
    ['loops behind, bass clarinet, tube', P('clarinet', 'bass', { ...one, loopDirection: 'back' })],
    ['loops behind, great bass crumhorn, slab', P('crumhorn', 'greatbass', { ...one, loopDirection: 'back', bodyStyle: 'slab' })],
    ['loops behind, tenor sax, square blocks', P('saxophone', 'tenor', { ...one, loopDirection: 'back', bodyStyle: 'blocks' })],
    ['loops behind, bass dulcian, web', P('dulcian', 'bass', { ...one, loopDirection: 'back', bodyStyle: 'web' })],
    ['loops behind, bass dulcian, rounded blocks', P('dulcian', 'bass', { ...one, loopDirection: 'back', bodyStyle: 'rounded' })],
    ['loops behind, alto dulcian, halves', P('dulcian', 'alto', { loopDirection: 'back' })],
    ['alternating loops, rackett, tube', P('rackett', 'tenor', { ...one, alternateLoops: true })],
    ['alternating loops, rackett, halves', P('rackett', 'tenor', { alternateLoops: true })],
    ['alternating loops starting left, rackett, tube', P('rackett', 'tenor', { ...one, alternateLoops: true, meanderSide: 'left' })],
    ['alternating loops, bass dulcian, rounded blocks, bell turned up', P('dulcian', 'bass', { ...one, alternateLoops: true, bodyStyle: 'rounded' })],
    ['alternating loops, bass clarinet, slab', P('clarinet', 'bass', { ...one, alternateLoops: true, bodyStyle: 'slab' })],
    ['alternating loops, great bass crumhorn, web', P('crumhorn', 'greatbass', { ...one, alternateLoops: true, bodyStyle: 'web' })],
    ['alternating loops with joining pipe, rackett, square blocks', P('rackett', 'tenor', { ...one, alternateLoops: true, midPipe: true, bodyStyle: 'blocks' })],
    ['two columns, rackett, tube', P('rackett', 'tenor', { ...one, holeColumns: true })],
    ['two columns, bass rackett, rounded blocks', P('rackett', 'bass', { ...one, holeColumns: true, bodyStyle: 'rounded' })],
    ['two columns lined up, bass rackett, halves', P('rackett', 'bass', { holeColumns: true, rangeMode: 'list', noteList: 'C2 D2 E2 F2 G2 D3 E3 F3 G3' })],
    ['two columns, bass dulcian, bell turned up, slab', P('dulcian', 'bass', { ...one, holeColumns: true, bodyStyle: 'slab' })],
    ['joining pipe, rackett, halves', P('rackett', 'tenor', { midPipe: true })],
    ['joining pipe, rackett, square blocks', P('rackett', 'tenor', { ...one, midPipe: true, bodyStyle: 'blocks' })],
    ['joining pipe, rackett, rounded blocks, loops behind', P('rackett', 'tenor', { ...one, midPipe: true, bodyStyle: 'rounded', loopDirection: 'back' })],
    ['joining pipe, bass dulcian, slab, loops behind', P('dulcian', 'bass', { ...one, midPipe: true, bodyStyle: 'slab', loopDirection: 'back' })],
  ];
  it.each(cases)('%s', async (_l, d) => {
    const g = await generate(M, d, { verify: true });
    const v = g.build!.verify!;
    expect(v.bellOpen, 'bell open').toBe(true);
    expect(v.strayOpenings, 'bore breaks through the wall').toBe(0);
    for (const h of v.holes) {
      expect(h.reachesBore, `hole ${h.number} reaches the bore`).toBe(true);
      expect(h.breaksOut, `hole ${h.number} breaks out of the body`).toBe(true);
    }
    // One-piece bodies come out as one solid each; with a joining pipe there
    // are two, the upper block and the finger block.
    if (d.split === 'none') {
      const bodies = g.build!.print.filter((p) => p.role === 'body');
      expect(bodies.map((b) => b.name)).toEqual(g.res.joint ? ['Upper block', 'Finger block'].filter((n) => bodies.some((b) => b.name === n)) : ['Body']);
      if (g.res.joint) expect(bodies.length).toBe(2);
      for (const body of bodies) {
        const m = new M.Manifold(new M.Mesh({ numProp: 3, vertProperties: body.positions, triVerts: body.indices }));
        const parts = m.decompose();
        expect(parts.length).toBe(1);
        parts.forEach((c) => c.delete());
        m.delete();
      }
    }
    // Every note still tunes with a joining pipe in the bore (cylindrical bores).
    if (g.res.joint && d.boreType === 'cylindrical') for (const n of g.sol.notes) expect(Math.abs(n.cents)).toBeLessThan(2);
  });
});

describe('pipe run with printed U-bends', () => {
  const P = (fam: string, v: string, patch: Partial<Design>): Design => ({ ...applyPreset({ ...DEFAULT_DESIGN }, fam, v), ...patch }) as Design;

  const one = { split: 'none', segment: false } as const;
  it.each([
    ['bass clarinet, 2 bends, 22 mm copper, round tube', P('clarinet', 'bass', { ...one, pipeLengthMode: 'auto', pipeBends: 2 })],
    ['great bass crumhorn, 3 bends, overflow pipe, round tube', P('crumhorn', 'greatbass', { ...one, pipeLengthMode: 'auto', pipeBends: 3 })],
    ['bass clarinet, 1 bend, slab', P('clarinet', 'bass', { ...one, pipeLengthMode: 'auto', pipeBends: 1, bodyStyle: 'slab' })],
    ['bass clarinet, 1 bend, square blocks', P('clarinet', 'bass', { ...one, pipeLengthMode: 'auto', pipeBends: 1, bodyStyle: 'blocks' })],
    ['bass clarinet, 1 bend, rounded blocks', P('clarinet', 'bass', { ...one, pipeLengthMode: 'auto', pipeBends: 1, bodyStyle: 'rounded' })],
    ['bass clarinet, 1 bend, round section, one piece standing', P('clarinet', 'bass', { ...one, path: 'straight', pipeLengthMode: 'auto', pipeBends: 1 })],
  ])('%s', async (_l, d) => {
    const g = await generate(M, d, { verify: true });
    const run = g.res.pipeRun!;
    expect(run.bends).toBe(d.pipeBends);
    // Pieces plus the bore inside the bends add up to the solved pipe.
    expect(run.pieces * run.pieceLength + run.bends * g.res.pipeBend!.uLen).toBeCloseTo(g.sol.pipeLength, 6);
    expect(run.pieceLength).toBeGreaterThanOrEqual(g.res.pipeBend!.minPiece);
    // Still in tune: the bends are bore of the pipe's own size.
    for (const n of g.sol.notes) expect(Math.abs(n.cents)).toBeLessThan(2);
    // Each fitting is one solid with one path through it (genus 1).
    const fittings = g.build!.print.filter((p) => p.name.startsWith('Pipe U-bend'));
    expect(fittings.length).toBe(run.bends);
    for (const f of fittings) {
      const m = new M.Manifold(new M.Mesh({ numProp: 3, vertProperties: f.positions, triVerts: f.indices }));
      expect(m.decompose().length).toBe(1);
      expect(m.genus()).toBe(1);
      m.delete();
    }
    expect(g.build!.verify!.bellOpen).toBe(true);
  });

  it('splits each bend into glued halves when the body is printed in halves', async () => {
    const g = await generate(M, P('clarinet', 'bass', { pipeLengthMode: 'auto', pipeBends: 2 }));
    const halves = g.build!.print.filter((p) => p.name.startsWith('Pipe U-bend'));
    expect(halves.map((h) => h.name)).toEqual([
      'Pipe U-bend 1/2 front half',
      'Pipe U-bend 1/2 back half',
      'Pipe U-bend 2/2 front half',
      'Pipe U-bend 2/2 back half',
    ]);
    // Each half sits on its cut face.
    for (const h of halves) {
      let minZ = Infinity;
      for (let i = 2; i < h.positions.length; i += 3) minZ = Math.min(minZ, h.positions[i]);
      expect(Math.abs(minZ)).toBeLessThan(1e-3);
    }
  });

  // Push a length of pipe into each socket, down to its bottom. If the
  // joints seal, the fitting and pipes together make one tube: one way
  // through. Any other way out past a pipe adds to the count.
  it.each([
    ['one piece, 22 mm copper, round tube', P('clarinet', 'bass', { ...one, pipeLengthMode: 'auto', pipeBends: 1 })],
    ['one piece, overflow pipe', P('crumhorn', 'greatbass', { ...one, pipeLengthMode: 'auto', pipeBends: 1 })],
    ['one piece, rounded blocks', P('clarinet', 'bass', { ...one, pipeLengthMode: 'auto', pipeBends: 1, bodyStyle: 'rounded' })],
    ['halves, 22 mm copper', P('clarinet', 'bass', { pipeLengthMode: 'auto', pipeBends: 1 })],
    ['halves, slab', P('clarinet', 'bass', { pipeLengthMode: 'auto', pipeBends: 1, bodyStyle: 'slab' })],
    ['halves, pointed bore', P('clarinet', 'bass', { pipeLengthMode: 'auto', pipeBends: 1, boreShape: 'teardrop' })],
  ])('sockets seal round the pipe: %s', async (_l, d) => {
    const g = await generate(null, d);
    const kept: { delete(): void }[] = [];
    const keep = <T extends { delete(): void }>(m: T) => (kept.push(m), m);
    const { buildUBend } = await import('../src/geometry/ubend');
    const ub = buildUBend(M, g.res, keep);
    const b = g.res.pipeBend!;
    const { od, id_ } = g.res.pipe;
    const depth = d.socketDepth;
    const pipeAt = (x: number) => {
      const len = depth + 10;
      const tube = keep(keep(M.Manifold.cylinder(len, od / 2, od / 2, 96)).subtract(keep(keep(M.Manifold.cylinder(len + 2, id_ / 2, id_ / 2, 96)).translate([0, 0, -1]))));
      // Built along +z; turn it to run from the socket bottom down to
      // y = -len. Solids that only touch stay separate, so the pipe end
      // presses 0.02 mm into the seat.
      return keep(keep(tube.rotate([90, 0, 0])).translate([x, 0.02, 0]));
    };
    // The fitting alone is one solid with one way through.
    expect(ub.decompose().length).toBe(1);
    expect(ub.genus()).toBe(1);
    const pipes = [pipeAt(0), pipeAt(2 * b.R)];
    // The pipes go in without cutting into the fitting, and each rests on
    // a seat that runs all the way round its end.
    const endArea = (Math.PI * (od * od - id_ * id_)) / 4;
    for (const q of pipes) {
      const bite = keep(ub.intersect(q)).volume();
      expect(bite).toBeLessThan(0.02 * endArea * 1.05);
      expect(bite).toBeGreaterThan(0.02 * endArea * 0.9);
    }
    const joined = keep(M.Manifold.union([ub, ...pipes]));
    expect(joined.decompose().length).toBe(1);
    expect(joined.genus()).toBe(1);
    kept.forEach((m) => m.delete());
  });

  it('drops bends that leave pieces too short to reach both sockets', async () => {
    const g = await generate(null, P('clarinet', 'bb', { pipeLengthMode: 'auto', pipeBends: 6 }));
    const run = g.res.pipeRun!;
    expect(run.bends).toBeLessThan(6);
    expect(run.pieceLength).toBeGreaterThanOrEqual(g.res.pipeBend!.minPiece);
    expect(g.warnings.some((w) => /only has room for/.test(w))).toBe(true);
    for (const n of g.sol.notes) expect(Math.abs(n.cents)).toBeLessThan(2);
  });
});

describe('edge chamfer on flat bodies', () => {
  const P = (style: string, chamfer: number): Design =>
    ({ ...applyPreset({ ...DEFAULT_DESIGN }, 'rackett', 'tenor'), bodyStyle: style, edgeChamfer: chamfer, split: 'none', segment: false }) as Design;

  it.each(['slab', 'blocks', 'rounded'])('%s: bevels the edges and keeps the air path open', async (style) => {
    const plain = await generate(M, P(style, 0));
    const bevelled = await generate(M, P(style, 2), { verify: true });
    const vol = (g: typeof plain) => g.build!.print.filter((p) => p.role === 'body').reduce((a, p) => a + p.volume, 0);
    const size = (g: typeof plain) => g.build!.print.find((p) => p.role === 'body')!.size;
    // Same overall size; material taken off the edges.
    expect(size(bevelled)[2]).toBeCloseTo(size(plain)[2], 3);
    expect(vol(bevelled)).toBeLessThan(vol(plain) * 0.99);
    const v = bevelled.build!.verify!;
    expect(v.bellOpen).toBe(true);
    expect(v.strayOpenings).toBe(0);
    for (const h of v.holes) expect(h.reachesBore && h.breaksOut).toBe(true);
  });

  it('limits a chamfer deeper than the wall allows, with a warning', async () => {
    const g = await generate(null, P('slab', 10));
    expect(g.res.chamfer).toBeCloseTo(DEFAULT_DESIGN.wall - 0.5, 6);
    expect(g.warnings.some((w) => /edge chamfer is limited/.test(w))).toBe(true);
  });
});

describe('membrane blow tube', () => {
  const base = applyPreset({ ...DEFAULT_DESIGN }, 'chalumeau', 'alto');
  const mouthpiece = async (d: Design) => {
    const g = await generate(M, d);
    const kept: { delete(): void }[] = [];
    const keep = <T extends { delete(): void }>(m: T) => (kept.push(m), m);
    const { buildMouthpiece } = await import('../src/geometry/mouthpiece');
    const mp = buildMouthpiece(M, g.res, keep);
    const body = mp.parts.find((p) => p.role === 'mouthpiece')!;
    const ring = mp.parts.find((p) => p.name === 'Membrane clamp ring')!;
    const out = {
      pieces: body.m.decompose().length,
      genus: body.m.genus(),
      // The clamp ring where it sits when fitted.
      clash: keep(body.m.intersect(ring.preview ?? keep(ring.m.translate([0, 0, ring.previewZ - body.previewZ])))).volume(),
      bottom: body.m.boundingBox().min[2],
      front: body.m.boundingBox().min[1],
      printed: (body.printAs ?? []).map((h) => {
        // Faces that overhang by more than about 49° and are not on the
        // bed, split into level ones (bridges) and sloping ones.
        const mesh = h.m.getMesh();
        const P = mesh.vertProperties;
        const T = mesh.triVerts;
        const n = mesh.numProp;
        let sloping = 0;
        let level = 0;
        for (let i = 0; i < T.length; i += 3) {
          const [a, b, c] = [T[i] * n, T[i + 1] * n, T[i + 2] * n];
          const u = [P[b] - P[a], P[b + 1] - P[a + 1], P[b + 2] - P[a + 2]];
          const v = [P[c] - P[a], P[c + 1] - P[a + 1], P[c + 2] - P[a + 2]];
          const cr = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
          const len = Math.hypot(cr[0], cr[1], cr[2]);
          if (len < 1e-12) continue;
          const nz = cr[2] / len;
          const z = (P[a + 2] + P[b + 2] + P[c + 2]) / 3;
          if (z < 0.05 || nz > -0.75) continue;
          if (nz < -0.999) level += len / 2;
          else sloping += len / 2;
        }
        const bb = h.m.boundingBox();
        return { bottom: bb.min[2], top: bb.max[2], pieces: h.m.decompose().length, sloping, level };
      }),
      stub: mp.parts.find((p) => p.name === 'Mouthpiece joining tube'),
      pipeTopZ: mp.pipeTopZ,
      mb: g.res.mouthpiece.membrane!,
      head: g.res.spec.head.find((h) => h.label === 'Nozzle')?.L,
      // Highest point inside the chamber's rim, facing up: the nozzle tip.
      nozzleTop: (() => {
        const mb = g.res.mouthpiece.membrane!;
        const r = mb.innerR - 0.5;
        const inner = keep(body.m.intersect(keep(keep(M.Manifold.cylinder(60, r, r, 48)).translate([0, 0, mb.zFloor + mb.base + 1]))));
        return inner.isEmpty() ? -Infinity : inner.boundingBox().max[2];
      })(),
    };
    kept.forEach((m) => m.delete());
    return out;
  };
  for (const nozzle of ['printed', 'pipe'] as const) {
    it(`flat tube, ${nozzle} nozzle: one solid, same air paths, clears the clamp ring`, async () => {
      const d: Design = { ...base, exciter: 'membrane', membraneNozzle: nozzle, pipeLengthMode: 'auto' };
      const angled = await mouthpiece({ ...d, blowTube: 'angled' });
      const flat = await mouthpiece({ ...d, blowTube: 'flat' });
      expect(flat.pieces).toBe(1);
      // Same through-paths: the blow tube into the chamber, and the nozzle
      // (or pipe sleeve) out of it.
      expect(flat.genus).toBe(2);
      expect(flat.clash).toBeLessThan(0.01);
      // Still stands on its outlet.
      expect(Math.abs(flat.bottom - angled.bottom)).toBeLessThan(1e-6);
    });
  }

  it('facing up, printed nozzle: stands in the chamber, proud of the rim, and the model uses its length', async () => {
    const r = await mouthpiece({ ...base, exciter: 'membrane', membraneNozzle: 'printed', pipeLengthMode: 'auto' });
    const zRim = r.mb.zFloor + r.mb.base + r.mb.chamberDepth;
    expect(r.nozzleTop).toBeCloseTo(zRim + r.mb.protrusion, 3);
    expect(r.head).toBeCloseTo(r.mb.nozzleLength, 6);
    // Outlet socket floor to nozzle tip.
    expect(r.mb.nozzleLength).toBeCloseTo(zRim + r.mb.protrusion - g0(r.mb), 6);
  });
  const g0 = (mb: { z0: number }) => mb.z0 - 2; // the pipe ends 2 mm below the top of the socket section
  for (const [label, patch] of [
    ['with pipe, angled tube', { pipeLengthMode: 'auto', blowTube: 'angled' }],
    ['with pipe, flat tube', { pipeLengthMode: 'auto', blowTube: 'flat' }],
    ['no pipe, angled tube', { pipeLengthMode: 'none', blowTube: 'angled' }],
  ] as [string, Partial<Design>][]) {
    it(`facing forwards, ${label}: one piece, printed rim up without supports`, async () => {
      const r = await mouthpiece({ ...base, exciter: 'membrane', membraneFacing: 'front', ...patch } as Design);
      expect(r.mb.facing).toBe('front');
      expect(r.pieces).toBe(1);
      expect(r.genus).toBe(2);
      expect(r.clash).toBeLessThan(0.01);
      expect(r.bottom).toBeCloseTo(0, 6);
      // The nozzle tip is the front of the mouthpiece.
      expect(r.front).toBeCloseTo(r.mb.yRim - r.mb.protrusion, 3);
      // The tuning model uses the bore as built.
      expect(r.head).toBeCloseTo(r.mb.nozzleLength, 6);
      // One printed piece, on its back, with the nozzle tip as its top.
      expect(r.printed.length).toBe(1);
      const p = r.printed[0];
      expect(p.pieces).toBe(1);
      expect(p.bottom).toBeCloseTo(0, 6);
      // Nothing slopes out by more than 45° above the bed.
      expect(p.sloping).toBeLessThan(1);
      // With no pipe, a printed tube joins the sockets.
      if (patch.pipeLengthMode === 'none') {
        expect(r.stub).toBeDefined();
        expect(r.mb.stub!.span).toBeCloseTo(2 * base.socketDepth, 6);
        expect(r.pipeTopZ).toBeCloseTo(-base.socketDepth, 6);
      } else {
        expect(r.stub).toBeUndefined();
      }
    });
  }
});
