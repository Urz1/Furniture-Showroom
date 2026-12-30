/**
 * Whether the main pointer is a finger (a phone or tablet). Touch devices get lighter assets
 * where the screen cannot show the difference: a 2048 px map uploaded in one go cost a phone GPU
 * 0.05-0.15 s a time (measured on a Mali-G68), its 1024 px copy a quarter of that.
 */
export function isTouchScreen(): boolean {
  return typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches;
}
