import Flags from 'country-flag-icons/react/3x2';
import type { ComponentType, SVGProps } from 'react';

export interface CountryInfo {
  iso: string;
  code: string;
  name: string;
  nameEn: string;
  placeholder?: string;
  Flag: ComponentType<SVGProps<SVGSVGElement>>;
}

/**
 * Supported country codes: Iraq (+964), Egypt (+20) and Iran (+98).
 */
export const COUNTRIES: CountryInfo[] = [
  { iso: 'IQ', code: '+964', name: 'العراق', nameEn: 'Iraq', placeholder: '783 140 0500', Flag: Flags.IQ },
  { iso: 'EG', code: '+20', name: 'مصر', nameEn: 'Egypt', placeholder: '101 234 5678', Flag: Flags.EG },
  { iso: 'IR', code: '+98', name: 'إيران', nameEn: 'Iran', placeholder: '912 123 4567', Flag: Flags.IR },
];

export function findCountry(query?: string | null): CountryInfo {
  if (!query) return COUNTRIES[0];
  const cleaned = query.trim().toUpperCase();
  return (
    COUNTRIES.find(c => c.iso === cleaned || c.code === query.trim()) ||
    COUNTRIES[0]
  );
}

export function filterCountries(query?: string | null): CountryInfo[] {
  if (!query) return COUNTRIES;
  const q = query.trim().toLowerCase();
  if (!q) return COUNTRIES;
  const cleanedQ = q.replace(/^\+/, '');
  return COUNTRIES.filter((c) => {
    return (
      c.name.toLowerCase().includes(q) ||
      c.nameEn.toLowerCase().includes(q) ||
      c.code.includes(q) ||
      c.code.replace('+', '').includes(cleanedQ) ||
      c.iso.toLowerCase().includes(q)
    );
  });
}

