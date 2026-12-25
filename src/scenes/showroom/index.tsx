'use client';

import { Suspense, useEffect, useRef } from 'react';
import type { Group } from 'three';
import { useAppStore } from '@/store/useAppStore';
import { GRAIN_SURFACE } from '@/story/timeline';
import { registerRoomLayer, requestWarmup } from '@/three/post/worlds';
import { WorldRoot } from '@/three/post/WorldRoot';
import { TIER_SETTINGS } from '@/three/quality/tiers';
import { SHOWROOM_TIERS } from './config';
import { Furniture } from './Furniture';
import { Inspector } from './inspect/Inspector';
import { ROOMS, type RoomPlan } from './layout';
import { RoomPhoto, useRoomPhoto } from './RoomPhoto';
import { ShowroomLight } from './ShowroomLight';

/**
 * One room: its photo, light and furniture, registered as a room layer, so the renderer draws it
 * alone, with its own reflections (worlds.ts). Its shaders compile before it is first shown.
 */
function ShowroomRoom({
  room,
  shadows,
  shadowMapSize,
  cardScale,
}: {
  room: RoomPlan;
  shadows: boolean;
  shadowMapSize: number;
  cardScale: number;
}) {
  const group = useRef<Group>(null);
  const photo = useRoomPhoto(room);
  useEffect(() => {
    if (!group.current) return;
    const off = registerRoomLayer(room.index, {
      root: group.current,
      environment: photo?.env ?? null,
      environmentIntensity: room.photo.envIntensity,
    });
    requestWarmup('showroom');
    return off;
  }, [room, photo]);
  return (
    <group ref={group} name={`room-${room.branch.slug}`}>
      {photo && (
        <RoomPhoto room={room} map={photo.map} shadows={shadows} shadowMapSize={shadowMapSize} />
      )}
      <Suspense fallback={null}>
        <Furniture room={room} cardScale={cardScale} />
      </Suspense>
    </group>
  );
}

/**
 * Scene 5: the showrooms, one room per branch in branches.ts, side by side (layout.ts). Each is a
 * real room photographed in 360 (RoomPhoto), furnished at real scale. The first is the hero
 * dining room, built around the very table the workshop made, in the same spot (a group at
 * GRAIN_SURFACE, the workshop frame), so the table never moves: at the table hand-over the
 * renderer grows this world out of the oiled top (StoryRenderer, TABLE_HANDOVER). The camera then
 * walks sideways from room to room; at each doorway the next room's picture crossfades in. Only
 * the room the walk is nearest to and its neighbours are mounted; the others unload (and free
 * their GPU memory).
 */
export default function ShowroomScene() {
  const tier = useAppStore((s) => s.tier);
  const current = useAppStore((s) => s.room);
  const t = SHOWROOM_TIERS[tier];
  const shadows = TIER_SETTINGS[tier].shadows && t.shadows;
  return (
    <WorldRoot id="showroom">
      <group position={GRAIN_SURFACE}>
        <ShowroomLight />
        <Inspector />
        {ROOMS.filter((r) => Math.abs(r.index - current) <= 1).map((room) => (
          <ShowroomRoom
            key={room.branch.slug}
            room={room}
            shadows={shadows}
            shadowMapSize={t.shadowMapSize}
            cardScale={t.cardScale}
          />
        ))}
      </group>
    </WorldRoot>
  );
}
