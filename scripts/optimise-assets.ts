/**
 * npm run assets
 *
 * assets-src/<scene>/**\/*.{glb,gltf}  ->  public/models/<scene>/<name>.glb
 *   dedup, prune, weld, resample, colour textures -> KTX2 ETC1S, data textures -> KTX2 UASTC,
 *   geometry -> Meshopt.
 * assets-src/wood/  ->  public/textures/grain/*.avif (real wood scans, scripts/lib/woodScans.ts).
 * Then measures everything that ships per scene (public/{models,textures,hdri}/<scene>/), plus
 * every image sequence (public/sequences/<id>) and splat (public/splats/<id>) per tier, writes
 * reports/assets-report.json, prints tables, and exits 1 if anything is over scripts/budgets.json
 * or a sequence / splat source is missing from assets-src/LICENSES.md.
 * Sequences and splats are built by scripts/encode-sequence.ts and scripts/prepare-splat.ts.
 */
import { mkdirSync, readFileSync, readdirSync, statSync, writeFileSync, existsSync } from 'node:fs';
import { basename, dirname, extname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { NodeIO, type Document, type ILogger, Logger } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, meshopt, prune, resample, weld } from '@gltf-transform/functions';
import { checkKTXSoftware, Mode, toktx } from '@gltf-transform/cli';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import sharp from 'sharp';
import {
  budgetsSchema,
  checkBudgets,
  formatKB,
  sceneBudgetKB,
  type SceneReport,
  type TextureInfo,
} from './lib/budgets';
import {
  checkMedia,
  measureSequences,
  measurePhotos,
  measureSplats,
  mediaBudgetsSchema,
  photoSetDirs,
  MEDIA_TIERS,
} from './lib/media';
import { buildWoodScans } from './lib/woodScans';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const SRC_DIR = join(root, 'assets-src');
const PUBLIC_DIR = join(root, 'public');
/** Folders under public/ whose <scene>/ subfolders count toward that scene's budget. */
const SHIPPED_DIRS = ['models', 'textures', 'hdri'] as const;
const REPORT_PATH = join(root, 'reports', 'assets-report.json');
/** Manifest of the wood scans (mean colours, pith), read by the wood grain shader. */
const SCAN_MANIFEST = join(root, 'src', 'three', 'materials', 'woodGrain', 'scan-manifest.json');
const MODEL_EXTENSIONS = new Set(['.glb', '.gltf']);
/** assets-src folders that are sources for other scripts, not scenes of models to optimise. */
const SOURCE_ONLY = new Set([
  'wood',
  'hdri',
  'scans',
  'footage',
  'elements',
  'splats',
  'grade',
  'photos',
]);
/** Texture slots compressed as colour (ETC1S, smaller) vs data (UASTC, higher fidelity). */
const COLOUR_SLOTS = /^(baseColorTexture|emissiveTexture|diffuseTexture|sheenColorTexture)$/;
const DATA_SLOTS = /^(?!baseColorTexture$|emissiveTexture$|diffuseTexture$|sheenColorTexture$).*/;

const budgets = budgetsSchema.parse(
  JSON.parse(readFileSync(join(root, 'scripts', 'budgets.json'), 'utf8')),
);

function walk(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) return walk(full);
    return entry.name.startsWith('.') ? [] : [full];
  });
}

function sceneDirs(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true })
    .filter((e) => e.isDirectory() && !e.name.startsWith('.'))
    .map((e) => e.name);
}

function textureInfo(doc: Document): TextureInfo[] {
  return doc
    .getRoot()
    .listTextures()
    .map((tex) => {
      const size = tex.getSize() ?? [0, 0];
      return {
        name: tex.getName() || tex.getURI() || 'texture',
        width: size[0],
        height: size[1],
        bytes: tex.getImage()?.byteLength ?? 0,
      };
    });
}

async function optimiseModel(
  io: NodeIO,
  file: string,
  outFile: string,
  logger: ILogger,
): Promise<void> {
  const doc = await io.read(file);
  doc.setLogger(logger);
  await doc.transform(dedup(), prune(), weld(), resample());

  const hasTextures = doc.getRoot().listTextures().length > 0;
  if (hasTextures) {
    await checkKTXSoftware(logger).catch(() => {
      throw new Error(
        `${relative(root, file)} has textures, but KTX-Software (toktx/ktx) is not installed.\n` +
          '  Install it from https://github.com/KhronosGroup/KTX-Software/releases and re-run npm run assets.',
      );
    });
    const resize: [number, number] = [budgets.maxTextureSize, budgets.maxTextureSize];
    await doc.transform(
      toktx({ encoder: sharp, mode: Mode.ETC1S, slots: COLOUR_SLOTS, resize }),
      toktx({ encoder: sharp, mode: Mode.UASTC, slots: DATA_SLOTS, resize }),
    );
  }

  await doc.transform(meshopt({ encoder: MeshoptEncoder, level: 'medium' }), prune());
  mkdirSync(dirname(outFile), { recursive: true });
  await io.write(outFile, doc);
}

/** Photo-set folders (public/textures/<scene> with a "photos" manifest) are media, not scene textures. */
const PHOTO_DIRS = photoSetDirs(PUBLIC_DIR);

async function measureScene(io: NodeIO, scene: string): Promise<SceneReport> {
  const files = SHIPPED_DIRS.flatMap((d) => walk(join(PUBLIC_DIR, d, scene))).filter(
    (f) => !PHOTO_DIRS.some((dir) => f.startsWith(`${dir}/`)),
  );
  const report: SceneReport = {
    scene,
    files: [],
    geometryBytes: 0,
    textureBytes: 0,
    otherBytes: 0,
    totalBytes: 0,
    textures: [],
  };
  for (const file of files) {
    const bytes = statSync(file).size;
    report.files.push({ path: relative(root, file), bytes });
    report.totalBytes += bytes;
    if (extname(file) === '.glb') {
      const doc = await io.read(file);
      const textures = textureInfo(doc);
      const texBytes = textures.reduce((sum, t) => sum + t.bytes, 0);
      report.textures.push(...textures);
      report.textureBytes += texBytes;
      report.geometryBytes += bytes - texBytes;
    } else if (/\.(ktx2|png|jpe?g|webp|avif|hdr|exr)$/i.test(file)) {
      report.textureBytes += bytes;
    } else {
      report.otherBytes += bytes;
    }
  }
  return report;
}

async function main(): Promise<void> {
  await MeshoptEncoder.ready;
  await MeshoptDecoder.ready;
  const io = new NodeIO()
    .registerExtensions(ALL_EXTENSIONS)
    .registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
  const logger = new Logger(Logger.Verbosity.WARN);

  const sourceScenes = sceneDirs(SRC_DIR).filter((d) => !SOURCE_ONLY.has(d));
  let optimised = 0;
  for (const scene of sourceScenes) {
    for (const file of walk(join(SRC_DIR, scene)).filter((f) => MODEL_EXTENSIONS.has(extname(f)))) {
      const out = join(PUBLIC_DIR, 'models', scene, `${basename(file, extname(file))}.glb`);
      console.log(`optimise ${relative(root, file)} -> ${relative(root, out)}`);
      await optimiseModel(io, file, out, logger);
      optimised += 1;
    }
  }

  // Real wood scans (assets-src/wood) -> public/textures/grain, plus their manifest.
  await buildWoodScans(root, SCAN_MANIFEST);

  // Scenes are the folders that ship something; source-only folders (wood, hdri) are not scenes.
  const shippedScenes = new Set([...SHIPPED_DIRS.flatMap((d) => sceneDirs(join(PUBLIC_DIR, d)))]);
  const reports: SceneReport[] = [];
  for (const scene of [...shippedScenes].sort()) reports.push(await measureScene(io, scene));

  const violations = checkBudgets(reports, budgets);

  // Sequences and splats: per tier (a visitor downloads one), and their licences.
  const media = [
    ...measureSequences(PUBLIC_DIR),
    ...measureSplats(PUBLIC_DIR),
    ...measurePhotos(PUBLIC_DIR),
  ];
  const mediaBudgets = mediaBudgetsSchema.parse(
    JSON.parse(readFileSync(join(root, 'scripts', 'budgets.json'), 'utf8')).media,
  );
  const mediaProblems = checkMedia(
    media,
    mediaBudgets,
    readFileSync(join(SRC_DIR, 'LICENSES.md'), 'utf8'),
  );
  mkdirSync(dirname(REPORT_PATH), { recursive: true });
  writeFileSync(
    REPORT_PATH,
    JSON.stringify(
      { generatedAt: new Date().toISOString(), budgets, reports, violations, media, mediaProblems },
      null,
      2,
    ),
  );

  console.log(`\nOptimised ${optimised} model(s). Size report (${relative(root, REPORT_PATH)}):`);
  if (reports.length === 0) {
    console.log('  0 scenes with assets, all within budget.');
  } else {
    console.table(
      reports.map((r) => ({
        scene: r.scene,
        geometry: formatKB(r.geometryBytes),
        textures: formatKB(r.textureBytes),
        other: formatKB(r.otherBytes),
        total: formatKB(r.totalBytes),
        budget: `${sceneBudgetKB(budgets, r.scene)} KB`,
      })),
    );
  }

  if (media.length > 0) {
    console.log('\nSequences, splats and photo sets (per tier; a visitor downloads one):');
    console.table(
      media.flatMap((m) =>
        MEDIA_TIERS.map((t) => ({
          kind: m.kind + (m.baked ? ' (baked)' : ''),
          id: m.id,
          tier: t,
          [m.kind === 'sequence' ? 'frames' : m.kind === 'photos' ? 'photos' : 'splats']:
            m.units[t].toLocaleString('en'),
          size: formatKB(m.bytes[t]),
          ...(m.firstPassBytes ? { 'first pass (1/8)': formatKB(m.firstPassBytes[t]) } : {}),
        })),
      ),
    );
  }

  if (violations.length > 0 || mediaProblems.length > 0) {
    console.error('\nOver budget or unlicensed:');
    for (const v of violations) console.error(`  ${v.scene}: ${v.message}`);
    for (const m of mediaProblems) console.error(`  ${m}`);
    process.exit(1);
  }
  console.log('All scenes, sequences, splats and photo sets within budget and licensed.');
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
