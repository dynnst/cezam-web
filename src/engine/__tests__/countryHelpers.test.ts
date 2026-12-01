import { describe, expect, it } from 'vitest';
import { getCountryMeta } from '../countryHelpers';

describe('countryHelpers SVG flag metadata', () => {
  it('resolves ISO codes and localized names for countries', () => {
    const ru = getCountryMeta('Rusya Federasyonu', 'tr');
    expect(ru.code).toBe('RU');
    expect(ru.value).toBe('Rusya Federasyonu');
    expect(ru.localizedName.length).toBeGreaterThan(0);

    const irEn = getCountryMeta('İran', 'en');
    expect(irEn.code).toBe('IR');
    expect(irEn.localizedName.toLowerCase()).toContain('iran');

    const unknown = getCountryMeta('BilinmeyenÜlke', 'tr');
    expect(unknown.code).toBe('');
    expect(unknown.localizedName).toBe('BilinmeyenÜlke');
  });
});
