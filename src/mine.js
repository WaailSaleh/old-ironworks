// Fittings under the lake. The workshop batches the fixed pieces by finish.
// The case, papers and wrapping change with discoveries on this trip.
const ink = "#23273d", steel = "#465977", tin = "#91aebe", brass = "#edaf58", oak = "#955639";
const light = "+#ffeec0", blue = "+#8ff6fa", cloth = "#ca5140";

export function mineWorks({ beam, group, moving, seen, yOf, cellAt }) {
  function stamp(g, x, y, z) {
    for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 4;
      beam(g, x + .105 * Math.sin(a), y + .105 * Math.cos(a), z, .087, .034, .025, ink, -a);
    }
    for (const a of [0, Math.PI / 2]) beam(g, x, y, z, .035, .21, .024, ink, a);
  }

  function caseBody(g) {
    beam(g, 0, .33, 0, .93, .64, .52, ink);
    beam(g, 0, .34, 0, .84, .52, .55, steel);
    for (const x of [-.35, .35]) beam(g, x, .33, 0, .09, .66, .56, tin);
    beam(g, 0, .4, 0, .95, .09, .57, blue);
    for (const z of [-.3, .3]) {
      beam(g, 0, .4, z, .24, .26, .055, ink);
      beam(g, 0, .4, z * 1.1, .14, .16, .044, brass);
    }
    for (const x of [-.17, .17]) beam(g, x, .72, 0, .065, .16, .11, ink);
    beam(g, 0, .81, 0, .4, .075, .11, brass);
  }

  return {
    studTrail(g, p) {
      // Half-cell spacing. Pair the last stud on the home side of every bend.
      function stud(x, z) {
        const y = yOf(cellAt(Math.floor(x), Math.floor(z)).height);
        beam(g, x - p.x, y - p.y + .155, z - p.z, .16, .05, .17, light);
      }
      p.cells.slice(1).forEach(([c, r], i) => {
        const [a, b] = p.cells[i], d = Math.hypot(c - a, r - b), dx = (c - a) / d, dz = (r - b) / d;
        for (let s = 0; s < d; s += .5) stud(a + .5 + dx * s, b + .5 + dz * s);
        if (i < p.cells.length - 2) stud(c + .5 - dx * .5 - dz * .25, r + .5 - dz * .5 + dx * .25);
      });
    },
    saltSpire(g, p) {
      const tilt = Math.sin(p.x + p.z) * .15;
      for (let i = -2; i <= 2; i++) {
        const h = 1.37 - Math.abs(i) * .36 + .19 * Math.sin(i + p.x), a = tilt - i * .19;
        const x = i * .24 - Math.sin(a) * h / 2, z = (i % 2) * .17;
        beam(g, x, h / 2, z, .22, h, .28, i % 2 ? "#71a4b6" : "#9cd6dc", a);
        beam(g, x - Math.sin(a) * h * .46, h * .96, z, .19, .11, .25, "#e3ffff", a);
      }
    },
    minePad(g, p) {
      const colour = p.type === "bubble" ? blue : light;
      beam(g, 0, .022, 0, .94, .035, .94, ink);
      if (p.type === "bubble") {
        for (let i = 0; i < 12; i++) {
          const a = i * Math.PI / 6;
          beam(g, Math.cos(a) * .32, .05, Math.sin(a) * .32, .075, .021, .175, colour).rotation.y = -a;
        }
        beam(g, -.1, .054, -.1, .1, .024, .1, light);
      } else if (p.type === "wire") {
        for (const s of [-1, 1]) for (const z of [-.16, .16]) beam(g, s * .16, .05, z, .12, .02, .44, colour).rotation.y = s * .8;
      } else {
        for (let i = -2; i <= 2; i++) beam(g, i * .17, .05, 0, .085, .021, .69, colour).rotation.y = .25;
      }
    },
    dispatch(g, p) {
      for (const x of [-.85, .85]) beam(g, x, 1.06, -.36, .14, 2.12, .2, steel);
      for (const y of [.7, 2.07]) beam(g, 0, y, -.36, 1.92, .19, .31, oak);
      beam(g, 0, .81, 0, 1.93, .15, .85, tin);
      beam(g, 0, 1.68, -.36, 1.5, .62, .12, steel);
      beam(g, 0, 1.62, -.28, 1.2, .125, .045, ink);
      const papers = group(p.x, p.y + .9, p.z);
      for (let i = 0; i < 4; i++) beam(papers, -.16, i * .065, .05, .84, .055, .56, i % 2 ? light : brass).rotation.y = i * .06;
      beam(papers, -.14, .49, -.15, .59, .62, .04, light);
      stamp(papers, -.14, .49, -.115);
      beam(papers, .52, .23, 0, .1, .58, .11, cloth, -.24);
      moving.push(() => { papers.visible = !seen(p.taken); });
    },
    lampRack(g) {
      for (const x of [-1, 1]) beam(g, x, .86, 0, .15, 1.7, .36, steel);
      for (const y of [.54, 1.63]) beam(g, 0, y, 0, 2.3, .13, .29, oak);
      for (const x of [-.65, 0, .65]) {
        beam(g, x, 1.32, 0, .08, .51, .1, ink);
        beam(g, x, 1, 0, .39, .4, .37, light);
        for (const y of [.7, 1.25]) beam(g, x, y, 0, .51, .15, .46, tin);
        stamp(g, x, 1, .2);
      }
    },
    housing(g, p) {
      for (const s of [-1, 1]) {
        beam(g, .68 * s, 1.1, -.15, .125, 2.2, .28, steel);
        beam(g, .51 * s, 1.24, .04, .075, 1.55, .09, brass, -.09 * s);
      }
      beam(g, 0, 2.12, 0, 1.8, .16, .33, oak);
      beam(g, 0, .48, .04, 1.14, .1, .69, tin);
      const item = group(p.x, p.y + .53, p.z + .05);
      caseBody(item);
      moving.push(() => { item.visible = !seen(p.taken); });
    },
    sealedCase(g, p) {
      beam(g, 0, .34, 0, 1.08, .14, .71, oak);
      for (const x of [-.41, .41]) beam(g, x, .14, 0, .12, .28, .59, steel);
      caseBody(group(0, .41, 0, g));
      const wrap = group(p.x, p.y + .41, p.z);
      for (const x of [-.25, .25]) beam(wrap, x, .34, 0, .16, .71, .62, cloth);
      beam(wrap, .24, .43, .33, .13, .23, .085, light, .32);
      moving.push(() => { wrap.visible = !!p.cloth && seen(p.cloth); });
    },
  };
}
