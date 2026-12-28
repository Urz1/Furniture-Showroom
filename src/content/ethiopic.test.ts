import { describe, expect, it } from 'vitest';
import { copy } from './copy';
import { ethiopianYear, ethiopicNumeral } from './format';

describe('Ethiopic helpers', () => {
  it('writes Ethiopic numerals', () => {
    expect(ethiopicNumeral(1)).toBe('፩');
    expect(ethiopicNumeral(6)).toBe('፮');
    expect(ethiopicNumeral(10)).toBe('፲');
    expect(ethiopicNumeral(12)).toBe('፲፪');
    expect(ethiopicNumeral(100)).toBe('፻');
    expect(ethiopicNumeral(101)).toBe('፻፩');
    expect(ethiopicNumeral(1987)).toBe('፲፱፻፹፯');
    expect(ethiopicNumeral(2019)).toBe('፳፻፲፱');
    expect(() => ethiopicNumeral(0)).toThrow();
  });

  it('turns the Ethiopian year on Meskerem 1', () => {
    expect(ethiopianYear(new Date(Date.UTC(2026, 11, 28)))).toBe(2019);
    expect(ethiopianYear(new Date(Date.UTC(2026, 8, 10)))).toBe(2018);
    expect(ethiopianYear(new Date(Date.UTC(2026, 8, 11)))).toBe(2019);
    // 2024 is a leap year, so the new year of 2023 fell on 12 September.
    expect(ethiopianYear(new Date(Date.UTC(2023, 8, 11)))).toBe(2015);
    expect(ethiopianYear(new Date(Date.UTC(2023, 8, 12)))).toBe(2016);
  });

  it('gives every chapter and collection an Amharic name', () => {
    expect(Object.keys(copy.amharic.chapters)).toHaveLength(6);
    expect(Object.keys(copy.amharic.categories).sort()).toEqual(
      Object.keys(copy.categories).sort(),
    );
  });
});
