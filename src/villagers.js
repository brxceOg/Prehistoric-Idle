import { cellAt } from "./world.js";

const DIRECTIONS = ["south", "north", "west", "east"];

function canOccupy(world, x, y) {
  const radius = 0.18;
  for (const [ox, oy] of [[0, 0], [-radius, 0], [radius, 0], [0, -radius], [0, radius]]) {
    const cell = cellAt(world, Math.floor(x + ox), Math.floor(y + oy));
    if (!cell || cell.movementCost === Infinity || cell.buildingId) return false;
  }
  return true;
}

function makeVillager(id, species, x, y, phase) {
  return { id, species, x, y, homeX: x, homeY: y, vx: 0, vy: 0, target: null,
    state: "idle", action: null, facing: "south", phase, nextDecision: 0, animationTime: 0 };
}

export function createVillagers() {
  return [
    makeVillager(1, "male", 31.15, 31.1, 0),
    makeVillager(2, "female", 32.45, 31.5, 1.7)
  ];
}

function chooseDestination(villager, world, now) {
  for (let attempt = 0; attempt < 14; attempt++) {
    const angle = Math.random() * Math.PI * 2;
    const distance = 1.1 + Math.random() * 2.5;
    const x = villager.homeX + Math.cos(angle) * distance;
    const y = villager.homeY + Math.sin(angle) * distance;
    if (Math.hypot(x - villager.x, y - villager.y) < 0.7) continue;
    if (canOccupy(world, x, y)) {
      villager.target = { x, y };
      villager.nextDecision = now;
      return;
    }
  }
  villager.target = null;
  villager.nextDecision = now + 900;
}

export function updateVillagers(villagers, world, deltaSeconds, now) {
  const dt = Math.min(0.05, Math.max(0, deltaSeconds));
  for (const villager of villagers) {
    if (!villager.target && now >= villager.nextDecision) chooseDestination(villager, world, now);
    if (!villager.target) {
      const driftX = villager.x + villager.vx * dt;
      const driftY = villager.y + villager.vy * dt;
      if (canOccupy(world, driftX, driftY)) { villager.x = driftX; villager.y = driftY; }
      else { villager.vx = 0; villager.vy = 0; }
      const drag = Math.exp(-8 * dt);
      villager.vx *= drag; villager.vy *= drag;
      villager.state = Math.hypot(villager.vx, villager.vy) > 0.02 ? "move" : "idle";
      if (villager.state === "move") {
        villager.facing = Math.abs(villager.vx) > Math.abs(villager.vy)
          ? (villager.vx < 0 ? "west" : "east")
          : (villager.vy > 0 ? "south" : "north");
      }
      villager.animationTime += dt;
      continue;
    }

    const dx = villager.target.x - villager.x, dy = villager.target.y - villager.y;
    const distance = Math.hypot(dx, dy);
    if (distance < 0.11) {
      villager.target = null;
      villager.nextDecision = now + 700 + Math.random() * 1500;
      continue;
    }

    const speed = Math.min(1.05, Math.sqrt(distance) * 1.35);
    const desiredX = dx / distance * speed, desiredY = dy / distance * speed;
    const blend = 1 - Math.exp(-5.5 * dt);
    const nextVx = villager.vx + (desiredX - villager.vx) * blend;
    const nextVy = villager.vy + (desiredY - villager.vy) * blend;
    const nextX = villager.x + nextVx * dt, nextY = villager.y + nextVy * dt;

    if (canOccupy(world, nextX, nextY)) {
      villager.x = nextX; villager.y = nextY;
      villager.vx = nextVx; villager.vy = nextVy;
    } else {
      villager.vx *= 0.25; villager.vy *= 0.25;
      villager.target = null;
      villager.nextDecision = now + 500;
    }

    if (Math.abs(villager.vx) > 0.02 || Math.abs(villager.vy) > 0.02) {
      villager.state = "move";
      villager.facing = Math.abs(villager.vx) > Math.abs(villager.vy)
        ? (villager.vx < 0 ? "west" : "east")
        : (villager.vy > 0 ? "south" : "north");
    } else villager.state = "idle";
    villager.animationTime += dt;
  }
}

export function directionRow(direction) {
  return Math.max(0, DIRECTIONS.indexOf(direction));
}

