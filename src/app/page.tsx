import { brand } from '@/content/brand';
import { copy } from '@/content/copy';
import { DemoLabel } from '@/ui/DemoLabel';
import { InspectCard, type InspectPiece } from '@/ui/InspectCard';
import { branches } from '@/content/branches';
import {
  formatAvailability,
  formatHours,
  formatPrice,
  formatSize,
  formatWood,
} from '@/content/format';
import { directionsUrl } from '@/scenes/city/project';
import { CityMarkers, type CityMarker } from '@/ui/CityMarkers';
import { Contact } from '@/ui/Contact';
import { products } from '@/content/products';
import { OrbitHint } from '@/ui/OrbitHint';
import { Poster } from '@/ui/Poster';
import { ProgressLine } from '@/ui/ProgressLine';
import { RoomOverlay } from '@/ui/RoomOverlay';
import { SceneMount } from '@/ui/SceneMount';
import { SkipStory } from '@/ui/SkipStory';
import { SoundToggle } from '@/ui/SoundToggle';
import { StoryLines } from '@/ui/StoryLines';
import { StoryMount } from '@/ui/StoryMount';
import { StorySpacer } from '@/ui/StorySpacer';
import { Wordmark } from '@/ui/Wordmark';

/** Every piece as the inspect card shows it, formatted here on the server. */
const INSPECT_PIECES: InspectPiece[] = products.map((p) => {
  const branch = branches.find((b) => b.slug === p.branch);
  return {
    slug: p.slug,
    name: p.name,
    category: p.category || null,
    wood: formatWood(p) || null,
    size: { cm: formatSize(p, 'cm'), in: formatSize(p, 'in') },
    finish: p.finish || null,
    price: formatPrice(p.priceEtb),
    availability: formatAvailability(p),
    branch: branch ? { slug: branch.slug, name: branch.name } : null,
  };
});

/** The branch markers on the city map, formatted here on the server. */
const CITY_MARKERS: CityMarker[] = branches.map((b) => ({
  slug: b.slug,
  name: b.name,
  area: b.area,
  address: b.address,
  hours: formatHours(b),
  directions: directionsUrl(b.coordinates),
}));

export default function HomePage() {
  return (
    <>
      <Poster />
      <SceneMount />
      <StoryMount />
      <header className="story-header">
        <Wordmark />
        <div className="header-actions">
          <SoundToggle {...copy.sound} />
          <SkipStory label={copy.skipStory} />
        </div>
      </header>
      <main>
        <h1 className="sr-only">
          {brand.name}: {brand.tagline}
        </h1>
        <StoryLines />
        <RoomOverlay />
        <StorySpacer />
        <Contact />
      </main>
      <CityMarkers
        markers={CITY_MARKERS}
        text={copy.city}
        phone={{
          display: brand.contact.phoneDisplay,
          // Demo numbers are never a working tel: link (CLAUDE.md, Demo mode).
          href: brand.contact.phoneIsDemo
            ? null
            : `tel:${brand.contact.phoneDisplay.replace(/[^+\d]/g, '')}`,
        }}
      />
      <InspectCard pieces={INSPECT_PIECES} text={copy.inspect} email={brand.contact.email} />
      <OrbitHint text={copy.orbitHint} />
      <ProgressLine label={copy.progressLabel} />
      <div className="veil" data-story-veil aria-hidden="true" />
      <DemoLabel />
    </>
  );
}
