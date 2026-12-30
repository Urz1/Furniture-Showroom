'use client';

import { Canvas } from '@react-three/fiber';
import dynamic from 'next/dynamic';
import { useEffect, useState } from 'react';
import { capTier, savedCap } from './quality/governor';
import { AgXToneMapping } from 'three';
import { MacroLight } from '@/scenes/grain/MacroLight';
import { useAppStore } from '@/store/useAppStore';
import { CameraRig } from '@/story/CameraRig';
import { SceneSwitch } from '@/story/SceneSwitch';
import { CAMERA_KEYFRAMES } from '@/story/timeline';
import { Atmosphere } from './Atmosphere';
import { StoryRenderer } from './post/StoryRenderer';
import { CANVAS_CONFIG, CONTEXT_LOSS, DEBUG_QUERY_PARAM } from './config';
import { SettleGate } from './loaders/SettleGate';
import { AdaptiveResolution } from './quality/AdaptiveResolution';
import { detectTier, detectTierSync } from './quality/detectTier';
import { TIER_SETTINGS } from './quality/tiers';

/** Debug-only pieces load only with ?debug. */
const DebugPanel = dynamic(() => import('./DebugPanel'), { ssr: false });
const DebugProbe = dynamic(() => import('./DebugProbe'), { ssr: false });
const FreeCamera = dynamic(() => import('./FreeCamera'), { ssr: false });

const first = CAMERA_KEYFRAMES[0]!;

export default function Experience() {
  const tier = useAppStore((s) => s.tier);
  const setTier = useAppStore((s) => s.setTier);
  const setCanvasReady = useAppStore((s) => s.setCanvasReady);
  const setSceneSettled = useAppStore((s) => s.setSceneSettled);
  // Bumped after a lost context: a new key builds a fresh canvas and renderer.
  const [generation, setGeneration] = useState(0);
  const freeCamera = useAppStore((s) => s.freeCamera);
  const shown = useAppStore((s) => s.canvasReady && s.storyReady && s.sceneSettled);
  const [debug] = useState(() =>
    new URLSearchParams(window.location.search).has(DEBUG_QUERY_PARAM),
  );
  // Automated tests read renderer stats without the panel covering their screenshots.
  const [probe] = useState(() => debug || navigator.webdriver);

  useEffect(() => {
    const search = window.location.search;
    const sync = detectTierSync(search);
    if (sync) {
      setTier(sync.tier, sync.source);
      return;
    }
    let alive = true;
    void detectTier(search).then((decision) => {
      if (!alive) return;
      // A step down earlier in this visit (src/three/quality/governor.ts) holds.
      const cap = savedCap();
      const tier = capTier(decision.tier, cap);
      setTier(tier, tier === decision.tier ? decision.source : 'governor');
    });
    return () => {
      alive = false;
    };
  }, [setTier]);

  const settings = TIER_SETTINGS[tier];

  return (
    <>
      <Canvas
        key={generation}
        className="scene-canvas"
        data-shown={shown}
        dpr={settings.dpr}
        // PCF with a blur radius (three r182 deprecates PCFSoft); radius is set per light.
        shadows={settings.shadows ? 'percentage' : false}
        camera={{ ...CANVAS_CONFIG.camera, position: first.position, fov: first.fov }}
        gl={{ antialias: settings.antialias, powerPreference: 'high-performance' }}
        onCreated={({ gl }) => {
          gl.toneMapping = AgXToneMapping;
          // Checking shader logs blocks until each program links (a stall on every first use);
          // keep it for development only.
          gl.debug.checkShaderErrors = process.env.NODE_ENV !== 'production';
          const canvas = gl.domElement;
          let timer = 0;
          const remount = () => {
            window.clearTimeout(timer);
            canvas.removeEventListener('webglcontextrestored', remount);
            setGeneration((g) => g + 1);
          };
          canvas.addEventListener(
            'webglcontextlost',
            () => {
              // The poster covers the blank canvas until the new one has settled.
              setCanvasReady(false);
              setSceneSettled(false);
              canvas.addEventListener('webglcontextrestored', remount);
              timer = window.setTimeout(remount, CONTEXT_LOSS.remountSeconds * 1000);
            },
            { once: true },
          );
          setCanvasReady(true);
        }}
      >
        <Atmosphere />
        {/* Always mounted (dimmed to 0 outside the dive): a constant light count, no recompiles. */}
        <MacroLight />
        <CameraRig />
        <SceneSwitch />
        {/* Owns the render: direct to screen, or the grain hand-over / macro DoF passes. */}
        <StoryRenderer />
        <AdaptiveResolution />
        <SettleGate />
        {probe && <DebugProbe />}
        {debug && freeCamera && <FreeCamera />}
      </Canvas>
      {debug && <DebugPanel />}
    </>
  );
}
