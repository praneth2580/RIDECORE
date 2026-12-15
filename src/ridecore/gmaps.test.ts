import { describe, expect, it } from 'vitest';
import { findMapsLink, isShortLink, readMapsLink } from './gmaps';

describe('findMapsLink', () => {
  it('finds the link in what Google Maps shares', () => {
    expect(findMapsLink('MG Road Metro\nMahatma Gandhi Rd, Bengaluru\nhttps://maps.app.goo.gl/AbC123xyz')).toBe(
      'https://maps.app.goo.gl/AbC123xyz',
    );
    expect(findMapsLink('see https://www.google.com/maps/place/Nandi+Hills/@13.37,77.68,14z.')).toBe(
      'https://www.google.com/maps/place/Nandi+Hills/@13.37,77.68,14z',
    );
    expect(findMapsLink('geo:12.97,77.59?q=12.97,77.59(Home)')).toBe('geo:12.97,77.59?q=12.97,77.59(Home)');
  });

  it('leaves other links and text alone', () => {
    expect(findMapsLink('https://www.google.com/search?q=maps')).toBeNull();
    expect(findMapsLink('https://goo.gl/abc')).toBeNull();
    expect(findMapsLink('Coorg')).toBeNull();
    expect(findMapsLink('(https://www.google.com/maps/place/Coorg)')).toBe('https://www.google.com/maps/place/Coorg');
  });
});

describe('isShortLink', () => {
  it('knows the links to follow first', () => {
    expect(isShortLink('https://maps.app.goo.gl/AbC123')).toBe(true);
    expect(isShortLink('https://goo.gl/maps/AbC123')).toBe(true);
    expect(isShortLink('https://www.google.com/maps/place/X')).toBe(false);
  });
});

describe('readMapsLink', () => {
  it('reads directions: the stops in order, their places from the data, the start left out', () => {
    const link =
      'https://www.google.com/maps/dir/My+Location/Nandi+Hills,+Karnataka/Chikkaballapur,+Karnataka+562101/@13.3,77.6,11z/' +
      'data=!3m1!4b1!4m14!4m13!1m0!1m5!1m1!1s0x3bb1e4:0x1!2m2!1d77.6835!2d13.3702!1m5!1m1!1s0x3bb1e5:0x2!2m2!1d77.7275!2d13.4355!3e0';
    // "My Location" has no place in data: two pairs for the two named stops after it…
    // but three named segments, so the names are kept and the places searched.
    expect(readMapsLink(link)).toEqual({
      destination: { name: 'Chikkaballapur', subtitle: 'Karnataka 562101' },
      via: [{ name: 'Nandi Hills', subtitle: 'Karnataka' }],
    });
  });

  it('takes the places from the data when each named stop has one', () => {
    const link =
      'https://www.google.com/maps/dir//Nandi+Hills,+Karnataka/Chikkaballapur/@13.3,77.6,11z/' +
      'data=!4m14!4m13!1m0!1m5!1m1!1s0x1:0x1!2m2!1d77.6835!2d13.3702!1m5!1m1!1s0x2:0x2!2m2!1d77.7275!2d13.4355!3e0';
    expect(readMapsLink(link)).toEqual({
      destination: { name: 'Chikkaballapur', coordinate: [77.7275, 13.4355] },
      via: [{ name: 'Nandi Hills', subtitle: 'Karnataka', coordinate: [77.6835, 13.3702] }],
    });
  });

  it('reads stops given as coordinates', () => {
    expect(readMapsLink('https://www.google.com/maps/dir/12.97,77.59/13.37,77.68/')).toEqual({
      destination: { name: 'Pinned place', coordinate: [77.68, 13.37] },
      via: [],
    });
  });

  it('reads a place, exactly where it is', () => {
    const link =
      'https://www.google.com/maps/place/Cubbon+Park,+Bengaluru/@12.9763,77.5929,17z/data=!3m1!4b1!4m6!3m5!1s0x1:0x2!8m2!3d12.9779!4d77.5952!16s';
    expect(readMapsLink(link)).toEqual({
      destination: { name: 'Cubbon Park', subtitle: 'Bengaluru', coordinate: [77.5952, 12.9779] },
      via: [],
    });
  });

  it('reads the Maps URLs API and old daddr links', () => {
    expect(
      readMapsLink('https://www.google.com/maps/dir/?api=1&destination=Coorg&waypoints=Mysore|Madikeri%2C+Karnataka'),
    ).toEqual({
      destination: { name: 'Coorg' },
      via: [{ name: 'Mysore' }, { name: 'Madikeri', subtitle: 'Karnataka' }],
    });
    expect(readMapsLink('https://maps.google.com/maps?saddr=Here&daddr=12.5,76.1+to:13.1,75.9')).toEqual({
      destination: { name: 'Pinned place', coordinate: [75.9, 13.1] },
      via: [{ name: 'Pinned place', coordinate: [76.1, 12.5] }],
    });
  });

  it('reads a search, a q= link, a spot and geo:', () => {
    expect(readMapsLink('https://www.google.com/maps/search/12.9716,+77.5946')).toEqual({
      destination: { name: 'Pinned place', coordinate: [77.5946, 12.9716] },
      via: [],
    });
    expect(readMapsLink('https://maps.google.com/?q=Indiranagar,Bengaluru')?.destination).toEqual({
      name: 'Indiranagar',
      subtitle: 'Bengaluru',
    });
    expect(readMapsLink('https://www.google.com/maps/@12.97,77.59,15z')?.destination.coordinate).toEqual([77.59, 12.97]);
    expect(readMapsLink('geo:12.97,77.59?q=12.97,77.59(Home)')?.destination).toEqual({ name: 'Home', coordinate: [77.59, 12.97] });
    expect(readMapsLink('geo:0,0?q=MG+Road')?.destination.name).toBe('MG Road');
  });

  it('reads through the cookie question', () => {
    const inner = 'https://www.google.com/maps/place/Coorg/@12.42,75.73,10z';
    expect(readMapsLink(`https://consent.google.com/m?continue=${encodeURIComponent(inner)}&gl=DE`)?.destination.name).toBe('Coorg');
  });

  it('refuses what is not a Maps link', () => {
    expect(readMapsLink('https://example.com/maps/place/X')).toBeNull();
    expect(readMapsLink('https://www.google.com/maps')).toBeNull();
  });
});
