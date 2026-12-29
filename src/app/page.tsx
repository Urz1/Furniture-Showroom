import { brand } from '@/content/brand';
import { copy } from '@/content/copy';
import { DemoLabel } from '@/ui/DemoLabel';
import { InspectCard, type InspectPiece } from '@/ui/InspectCard';
import { branchName, mappedBranches } from '@/content/branches';
import { known } from '@/content/fill';
import { formatHours } from '@/content/format';
import { pieceKind, stagingPieces, stagingRooms } from '@/content/staging';
import type { Category, RoomTheme } from '@/content/schemas';
import { directionsUrl } from '@/scenes/city/project';
import { CityMarkers, type CityMarker } from '@/ui/CityMarkers';
import { RealMap } from '@/ui/RealMap';
import { CollectionsLink } from '@/ui/CollectionsLink';
import { Contact } from '@/ui/Contact';
import { OrbitHint } from '@/ui/OrbitHint';
import { Poster } from '@/ui/Poster';
import { ProgressLine } from '@/ui/ProgressLine';
import { RoomOverlay } from '@/ui/RoomOverlay';
import { SceneMount } from '@/ui/SceneMount';
import { SkipStory } from '@/ui/SkipStory';
import { ContinueButton } from '@/ui/ContinueButton';
import { SoundToggle } from '@/ui/SoundToggle';
import { StoryLines } from '@/ui/StoryLines';
import { StoryOpening } from '@/ui/StoryOpening';
import { StoryMount } from '@/ui/StoryMount';
import { StorySpacer } from '@/ui/StorySpacer';
import { MaikaLogo } from '@/ui/MaikaLogo';

/**
 * The 3D pieces as the inspect card shows them. They are staging (set dressing for the story),
 * so the card names their kind only: no wood, size, price or showroom is claimed for them.
 */
/** Which room of Maika's real pieces (/collections) each staged room points to. */
const ROOM_FOR_THEME: Record<RoomTheme, Category> = {
  dining: 'dining',
  living: 'living',
  bedroom: 'closets',
  office: 'office',
};
const themeOf = (room: string) => stagingRooms.find((r) => r.slug === room)?.theme;

const INSPECT_PIECES: InspectPiece[] = stagingPieces.map((p) => {
  const theme = themeOf(p.room);
  return {
    slug: p.slug,
    name: pieceKind(p),
    category: null,
    wood: null,
    size: null,
    finish: null,
    price: null,
    availability: null,
    branch: null,
    room: theme
      ? { href: `/collections#room-${ROOM_FOR_THEME[theme]}`, label: copy.pieces.seeRoom }
      : null,
  };
});

/** The showrooms on the city map (only those whose location is known), formatted on the server. */
const CITY_MARKERS: CityMarker[] = mappedBranches.map((b) => ({
  slug: b.slug,
  name: branchName(b),
  area: known(b.area) ?? '',
  address: known(b.address) ?? '',
  hours: formatHours(b),
  directions: directionsUrl(b.coordinates),
}));

/** The phone as text (a tel: link only for a real number), or null while unknown. */
const PHONE = known(brand.contact.phoneDisplay);

export default function HomePage() {
  return (
    <>
      <Poster />
      <SceneMount />
      <RealMap
        branches={mappedBranches}
        text={{ region: copy.city.mapRegion, hint: copy.city.mapHint }}
      />
      <StoryMount />
      <header className="story-header">
        <MaikaLogo variant="mono" className="wordmark" />
        <div className="header-actions">
          <CollectionsLink label={copy.nav.pieces} />
          <SoundToggle {...copy.sound} />
          <SkipStory label={copy.skipStory} />
        </div>
      </header>
      <main>
        <h1 className="sr-only">
          {brand.name}: {brand.tagline}
        </h1>
        <StoryOpening />
        <StoryLines />
        <RoomOverlay />
        <StorySpacer />
        <Contact />
      </main>
      <CityMarkers
        markers={CITY_MARKERS}
        text={copy.city}
        phone={
          PHONE
            ? {
                display: PHONE,
                // Demo numbers are never a working tel: link (CLAUDE.md, Demo mode).
                href: brand.contact.phoneIsDemo ? null : `tel:${PHONE.replace(/[^+\d]/g, '')}`,
              }
            : null
        }
      />
      <InspectCard pieces={INSPECT_PIECES} text={copy.inspect} email={known(brand.contact.email)} />
      <OrbitHint text={copy.orbitHint} />
      <ContinueButton label={copy.continueStory} amharic={copy.amharic.continueStory} />
      <ProgressLine label={copy.progressLabel} amharic={copy.amharic.chapters} />
      <div className="veil" data-story-veil aria-hidden="true" />
      <DemoLabel />
    </>
  );
}
