// Rear-suspension linkage solver for bike.glb (units: metres, glTF axes, forward = -Z).
// const susp = makeBikeSuspension(gltf.scene);  susp.setFork(0..0.172 m);  susp.setRear(0..1);  // 1 = bottom-out (108 mm of axle lift)
export function makeBikeSuspension(root) {
  const n = {}; for (const k of ['swingarm', 'seatstay', 'rocker', 'shock_lower', 'shock_spring', 'shock_upper', 'chain', 'wheel_rear', 'fork_lower']) n[k] = root.getObjectByName(k);
  const rest = {}; for (const k in n) rest[k] = { p: n[k].position.clone(), q: n[k].quaternion.clone(), s: n[k].scale.clone() };
  // side-view points as [forward, up]
  const P = [-.215, .420], D = [-.600, .395], E = [-.350, .612], R = [-.240, .632], F = [-.172, .650], G = [-.152, .428], X = [-.620, .360], B = [-.180, .345];
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1]], ang = v => Math.atan2(v[1], v[0]), len = v => Math.hypot(v[0], v[1]);
  const rot = (p, c, a) => { const d = sub(p, c), s = Math.sin(a), k = Math.cos(a); return [c[0] + d[0] * k - d[1] * s, c[1] + d[0] * s + d[1] * k]; };
  const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
  const MAX = .2705, re = len(sub(E, R)), de = len(sub(E, D)), sl = len(sub(F, G)), SPRING = .1349;
  // side-view angles are measured forward->up, which is a positive rotation about +X in glTF (forward = -Z, up = +Y) with the sign flipped once: see turn()
  const turn = (o, r, a) => { o.quaternion.copy(r.q); o.rotateX(a); };
  function setRear(t) {
    const th = -MAX * Math.min(1, Math.max(0, t));                      // rear axle goes up
    const D2 = rot(D, P, th), X2 = rot(X, P, th), v = sub(D2, R), d = len(v);
    const c = (re * re + d * d - de * de) / (2 * re * d), b = ang(v), e = Math.acos(Math.min(1, Math.max(-1, c)));
    const e0 = wrap(ang(sub(E, R)) - ang(sub(D, R))), eA = b + Math.sign(e0) * e, E2 = [R[0] + re * Math.cos(eA), R[1] + re * Math.sin(eA)];
    const ro = wrap(eA - ang(sub(E, R))), ss = wrap(ang(sub(E2, D2)) - ang(sub(E, D))) - th, F2 = rot(F, R, ro);
    const sh = wrap(ang(sub(F2, G)) - ang(sub(F, G))), stroke = sl - len(sub(F2, G));
    turn(n.swingarm, rest.swingarm, th); turn(n.seatstay, rest.seatstay, ss); turn(n.rocker, rest.rocker, ro);
    turn(n.shock_lower, rest.shock_lower, sh); turn(n.shock_upper, rest.shock_upper, sh);
    n.shock_upper.position.set(rest.shock_upper.p.x, F2[1], -F2[0]);
    n.shock_spring.scale.set(1, 1 - stroke / SPRING, 1);
    turn(n.chain, rest.chain, 0);
    const ca = wrap(ang(sub(X2, B)) - ang(sub(X, B))), k = len(sub(X2, B)) / len(sub(X, B));
    n.chain.quaternion.copy(rest.chain.q); n.chain.rotateX(ca); const o = rot([0, 0], B, ca); n.chain.position.set(0, o[1], -o[0]);
    return { stroke, axle: X2, lift: X2[1] - X[1], rocker: ro, seatstay: ss, shock: sh, chain: ca, stretch: k };
  }
  function setFork(m) { n.fork_lower.position.copy(rest.fork_lower.p); n.fork_lower.position.y += Math.min(.172, Math.max(0, m)); }
  return { setRear, setFork, nodes: n };
}
