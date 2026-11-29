"use strict";

(() => {
  const deskYaw = Math.PI + .12;
  const deskTransition = 1.55;

  // The sofa faces into the room, with its clear approach on the same side.
  const sofa = { approach: { x: -6.83, z: 1.59 }, seat: { x: -7.61, z: 1.59 }, yaw: Math.PI / 2 };
  const doorway = [[-4.83,-.91],[-5.27,.32],[-5.94,1.61],[sofa.approach.x,sofa.approach.z]];
  const loungeRoutes = {
    work: [[-.86,.50],[-.85,-.87],...doorway],
    all: [[-.67,-2.79],[-.51,-.91],...doorway],
    decision: [[4.88,-2.27],[4.54,-1.03],[2.20,-.91],...doorway],
    verification: [[4.71,2.47],[3.75,3.36],[.27,3.51],[-.22,2.60],[-.45,.30],[-.60,-.91],...doorway],
  };
  const frontMeet = {
    work: [[-.75,2.29],[-.56,3.12],[.12,3.42]],
    verification: [[4.70,2.66],[3.74,3.24],[1.46,3.42]],
  };
  const rearMeet = {
    all: [[-.65,-2.68],[-.06,-1.77],[.02,-1.64]],
    decision: [[4.87,-2.26],[4.48,-1.67],[1.36,-1.64]],
  };
  const assignments = [
    { kind: "chat", paths: frontMeet },
    { kind: "lounge", paths: { work: loungeRoutes.work } },
    { kind: "chat", paths: rearMeet },
    { kind: "lounge", paths: { all: loungeRoutes.all } },
    { kind: "lounge", paths: { verification: loungeRoutes.verification } },
    { kind: "lounge", paths: { decision: loungeRoutes.decision } },
  ];

  const clamp = value => Math.max(0, Math.min(value, 1));
  const smooth = value => { const t = clamp(value); return t * t * (3 - 2 * t); };
  const lerp = (a, b, t) => a + (b - a) * t;
  const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
  const point = (a, b, value) => ({ x: lerp(a.x, b.x, value), z: lerp(a.z, b.z, value) });
  const angle = (a, b) => Math.atan2(b.x - a.x, b.z - a.z);
  const shortTurn = (from, to) => Math.atan2(Math.sin(to - from), Math.cos(to - from));

  function planForDesk(desk, isFree, stops) {
    const start = { x: desk.x + 1.67, z: desk.z + .98 };
    const fixed = [start, ...stops.map(([x, z]) => ({ x, z }))];
    const rounded = [start];
    for (let index = 1; index < fixed.length - 1; index++) {
      const previous = fixed[index - 1];
      const pivot = fixed[index];
      const next = fixed[index + 1];
      const before = point(pivot, previous, Math.min(.42, .34 / distance(pivot, previous)));
      const after = point(pivot, next, Math.min(.42, .34 / distance(pivot, next)));
      for (let step = 0; step <= 6; step++) {
        const t = step / 6;
        rounded.push(point(point(before, pivot, t), point(pivot, after, t), t));
      }
    }
    const end = fixed.at(-1);
    rounded.push(end);

    function traversable(points) {
      return points.every((next, index) => {
        if (!index) return isFree(next.x, next.z);
        const previous = points[index - 1];
        const count = Math.max(2, Math.ceil(distance(previous, next) / .055));
        for (let i = 1; i <= count; i++) {
          const sample = point(previous, next, i / count);
          if (!isFree(sample.x, sample.z)) return false;
        }
        return true;
      });
    }

    const path = traversable(rounded) ? rounded : traversable(fixed) ? fixed : null;
    if (!path) return null;
    const distances = [0];
    for (let index = 1; index < path.length; index++) distances.push(distances.at(-1) + distance(path[index - 1], path[index]));
    const length = distances.at(-1);

    function sample(offset) {
      const d = Math.max(0, Math.min(offset, length));
      const index = Math.max(1, distances.findIndex(value => value >= d));
      return point(path[index - 1], path[index], (d - distances[index - 1]) / (distances[index] - distances[index - 1]));
    }
    return { start, end, length, sample };
  }

  function createOfficeMotion(avatars, isFree) {
    const agents = avatars.map((avatar, index) => ({
      ...avatar, index, base: { x: avatar.desk.x + .61, z: avatar.desk.z + .65 }, yaw: deskYaw, cycle: index * .09,
    }));
    const schedule = assignments.map(({ kind, paths }) => ({
      kind,
      legs: Object.entries(paths).map(([id, stops]) => {
        const agent = agents.find(item => item.desk.id === id);
        const route = agent && planForDesk(agent.desk, isFree, stops);
        return { agent, route };
      }),
    })).filter(assignment => assignment.legs.every(leg => leg.route));

    let active = null;
    let next = 0;
    let waiting = 2.9;
    let elapsed = 0;

    function place(agent, { position, sit, walk = 0, backstep = 0, yaw, tilt = 0, chair = 0, dt,
      work = 0, speak = 0, nod = 0, relax = 0, action }) {
      const { root, pose } = agent;
      root.position.set(position.x, 0, position.z);
      agent.yaw += shortTurn(agent.yaw, yaw) * (1 - Math.exp(-dt * 8.4));
      root.rotation.y = agent.yaw;
      root.userData.action = action;

      const clock = elapsed + agent.index * 1.21;
      const peep = Math.max(0, Math.cos(clock * .56 - 1.55)) ** 9;
      const glance = work * (.14 * Math.sin(clock * 1.36) - peep * .55) +
        ((1 - sit) * (1 - walk) * .10 + relax * .20) * Math.sin(clock * 1.35);
      pose({ sit, walk, backstep, stride: agent.cycle, time: clock, transition: tilt, glance, speak, nod, relax,
        activity: work * (.58 + Math.sin(clock * 1.14) * .37) * (1 - peep * .75) });
      agent.chair.position.z = .77 + chair * .25;
      agent.chair.rotation.y = chair * -.145;
      agent.shadow.position.x = position.x;
      agent.shadow.position.z = position.z;
      agent.shadow.visible = sit < .55;
    }

    function seated(agent, dt) {
      place(agent, { position: agent.base, sit: 1, yaw: deskYaw, dt, work: 1, action: "desk" });
    }

    function wouldHitPlayer(agent, nextPosition, player) {
      return distance(nextPosition, player) < .58 && distance(nextPosition, player) < distance(agent.root.position, player) - .0005;
    }

    function leaveOrReturn(leg, dt, player) {
      const { agent, route } = leg;
      const returning = leg.state === "sit";
      const nextTime = leg.time + dt;
      const t = clamp(nextTime / deskTransition);
      const progress = returning ? 1 - t : t;
      const position = point(agent.base, route.start, smooth((progress - .12) / .88));
      if (wouldHitPlayer(agent, position, player)) return;
      agent.cycle += distance(position, agent.root.position) / .52;
      const walkwayYaw = angle(agent.base, route.start) + (returning ? Math.PI : 0);
      place(agent, { position, sit: 1 - smooth((progress - .30) / .55),
        yaw: deskYaw + shortTurn(deskYaw, walkwayYaw) * smooth((progress - .36) / .53),
        walk: smooth((progress - .29) / .36) * .72, tilt: Math.sin(progress * Math.PI),
        chair: smooth((progress - .06) / .66), dt, action: leg.state });
      leg.time = nextTime;
      if (t === 1) {
        leg.time = 0;
        leg.state = returning ? "done" : "out";
        if (returning) seated(agent, dt);
      }
    }

    function walkLeg(leg, dt, player) {
      const { agent, route } = leg;
      const incoming = leg.state === "back";
      const duration = route.length * 1.35 + .44;
      const nextTime = leg.time + dt;
      const t = clamp(nextTime / duration);
      const offset = (incoming ? 1 - smooth(t) : smooth(t)) * route.length;
      const position = route.sample(offset);
      if (wouldHitPlayer(agent, position, player)) {
        place(agent, { position: agent.root.position, sit: 0, yaw: agent.yaw, dt, chair: 1, action: "wait" });
        return;
      }
      const before = route.sample(offset - .19);
      const after = route.sample(offset + .19);
      const walk = smooth(t / .14) * smooth((1 - t) / .14);
      agent.cycle += distance(position, agent.root.position) / .45;
      place(agent, { position, sit: 0, walk, yaw: incoming ? angle(after, before) : angle(before, after),
        dt, chair: 1, action: "walk" });
      leg.time = nextTime;
      if (t === 1) {
        leg.state = incoming ? "sit" : "arrived";
        leg.time = 0;
      }
    }

    function readyForChat(leg, partner, dt, clock) {
      const beat = Math.max(0, clock - .42);
      const turn = Math.floor(beat / 1.27);
      const exchange = beat % 1.27;
      const speech = smooth(exchange / .25) * smooth((1.27 - exchange) / .34);
      const response = smooth((exchange - .58) / .16) * smooth((1.17 - exchange) / .24);
      const talking = partner.state === "arrived" && clock > .42;
      const index = active.legs.indexOf(leg);
      const speaking = index === turn % 2;
      place(leg.agent, { position: leg.route.end, sit: 0, chair: 1, dt,
        yaw: angle(leg.route.end, partner.state === "arrived" ? partner.route.end : partner.agent.root.position),
        speak: talking && speaking ? speech : 0, nod: talking && !speaking ? response : 0,
        action: talking ? speaking ? "talk" : "listen" : "wait" });
    }

    function takeBreak(leg, dt, player, clock) {
      const { agent } = leg;
      const stepsBack = smooth((clock - .57) / .74);
      const stepsOut = smooth((6.44 - clock) / .75);
      const settle = smooth((clock - .94) / .78) * smooth((6.10 - clock) / .94);
      const position = point(sofa.approach, sofa.seat, (.52 * stepsBack + .48 * settle) * stepsOut);
      if (wouldHitPlayer(agent, position, player)) return false;
      const turning = Math.sin(Math.PI * smooth(clock / .72));
      const stepping = Math.sin(Math.PI * stepsBack) + Math.sin(Math.PI * stepsOut);
      agent.cycle += distance(position, agent.root.position) / .38 + turning * dt * .9;
      const turn = smooth(clock / .72);
      place(agent, { position, sit: settle, relax: settle, chair: 1, dt,
        walk: .39 * Math.max(turning, stepping) * (1 - settle),
        backstep: clock < 2 ? 1 : 0, tilt: Math.sin(settle * Math.PI) * .59,
        yaw: sofa.yaw - Math.PI * (1 + turn),
        action: settle > .88 ? "lounge" : clock < 2 ? "lounge-sit" : "lounge-stand" });
      return true;
    }

    for (const agent of agents) seated(agent, .12);

    function startWhenClear(dt, player) {
      if (!schedule.length) return;
      waiting -= dt;
      if (waiting > 0) return;
      const planned = schedule[next % schedule.length];
      if (planned.legs.some(({ agent, route }) => distance(route.start, player) < .80 || distance(agent.base, player) < .85)) {
        waiting = .58;
        return;
      }
      next++;
      active = { kind: planned.kind, clock: 0, legs: planned.legs.map(leg => ({ ...leg, state: "stand", time: 0 })) };
    }

    function update(dt, player) {
      elapsed += dt;
      if (!active) startWhenClear(dt, player);
      for (const agent of agents) {
        if (!active?.legs.some(leg => leg.agent === agent && leg.state !== "done")) seated(agent, dt);
      }
      if (!active) return;

      for (const leg of active.legs) {
        if (leg.state === "stand" || leg.state === "sit") leaveOrReturn(leg, dt, player);
        else if (leg.state === "out" || leg.state === "back") walkLeg(leg, dt, player);
      }
      const waitingToMeet = active.legs.every(leg => leg.state === "arrived");
      if (active.kind === "chat") {
        if (waitingToMeet) active.clock += dt;
        for (const [index, leg] of active.legs.entries()) {
          if (leg.state === "arrived") readyForChat(leg, active.legs[1 - index], dt, active.clock);
        }
      } else if (waitingToMeet && takeBreak(active.legs[0], dt, player, active.clock + dt)) {
        active.clock += dt;
      }

      if (waitingToMeet && active.clock >= (active.kind === "chat" ? 5.30 : 6.50)) {
        for (const leg of active.legs) { leg.state = "back"; leg.time = 0; }
      }
      if (active.legs.every(leg => leg.state === "done")) {
        active = null;
        waiting = 1.40;
      }
    }

    return {
      update,
      blocks(x, z, position) {
        return active?.legs.some(({ state, agent }) => {
          if (state === "done") return false;
          const before = distance(agent.root.position, position);
          const next = distance(agent.root.position, { x, z });
          return next < .49 && next < before - .001;
        }) ?? false;
      },
    };
  }

  if (typeof module !== "undefined") module.exports = { planForDesk, createOfficeMotion, assignments, sofa };
  globalThis.createOfficeMotion = createOfficeMotion;
})();
