import { describe, expect, it } from 'vitest';
import { GALLERY_IDS } from '@/ui/pieces/data';
import { isoDay } from '@/ui/pieces/config';
import { parseShared } from '@/ui/pieces/gallery';
import { contactErrors, contactValues, type ContactValues } from './contactSchema';

const NOW = new Date(2026, 11, 30, 10);
const base: ContactValues = {
  intent: 'ask',
  name: 'Abebe',
  email: 'abebe@example.com',
  message: 'Hello',
  branch: '',
  piece: '',
  date: '',
  timeOfDay: '',
  room: '',
  when: '',
  saved: '',
};
const errors = (v: Partial<ContactValues>) => contactErrors({ ...base, ...v }, NOW);

describe('contact form check', () => {
  it('accepts a plain question', () => expect(errors({})).toEqual([]));

  it('needs a message for a question, unless a shortlist says it', () => {
    expect(errors({ message: '' })).toEqual(['message']);
    expect(errors({ message: '', saved: GALLERY_IDS[0]! })).toEqual([]);
  });

  it('lets a visit or a project go without a message', () => {
    expect(errors({ intent: 'visit', message: '', timeOfDay: 'morning' })).toEqual([]);
    expect(errors({ intent: 'project', message: '', when: 'months' })).toEqual([]);
  });

  it('takes visit days from about tomorrow to a month out', () => {
    expect(errors({ intent: 'visit', date: isoDay(NOW, 1) })).toEqual([]);
    expect(errors({ intent: 'visit', date: isoDay(NOW, 30) })).toEqual([]);
    expect(errors({ intent: 'visit', date: isoDay(NOW, -10) })).toEqual(['date']);
    expect(errors({ intent: 'visit', date: isoDay(NOW, 90) })).toEqual(['date']);
    expect(errors({ intent: 'visit', date: 'soon' })).toEqual(['date']);
  });

  it('refuses unknown choices and photos', () => {
    expect(errors({ intent: 'sell' })).toEqual(['intent']);
    expect(errors({ timeOfDay: 'midnight' })).toEqual(['timeOfDay']);
    expect(errors({ room: 'garage' })).toEqual(['room']);
    expect(errors({ saved: `${GALLERY_IDS[0]},not-a-photo` })).toEqual(['saved']);
  });

  it('reads a missing intent as a question', () => {
    const form = new FormData();
    form.set('name', 'A');
    expect(contactValues(form).intent).toBe('ask');
    expect(contactValues(form).saved).toBe('');
  });
});

describe('shared shortlist links', () => {
  const known = new Set(GALLERY_IDS);
  it('keeps real photos once, in order', () => {
    const [a, b] = GALLERY_IDS;
    expect(parseShared(`${b},x,${a},${b}`, known)).toEqual([b, a]);
  });
  it('is empty without a parameter', () => expect(parseShared(null, known)).toEqual([]));
  it('stops at the limit', () =>
    expect(parseShared(GALLERY_IDS.join(','), known, 3)).toHaveLength(3));
});
