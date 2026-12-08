import { lerntagBeginn, lerntagSchluessel, naechsterLerntagBeginn } from './zeit';

describe('Lerntag (Beginn 4:00)', () => {
  it('nach 4 Uhr gehört zum selben Kalendertag', () => {
    expect(lerntagSchluessel(new Date(2026, 11, 8, 4, 0))).toBe('2026-12-08');
    expect(lerntagSchluessel(new Date(2026, 11, 8, 23, 59))).toBe('2026-12-08');
  });
  it('vor 4 Uhr gehört zum Vortag', () => {
    expect(lerntagSchluessel(new Date(2026, 11, 9, 3, 59))).toBe('2026-12-08');
    expect(lerntagSchluessel(new Date(2027, 0, 1, 1, 0))).toBe('2026-12-31');
  });
  it('Beginn und nächster Beginn', () => {
    expect(lerntagBeginn(new Date(2026, 11, 9, 2, 0))).toEqual(new Date(2026, 11, 8, 4, 0));
    expect(naechsterLerntagBeginn(new Date(2026, 11, 8, 12, 0))).toEqual(new Date(2026, 11, 9, 4, 0));
  });
});
