import { copy } from '@/content/copy';

/** Small label shown while any demo content is on screen (CLAUDE.md, Demo mode). */
export function DemoLabel() {
  if (copy.source !== 'demo') return null;
  return <p className="demo-label">{copy.demoLabel}</p>;
}
