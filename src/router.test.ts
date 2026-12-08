import { link, parseHash } from './router';

describe('parseHash', () => {
  it('nimmt Heute als Start', () => {
    expect(parseHash('').pfad).toEqual(['heute']);
    expect(parseHash('#/').pfad).toEqual(['heute']);
  });
  it('liest Pfad und Query', () => {
    const r = parseHash('#/dokument/a%2Fb?seite=18');
    expect(r.pfad).toEqual(['dokument', 'a/b']);
    expect(r.query.get('seite')).toBe('18');
  });
  it('baut Links mit Kodierung', () => {
    expect(link('dokument', 'a/b')).toBe('#/dokument/a%2Fb');
  });
});
