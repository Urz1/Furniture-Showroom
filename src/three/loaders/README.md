# Loading without hitches

Everything here keeps loading work off the frames the visitor sees. All values are in
`STREAMING` (`src/three/config.ts`).

## Rules for scene code

- **Images:** load with `BitmapTextureLoader`, never `TextureLoader`. It decodes off the main
  thread (createImageBitmap); a plain `<img>` decodes on upload, 200-360 ms each (measured).
- **Textures a material already draws:** set colour space, filters and wrap first, then
  `await uploadAsync(tex)` and only then bind the texture. If you bind it earlier, three uploads it
  whole on the next frame.
- **Textures for a scene that isn't on screen yet:** `queueUpload(tex)` is enough.
- **HDR environments:** load with `loadHDR(url)`, which parses in a worker. Build the PMREM inside
  `queueGpuWork(job)`, so each room light builds on a frame of its own.
- **Workers that import three:** import `./workerWindow` first. Next compiles `typeof window` to
  `"object"`, even in workers, so three's guarded `window.__THREE__` check throws while the
  worker loads. That error never reaches `worker.onerror`. Also post `{ ready: true }` from the
  worker: `loadHDR` falls back to the main thread if the ready message is late
  (`workerReadySeconds`).

## What runs each frame (StoryRenderer)

1. **One step of loading work, or nothing.** The step is either one GPU job, or one upload step.
   An upload step is a whole small texture, or one strip (`stripPixels`) of a big image. A
   multi-pass frame that is already over `busyFrameSeconds` (the dive, a hand-over) skips the
   step.
   - **Why strips:** a whole 2048² copy blocked 20-175 ms on an integrated GPU, in every format
     tried. A strip of 2048 × 256 takes 3-6 ms.
   - **How:** three allocates the texture with `source.dataReady = false`, so the bookkeeping,
     sampler and dispose stay three's. The rows then go up with `UNPACK_SKIP_ROWS`, and the
     mipmaps are built after the last strip.
2. **The shader warm-up** (`warmUp`).
   - Each world compiles on a frame of its own, then renders once into a 1×1 target, which also
     compiles the shadow programs. The render waits until uploads are idle and
     `warmRenderDelaySeconds` have passed.
   - On multi-pass frames without `KHR_parallel_shader_compile`, only worlds being drawn are
     warmed. A world mounted ahead waits for a calm frame.

## The poster gate (SettleGate)

The canvas stays at opacity 0, over the static poster, until three things are true: a world is
registered, nothing is warming or queued, and `settleFrames` frames in a row have been smooth.
After `settleTimeoutSeconds` it shows regardless.

While the canvas is hidden, `SceneSwitch` looks ahead at once instead of waiting
`LOOKAHEAD_DELAY_SECONDS`. So the next scenes compile and upload behind the poster too, and the
first visible frames are smooth.

## Measuring

The probes run headless Chromium on the real GPU with
`--use-angle=vulkan --enable-features=Vulkan --enable-gpu --ignore-gpu-blocklist`, against
`next start`.

- `window.__render.uploadsQueued` shows the queue.
- `warmups` and `warmRenders` count warm-ups.

That headless build has no `KHR_parallel_shader_compile`, so its compile stalls are pessimistic
compared with desktop Chrome.
