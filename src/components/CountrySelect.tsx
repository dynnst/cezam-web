import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Search } from 'lucide-react';
import { foldTurkish, getCountryMeta } from '../engine/countryHelpers';
import { tr, type SupportedLang } from '../i18n/translations';
import { FlagIcon } from './FlagIcon';

interface CountrySelectProps {
  countries: string[];
  value: string;
  onChange: (country: string) => void;
  lang: SupportedLang;
}

/** Searchable country selector displaying cross-platform SVG flags for every country. */
export const CountrySelect: React.FC<CountrySelectProps> = ({
  countries,
  value,
  onChange,
  lang,
}) => {
  const wrapRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const activeOptionRef = useRef<HTMLButtonElement>(null);

  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');

  const items = useMemo(
    () =>
      countries.map((raw) => {
        const meta = getCountryMeta(raw, lang);
        const searchIndex = foldTurkish(`${meta.code} ${meta.localizedName} ${raw}`);
        return {
          ...meta,
          searchIndex,
        };
      }),
    [countries, lang]
  );

  const selectedItem = useMemo(
    () => items.find((item) => item.value === value) ?? items[0] ?? getCountryMeta(value, lang),
    [items, value, lang]
  );

  const filteredItems = useMemo(() => {
    const q = foldTurkish(query.trim());
    if (!q) return items;
    return items.filter((item) => item.searchIndex.includes(q));
  }, [items, query]);

  useEffect(() => {
    if (!open) {
      setQuery('');
      return;
    }
    const timer = window.setTimeout(() => {
      searchRef.current?.focus();
      activeOptionRef.current?.scrollIntoView({ block: 'nearest' });
    }, 10);

    const handleOutside = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  return (
    <div className="country-select-wrap" ref={wrapRef}>
      <button
        type="button"
        className={`select country-trigger ${open ? 'open' : ''}`}
        onClick={() => setOpen((prev) => !prev)}
        aria-haspopup="listbox"
        aria-expanded={open}
      >
        <span className="country-trigger-main">
          <FlagIcon code={selectedItem.code} />
          {selectedItem.code && <span className="country-iso">{selectedItem.code}</span>}
          <span className="country-name">{selectedItem.localizedName}</span>
        </span>
        <ChevronDown size={16} className={`country-chevron ${open ? 'rotated' : ''}`} />
      </button>

      {open && (
        <div className="country-dropdown" role="listbox" aria-label={tr(lang, 'country')}>
          <div className="country-search-box">
            <Search size={14} className="country-search-icon" />
            <input
              ref={searchRef}
              type="text"
              className="country-search-input"
              placeholder={tr(lang, 'search_country')}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>

          <div className="country-options-list">
            {filteredItems.length === 0 ? (
              <div className="country-empty">{tr(lang, 'no_country_found')}</div>
            ) : (
              filteredItems.map((item) => {
                const isSelected = item.value === selectedItem.value;
                return (
                  <button
                    key={item.value}
                    ref={isSelected ? activeOptionRef : undefined}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    className={`country-option ${isSelected ? 'selected' : ''}`}
                    onClick={() => {
                      onChange(item.value);
                      setOpen(false);
                    }}
                  >
                    <FlagIcon code={item.code} />
                    {item.code && <span className="country-iso">{item.code}</span>}
                    <span className="country-option-name">{item.localizedName}</span>
                    {isSelected && <Check size={14} className="country-check" />}
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
};
