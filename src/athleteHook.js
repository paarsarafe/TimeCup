    if (shirt) dress(shirt, p, keeper ? keeperKits[p.side] : kit);
    athlete.dress(i, { skin, main, accent, shortCol, sockCol, cuffCol, look, keeper, captain, referee, name: p.name || '', build: ((i * 7) % 5 - 2) / 2 });
    athlete.show(i, 1.8 * R.domElement.height * scale * cam.projectionMatrix.elements[5] * .5 / Math.max(.5, cam.position.distanceTo(_root.position)));

    // Movement has its own clock: it waits in a pause and follows the film in a replay (kept far away from match time)
    if (!paused && !replay && now !== athlete.seen) { athlete.held = (athlete.held || 0) + clamp(now - (athlete.seen ?? now), 0, .1); athlete.seen = now; }
    const clock = replay ? replay.t - 1e4 : athlete.held || 0;
    // The match may already wait for the next kick-off; the film must not stand still with it
    const waiting = !replay && (ready || breakTime), stopped = waiting || !replay && (setPlay || corner);
    let going, vx, vz, rate, gaitNow;
    if (referee) {
      // Same rule as referee(dt): they run while more than a quarter of a metre from their place
      const wx = clamp(B.x * .78 - 2, -31, 31) - p.x, wz = clamp(B.z * .68 + (B.z > 0 ? -5 : 5), -18, 18) - p.z, way = Math.hypot(wx, wz), past = clock - (athlete.refSeen ?? clock);
      athlete.refSeen = clock;
      going = (replay || !setPlay) && way > .25 ? 6 : 0; vx = going * wx / (way || 1); vz = going * wz / (way || 1); rate = 11;
      athlete.refGait = past < 0 || past > .25 ? going / 9 : (athlete.refGait || 0) + (going / 9 - (athlete.refGait || 0)) * (1 - Math.exp(-7 * past));
      gaitNow = athlete.refGait;
    } else {
      // Outside open play the match loop leaves old speeds behind on players who no longer move
      const staged = delay || shootout, halted = !staged && stopped || delay && scorer && p.side !== scorer.side;
      going = halted ? 0 : staged ? (p.speed ? shootout ? 3.4 : 4 : 0) : p.speed || 0;
      vx = staged ? going * Math.sin(_root.rotation.y) : halted ? 0 : p.mx || 0; vz = staged ? going * Math.cos(_root.rotation.y) : halted ? 0 : p.mz || 0;
      rate = shootout ? 14 : delay ? 13 : Math.min(17.8, going * 3.85, 8.3 + .77 * going + .65 * carry);
      gaitNow = halted || staged ? going / 9 : pace;
    }
    let room = 0; // the side of the scorer with fewer team-mates near: + is towards +x
    if (cheer && p === scorer) for (const q of players) if (q !== p && q.side === p.side && !q.red && dist(q, p) < 9) room -= Math.sign(q.x - p.x) / (1 + dist(q, p));
    let aside = 0, back = 0; // team-mates step back from where the scorer is drawn, which can be 1.5 m from p
    if (cheer && p !== scorer && athlete.star) { const ox = p.x - athlete.star[0], oz = p.z - athlete.star[1], r = Math.hypot(ox, oz) || 1, more = Math.max(0, 1.25 - r) / r; aside = ox * more; back = oz * more; }
    const ballSize = shootout ? .157 : clamp(5.3 * distance / f, .146, 1.02), mine = owner === p;
    athlete.move(i, {
      row: i, t: clock, x: p.x + aside, z: p.z + back, scaleXZ: scale * build, scaleY: scale * height, angle: _root.rotation.y,
      pace: gaitNow, speed: going, phase, stride: rate > 0 ? going * 2 * Math.PI / rate : 1.6, mx: vx, mz: vz, bank, carry, keeper, referee, owner: mine, scorer: !referee && p === scorer, guard, calm: !!(waiting || delay),
      kick: strike ? elapsed : -1, windup, foot, slide: p.slide || 0, dive: p.dive || 0, lean: p.lean || 1, rising: !!shootout, landed: shootout && shootout.phase === 'result' ? shootout.t : 0,
      air: p.air > 0 ? 1 - p.air / .56 : -1, jump: jumpHeight(p), nod: p.nod || 0, bike: p.bike || 0, spin: jump, cheer: !!cheer, cheerT: delay, room,
      throwTime: p.throwTime || 0, throwIn: !!(!replay && corner && corner.throwIn && corner.taker === p), card: referee && card.visible, hold: keeper && mine && !p.onFoot,
      ballX: B.x, ballY: ballSize + Math.max(0, B.y - .44), ballZ: B.z, ballR: ballSize
    });
    shade.position.x += athlete.mover.shift[0] + aside; shade.position.z += athlete.mover.shift[1] + back; // a scorer who runs or slides away takes the shadow along
    if (!delay) athlete.star = null; else if (p === scorer) athlete.star = [p.x + athlete.mover.shift[0], p.z + athlete.mover.shift[1]];
    if (referee && card.visible) {
      refCardMat.color.set(card.color);
      refCardMesh.matrix.fromArray(athlete.mover.hand).multiply(_root.matrix.makeScale(_cardScale.x * .4, _cardScale.y * .4, _cardScale.z * .08));
      refCardMesh.matrixWorldNeedsUpdate = true;
      refCardMesh.visible = true;
    }
