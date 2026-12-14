import { AABB2D, EntityRecord, GAME_CONSTANTS } from '../types/game';

/**
 * Pure 2.5D (X-Z plane) AABB overlap check.
 */
export function checkAABBOverlap(a: AABB2D, b: AABB2D): boolean {
  return (
    Math.abs(a.x - b.x) < a.halfWidth + b.halfWidth &&
    Math.abs(a.z - b.z) < a.halfLength + b.halfLength
  );
}

/**
 * Builds the forgiving player hitbox (85% of visual dimensions per arcade rules).
 */
export function getPlayerHitbox(x: number, z: number): AABB2D {
  return {
    x,
    z,
    halfWidth:
      (GAME_CONSTANTS.PLAYER_VISUAL_WIDTH *
        GAME_CONSTANTS.PLAYER_HITBOX_SCALE) /
      2,
    halfLength:
      (GAME_CONSTANTS.PLAYER_VISUAL_LENGTH *
        GAME_CONSTANTS.PLAYER_HITBOX_SCALE) /
      2,
  };
}

/**
 * Slightly generous refuel pickup box so flying cleanly over a FUEL depot feels responsive.
 */
export function getPlayerRefuelBox(x: number, z: number): AABB2D {
  return {
    x,
    z,
    halfWidth: GAME_CONSTANTS.PLAYER_VISUAL_WIDTH * 0.52,
    halfLength: GAME_CONSTANTS.PLAYER_VISUAL_LENGTH * 0.55,
  };
}

export interface PlayerCollisionResult {
  crashedWall: boolean;
  crashedEntity: EntityRecord | null;
  refuelingDepot: EntityRecord | null;
}

export interface MissileHitResult {
  missileIndex: number;
  entity: EntityRecord | null;
  hitWall: boolean;
}

export interface WallQueryTarget {
  isPointInWall(x: number, z: number, halfWidth: number): boolean;
}

export interface ActiveMissileBox {
  index: number;
  x: number;
  z: number;
  halfWidth: number;
  halfLength: number;
}

export class CollisionSystem {
  public checkPlayerCollisions(
    playerX: number,
    playerZ: number,
    wallQuery: WallQueryTarget,
    entities: readonly EntityRecord[]
  ): PlayerCollisionResult {
    const hitbox = getPlayerHitbox(playerX, playerZ);
    const refuelBox = getPlayerRefuelBox(playerX, playerZ);

    const crashedWall = wallQuery.isPointInWall(
      hitbox.x,
      hitbox.z,
      hitbox.halfWidth
    );

    if (crashedWall) {
      return {
        crashedWall: true,
        crashedEntity: null,
        refuelingDepot: null,
      };
    }

    let refuelingDepot: EntityRecord | null = null;

    for (let i = 0; i < entities.length; i++) {
      const entity = entities[i];
      if (!entity.alive) continue;

      // Fast Z broadphase skip
      if (Math.abs(entity.z - playerZ) > 10) continue;

      const entityBox: AABB2D = {
        x: entity.x,
        z: entity.z,
        halfWidth: entity.halfWidth,
        halfLength: entity.halfLength,
      };

      if (entity.type === 'FUEL') {
        if (checkAABBOverlap(refuelBox, entityBox)) {
          refuelingDepot = entity;
        }
        continue;
      }

      if (checkAABBOverlap(hitbox, entityBox)) {
        return {
          crashedWall: false,
          crashedEntity: entity,
          refuelingDepot: null,
        };
      }
    }

    return {
      crashedWall: false,
      crashedEntity: null,
      refuelingDepot,
    };
  }

  public checkMissileCollisions(
    missiles: readonly ActiveMissileBox[],
    wallQuery: WallQueryTarget,
    entities: readonly EntityRecord[]
  ): MissileHitResult[] {
    const hits: MissileHitResult[] = [];

    for (let m = 0; m < missiles.length; m++) {
      const missile = missiles[m];
      const mBox: AABB2D = {
        x: missile.x,
        z: missile.z,
        halfWidth: missile.halfWidth,
        halfLength: missile.halfLength,
      };

      let hitEntity: EntityRecord | null = null;
      for (let i = 0; i < entities.length; i++) {
        const entity = entities[i];
        if (!entity.alive) continue;
        if (Math.abs(entity.z - missile.z) > 8) continue;

        const entityBox: AABB2D = {
          x: entity.x,
          z: entity.z,
          halfWidth: entity.halfWidth + 0.25, // slight arcade generosity for shots
          halfLength: entity.halfLength + 0.3,
        };

        if (checkAABBOverlap(mBox, entityBox)) {
          hitEntity = entity;
          break;
        }
      }

      if (hitEntity) {
        hits.push({
          missileIndex: missile.index,
          entity: hitEntity,
          hitWall: false,
        });
        continue;
      }

      // Check canyon wall / island impact (missiles stop on terrain)
      if (wallQuery.isPointInWall(missile.x, missile.z, missile.halfWidth)) {
        hits.push({
          missileIndex: missile.index,
          entity: null,
          hitWall: true,
        });
      }
    }

    return hits;
  }
}
