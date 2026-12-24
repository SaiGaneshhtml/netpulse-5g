import { daylight, moonPath, moonPhase, sunHours } from './daylight';

const at = (h: number, m = 0) => daylight(new Date(2026, 11, 24, h, m));

describe('daylight', () => {
  it('shows the sun by day and the moon by night', () => {
    expect(at(12)).toMatchObject({ body: 'sun', dark: false });
    expect(at(22)).toMatchObject({ body: 'moon', dark: true });
    expect(at(3)).toMatchObject({ body: 'moon', dark: true });
  });

  it('moves the sun from left to right, and the moon on through midnight', () => {
    expect(at(8).progress).toBeLessThan(at(12).progress);
    expect(at(12).progress).toBeCloseTo(0.5);
    expect(at(23, 59).progress).toBeLessThan(at(0, 1).progress);
    expect(at(0, 1).progress).toBeLessThan(at(5).progress);
  });

  it('has a colour for every minute of the day, without jumps except when the theme changes', () => {
    let before = at(0);
    for (let minute = 1; minute < 1440; minute++) {
      const now = at(0, minute);
      expect(now.top).toMatch(/^#[0-9a-f]{6}$/);
      const step = Math.max(...[1, 3, 5].map(i => Math.abs(parseInt(now.top.slice(i, i + 2), 16) - parseInt(before.top.slice(i, i + 2), 16))));
      if (now.dark === before.dark) expect(step).toBeLessThan(8);
      before = now;
    }
  });

  it('makes days longer in June than in December', () => {
    const length = (d: Date) => sunHours(d).set - sunHours(d).rise;
    expect(length(new Date(2026, 5, 21))).toBeGreaterThan(length(new Date(2026, 11, 21)) + 1);
  });

  it('knows the moon: full on 24 December 2026, new on 12 August 2026', () => {
    expect(moonPhase(new Date(Date.UTC(2026, 11, 24, 1, 28)))).toBeCloseTo(0.5, 1);
    const young = moonPhase(new Date(Date.UTC(2026, 7, 12, 17, 37)));
    expect(Math.min(young, 1 - young)).toBeLessThan(0.03);
  });

  it('draws a full circle for a full moon', () => expect(moonPath(0.5)).toBe('M50 0A50 50 0 0 0 50 100A50.00 50 0 0 0 50 0Z'));
});
