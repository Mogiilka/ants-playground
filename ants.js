const DOT_RADIUS = 3.5;
const DOT_COLOR = "rgba(255, 255, 255, 0.95)";
const TOTAL_ANTS = 600;

// Crumb settings
const CRUMB_RADIUS = 5;
const CRUMB_MAX_LIFETIME = 600; // 10 sec safety net
const CRUMB_ATTRACT_RADIUS = 150; // px in ref space — only nearby ants
const CRUMB_ATTRACT_CHANCE = 0.012; // per frame per nearby ant
const CRUMB_EAT_MIN = 15; // min frames eating — quick nibble
const CRUMB_EAT_MAX = 40; // max frames eating
const CRUMB_FADE_FRAMES = 20; // fast fade once done

// Ripple settings
const RIPPLE_SPEED = 8; // path-units per frame
const RIPPLE_RANGE = 300; // how far the wave travels
const RIPPLE_WIDTH = 15; // wavefront width in path-units
const RIPPLE_BOOST_DURATION = 12; // frames of speed boost
const MAX_RIPPLES = 3;

/**
 * Create a single ant with randomized movement personality
 */
function createAnt(totalLength, spawnPosition) {
  const frameSkip = 2 + Math.floor(Math.random() * 4);
  const baseSpeed = 0.15 + Math.random() * 0.45;
  const walkDuration = 15 + Math.floor(Math.random() * 30);
  const pauseDuration = 3 + Math.floor(Math.random() * 8);

  return {
    position: spawnPosition,
    baseSpeed,
    frameSkip,
    normalFrameSkip: frameSkip, // remember original for restoring after crumb
    frameCounter: Math.floor(Math.random() * frameSkip),
    walkDuration,
    pauseDuration,
    cycleTimer: Math.floor(Math.random() * walkDuration),
    isPaused: false,
    totalLength,
    // Wobble
    wobbleAmplitude: 2 + Math.random() * 4,
    wobbleFreq: 0.005 + Math.random() * 0.015,
    wobblePhase: Math.random() * Math.PI * 2,
    // Crumb attraction
    attractedTo: null,
    offPathX: 0,
    offPathY: 0,
    attractAngle: Math.random() * Math.PI * 2,
    // Eating
    isEating: false,
    eatingTimer: 0,
    eatDuration: 0,
    // Return from crumb
    returning: false,
    returnDelay: 0,
    returnDelayCounter: 0,
    returnTargetIdx: 0,
    // Ripple boost
    rippleBoosted: 0,
  };
}

/**
 * Update a single ant's position (normal path movement)
 */
function updateAnt(ant) {
  ant.frameCounter++;

  if (ant.frameCounter % ant.frameSkip !== 0) return;

  // Walk-pause cycle
  ant.cycleTimer++;
  if (!ant.isPaused) {
    if (ant.cycleTimer >= ant.walkDuration) {
      ant.isPaused = true;
      ant.cycleTimer = 0;
    }
  } else {
    if (ant.cycleTimer >= ant.pauseDuration) {
      ant.isPaused = false;
      ant.cycleTimer = 0;
    }
    return;
  }

  const noise = 0.5 + Math.random() * 1.0;
  let speed = ant.baseSpeed * noise;

  // Ripple boost
  if (ant.rippleBoosted > 0) {
    speed *= 1.8;
    ant.rippleBoosted--;
  }

  ant.position += speed;

  if (ant.position >= ant.totalLength) {
    ant.position -= ant.totalLength;
  }
}

/**
 * Update an ant attracted to a crumb — keeps its natural stutter personality
 */
function updateAttractedAnt(ant, crumb) {
  ant.frameCounter++;

  // Keep the ant's own frameSkip — same stutter as normal walking
  if (ant.frameCounter % ant.frameSkip !== 0) return;

  if (ant.isEating) {
    // Jitter around crumb briefly
    ant.eatingTimer++;
    ant.attractAngle += 0.05 + Math.random() * 0.06;
    const jitterR = 2 + Math.random() * 4;
    ant.offPathX = crumb.x + Math.cos(ant.attractAngle) * jitterR;
    ant.offPathY = crumb.y + Math.sin(ant.attractAngle) * jitterR;
    return;
  }

  // Walk-pause micro-cycle even while heading to crumb
  ant.cycleTimer++;
  if (ant.isPaused) {
    if (ant.cycleTimer >= Math.max(2, ant.pauseDuration - 2)) {
      ant.isPaused = false;
      ant.cycleTimer = 0;
    }
    return; // paused — skip this frame
  }
  if (ant.cycleTimer >= ant.walkDuration) {
    ant.isPaused = true;
    ant.cycleTimer = 0;
    return;
  }

  // Moving toward crumb — moderate speed with natural noise
  const dx = crumb.x - ant.offPathX;
  const dy = crumb.y - ant.offPathY;
  const dist = Math.sqrt(dx * dx + dy * dy);

  if (dist > 6) {
    const noise = 0.4 + Math.random() * 1.2;
    const speed = ant.baseSpeed * noise * 2.5;
    // Add slight perpendicular wander so path isn't perfectly straight
    const perpX = -dy / dist;
    const perpY = dx / dist;
    const wander = (Math.random() - 0.5) * ant.baseSpeed * 1.5;
    ant.offPathX += (dx / dist) * speed + perpX * wander;
    ant.offPathY += (dy / dist) * speed + perpY * wander;
  } else {
    // Arrived — start eating
    ant.isEating = true;
    ant.eatingTimer = 0;
    ant.eatDuration = CRUMB_EAT_MIN + Math.floor(Math.random() * (CRUMB_EAT_MAX - CRUMB_EAT_MIN));
  }
}

/**
 * Update an ant returning to the path from a crumb
 */
function updateReturningAnt(ant, pathPoints) {
  // Wait for staggered delay
  ant.returnDelayCounter++;
  if (ant.returnDelayCounter < ant.returnDelay) return;

  // Keep stutter
  ant.frameCounter++;
  if (ant.frameCounter % ant.frameSkip !== 0) return;

  const target = pathPoints[ant.returnTargetIdx];
  const dx = target.x - ant.offPathX;
  const dy = target.y - ant.offPathY;
  const dist = Math.sqrt(dx * dx + dy * dy);

  if (dist > 4) {
    // Move toward path with natural speed
    const noise = 0.5 + Math.random() * 1.0;
    const speed = ant.baseSpeed * noise * 2;
    ant.offPathX += (dx / dist) * speed;
    ant.offPathY += (dy / dist) * speed;
  } else {
    // Close enough — snap to path
    ant.returning = false;
    ant.attractedTo = null;
    ant.isEating = false;
    ant.frameSkip = ant.normalFrameSkip; // restore original stutter
    ant.position = ant.returnTargetIdx;
  }
}

/**
 * Draw a single ant on the canvas (with wobble)
 */
function drawAnt(ctx, ant, pathPoints, scaleX, scaleY) {
  let drawX, drawY;

  if (ant.attractedTo || ant.returning) {
    drawX = ant.offPathX * scaleX;
    drawY = ant.offPathY * scaleY;
  } else {
    const idx = Math.floor(ant.position) % pathPoints.length;
    const point = pathPoints[idx];
    const wobble = Math.sin(ant.position * ant.wobbleFreq + ant.wobblePhase)
      * ant.wobbleAmplitude * point.curveFactor;
    drawX = (point.x + point.nx * wobble) * scaleX;
    drawY = (point.y + point.ny * wobble) * scaleY;
  }

  ctx.beginPath();
  ctx.arc(drawX, drawY, DOT_RADIUS * scaleX, 0, Math.PI * 2);
  ctx.fillStyle = DOT_COLOR;
  ctx.fill();
}

/**
 * Draw a food crumb (orange, matching mascot)
 */
function drawCrumb(ctx, crumb, scaleX, scaleY, frameCount) {
  let alpha = 0.9;

  // Fade out when marked as fading
  if (crumb.fading) {
    const fadeAge = frameCount - crumb.fadeStart;
    alpha = 0.9 * Math.max(0, 1 - fadeAge / CRUMB_FADE_FRAMES);
    if (alpha <= 0) return;
  }

  const age = frameCount - crumb.spawnFrame;
  const pulse = 1 + Math.sin(age * 0.15) * 0.15;
  const r = CRUMB_RADIUS * pulse * scaleX;

  ctx.beginPath();
  ctx.arc(crumb.x * scaleX, crumb.y * scaleY, r, 0, Math.PI * 2);
  ctx.fillStyle = `rgba(247, 148, 29, ${alpha})`;
  ctx.fill();
}

/**
 * Spawn all ants with entrance animation support.
 */
export function spawnAnts(totalLength) {
  const ants = [];
  for (let i = 0; i < TOTAL_ANTS; i++) {
    const startPos = (totalLength / TOTAL_ANTS) * i + Math.random() * 20;
    const ant = createAnt(totalLength, startPos % totalLength);
    const spawnDelay = Math.floor((i / TOTAL_ANTS) * 120);
    ants.push({ ant, spawnDelay, alive: false });
  }
  return ants;
}

/**
 * Start an ant returning to the path after eating
 */
function startReturn(ant, pathPoints) {
  ant.returning = true;
  ant.isEating = false;
  ant.returnDelay = Math.floor(Math.random() * 8); // quicker start
  ant.returnDelayCounter = 0;
  const nearestIdx = findNearestPathIndex(ant.offPathX, ant.offPathY, pathPoints);
  const offset = Math.floor((Math.random() - 0.5) * 30); // tighter scatter
  ant.returnTargetIdx = Math.max(0, Math.min(pathPoints.length - 1, nearestIdx + offset));
}

/**
 * Update and draw all ants + crumbs.
 */
export function tickAnts(ctx, ants, pathPoints, scaleX, scaleY, frameCount, mouseInfo, crumbs, ripples) {
  // Draw crumbs
  for (const crumb of crumbs) {
    drawCrumb(ctx, crumb, scaleX, scaleY, frameCount);
  }

  // Update ripples
  updateRipples(ripples, frameCount);

  for (const entry of ants) {
    if (!entry.alive) {
      if (frameCount >= entry.spawnDelay) {
        entry.alive = true;
      } else {
        continue;
      }
    }

    const ant = entry.ant;

    // Handle returning state
    if (ant.returning) {
      updateReturningAnt(ant, pathPoints);
      drawAnt(ctx, ant, pathPoints, scaleX, scaleY);
      continue;
    }

    // Attracted ant — check if done eating
    if (ant.attractedTo) {
      if (ant.isEating && ant.eatingTimer >= ant.eatDuration) {
        // Done eating — start returning
        startReturn(ant, pathPoints);
        drawAnt(ctx, ant, pathPoints, scaleX, scaleY);
        continue;
      }

      // Safety: if crumb is very old, force return
      const crumbAge = frameCount - ant.attractedTo.spawnFrame;
      if (crumbAge >= CRUMB_MAX_LIFETIME) {
        startReturn(ant, pathPoints);
        drawAnt(ctx, ant, pathPoints, scaleX, scaleY);
        continue;
      }

      updateAttractedAnt(ant, ant.attractedTo);
      drawAnt(ctx, ant, pathPoints, scaleX, scaleY);
      continue;
    }

    // Check for new crumb attraction
    if (crumbs.length > 0) {
      const idx = Math.floor(ant.position) % pathPoints.length;
      const point = pathPoints[idx];

      for (const crumb of crumbs) {
        if (crumb.fading || crumb.done) continue;
        const dx = point.x - crumb.x;
        const dy = point.y - crumb.y;
        const dist = Math.sqrt(dx * dx + dy * dy);

        if (dist < CRUMB_ATTRACT_RADIUS && Math.random() < CRUMB_ATTRACT_CHANCE) {
          ant.attractedTo = crumb;
          ant.offPathX = point.x;
          ant.offPathY = point.y;
          ant.attractAngle = Math.random() * Math.PI * 2;
          ant.isEating = false;
          ant.eatingTimer = 0;
          ant.isPaused = false;
          ant.cycleTimer = 0;
          crumb.eaterCount = (crumb.eaterCount || 0) + 1;
          break;
        }
      }
    }

    if (ant.attractedTo) {
      updateAttractedAnt(ant, ant.attractedTo);
    } else {
      // Apply ripple boost
      applyRippleBoost(ant, ripples, frameCount);
      updateAnt(ant);
    }

    drawAnt(ctx, ant, pathPoints, scaleX, scaleY);
  }

  // Check if crumbs should start fading (all eaters done)
  for (const crumb of crumbs) {
    if (crumb.done || crumb.fading) continue;
    const age = frameCount - crumb.spawnFrame;

    // Only start checking after ants have had time to get attracted (30 frames)
    if (age < 30) continue;

    // Count active eaters (attracted + eating, not returning)
    let activeEaters = 0;
    for (const entry of ants) {
      if (!entry.alive) continue;
      const a = entry.ant;
      if (a.attractedTo === crumb && !a.returning) {
        activeEaters++;
      }
    }

    // If some ants were attracted but all are now returning/done, fade the crumb
    if ((crumb.eaterCount || 0) > 0 && activeEaters === 0) {
      crumb.fading = true;
      crumb.fadeStart = frameCount;
    }

    // Safety: if no ants attracted after 120 frames, fade
    if (age > 120 && (crumb.eaterCount || 0) === 0) {
      crumb.fading = true;
      crumb.fadeStart = frameCount;
    }
  }

  // Mark fully faded crumbs as done
  for (const crumb of crumbs) {
    if (crumb.fading && !crumb.done) {
      const fadeAge = frameCount - crumb.fadeStart;
      if (fadeAge >= CRUMB_FADE_FRAMES) {
        crumb.done = true;
      }
    }
  }
}

/**
 * Ripple system — emit from mouse position, propagate along path
 */
export function emitRipple(ripples, pathPosition, frameCount) {
  if (ripples.length >= MAX_RIPPLES) return;
  ripples.push({
    pathOrigin: pathPosition,
    birthFrame: frameCount,
  });
}

function updateRipples(ripples, frameCount) {
  for (let i = ripples.length - 1; i >= 0; i--) {
    const age = frameCount - ripples[i].birthFrame;
    if (age * RIPPLE_SPEED > RIPPLE_RANGE) {
      ripples.splice(i, 1);
    }
  }
}

function applyRippleBoost(ant, ripples, frameCount) {
  if (ant.rippleBoosted > 0) return;

  for (const ripple of ripples) {
    const age = frameCount - ripple.birthFrame;
    const waveDist = age * RIPPLE_SPEED;
    const antDist = Math.abs(ant.position - ripple.pathOrigin);
    const distToWave = Math.abs(antDist - waveDist);
    const wrappedDist = Math.abs((ant.totalLength - antDist) - waveDist);
    if (distToWave < RIPPLE_WIDTH || wrappedDist < RIPPLE_WIDTH) {
      ant.rippleBoosted = RIPPLE_BOOST_DURATION;
      break;
    }
  }
}

/**
 * Find the mouse's nearest path position (for ripple origin)
 */
export function findMousePathPosition(mouseInfo, pathPoints, scaleX, scaleY) {
  if (!mouseInfo) return -1;
  let bestDist = Infinity;
  let bestIdx = -1;
  for (let i = 0; i < pathPoints.length; i += 20) {
    const dx = pathPoints[i].x * scaleX - mouseInfo.x;
    const dy = pathPoints[i].y * scaleY - mouseInfo.y;
    const d = dx * dx + dy * dy;
    if (d < bestDist) {
      bestDist = d;
      bestIdx = i;
    }
  }
  if (bestDist < 120 * 120 * scaleX * scaleY) return bestIdx;
  return -1;
}

/**
 * Find the nearest path index to a given ref-space position
 */
function findNearestPathIndex(x, y, pathPoints) {
  let bestDist = Infinity;
  let bestIdx = 0;
  for (let i = 0; i < pathPoints.length; i += 10) {
    const dx = pathPoints[i].x - x;
    const dy = pathPoints[i].y - y;
    const d = dx * dx + dy * dy;
    if (d < bestDist) {
      bestDist = d;
      bestIdx = i;
    }
  }
  return bestIdx;
}
