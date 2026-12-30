'use client';

import { useFrame } from '@react-three/fiber';
import { grainDriverActive, writeGrainSlice } from '@/scenes/grain/GrainDriver';
import { useAppStore } from '@/store/useAppStore';
import { GRAIN_SURFACE } from '@/story/timeline';
import { WorldRoot } from '@/three/post/WorldRoot';
import { isTouchScreen } from '@/three/quality/touch';
import { TIER_SETTINGS, TOUCH_SETTINGS, type Tier } from '@/three/quality/tiers';
import { Bench } from './Bench';
import { Clamps } from './Clamps';
import { Diagram } from './Diagram';
import { OilPair } from './OilPair';
import { OilPass } from './OilPass';
import { WORKSHOP_TIERS } from './config';
import { HeroBoard, Offcut } from './Plank';
import { Saw } from './Saw';
import { WorkshopElements } from './WorkshopElements';
import { TableParts } from './TableParts';
import { WorkshopLight } from './WorkshopLight';
import { WorkshopSet } from './WorkshopSet';
import { WorkshopSound } from './WorkshopSound';

/**
 * Scene 3 (progress 0.26-0.56). First half: the plank drops onto the bench, the clamps tighten
 * and the scroll drives the saw through it, throwing sawdust. Second half: the long piece rises
 * into an exploded hero table the visitor can orbit, the parts assemble (legs, aprons, top) and a
 * cloth oils the top. Everything sits in a group at GRAIN_SURFACE, so the plank's top face is the
 * forest's cut face (the grain hand-over). The workshop is a world root, shown once the grain
 * wipes in; the hero table (long piece, the other parts, the oil) is a root of its own, which
 * also joins the showroom, so the same table is in both rooms (the table hand-over).
 */
/** Keeps the hero wood's slice on the story while the grain scene is not loaded (a jump past it). */
function HeroGrain() {
  useFrame(() => {
    if (!grainDriverActive()) writeGrainSlice();
  });
  return null;
}

export default function WorkshopScene() {
  const tier = useAppStore((s) => s.tier);
  const t = WORKSHOP_TIERS[tier];
  // Touch screens draw the workshop without live shadows (TOUCH_SETTINGS).
  const shadows =
    TIER_SETTINGS[tier].shadows && t.shadows && (TOUCH_SETTINGS.workshopShadows || !isTouchScreen());
  return (
    <>
      {/* The hero table: drawn with the workshop and, after the table hand-over, the showroom. */}
      <WorldRoot id="hero">
        <HeroGrain />
        <group position={GRAIN_SURFACE}>
          <HeroBoard />
          <TableParts />
          <OilPass tier={tier} />
          <OilPair />
        </group>
      </WorldRoot>
      <Workshop tier={tier} shadows={shadows} />
    </>
  );
}

function Workshop({ tier, shadows }: { tier: Tier; shadows: boolean }) {
  return (
    <WorldRoot id="workshop">
      <group position={GRAIN_SURFACE}>
        <WorkshopLight shadows={shadows} />
        <WorkshopSet shadows={shadows} />
        <Bench />
        <Offcut />
        <Clamps />
        <Saw />
        <WorkshopElements tier={tier} />
        <Diagram />
      </group>
      <WorkshopSound />
    </WorldRoot>
  );
}
