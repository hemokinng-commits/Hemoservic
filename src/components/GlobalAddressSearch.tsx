import React, { useEffect, useRef, useState } from 'react';
import { Search, MapPin, Loader2, X } from 'lucide-react';
import { Language, LatLng } from '../types/truckaid';
import { GeocodedPlace, searchAddressOsm } from '../utils/osmService';

interface GlobalAddressSearchProps {
  language: Language;
  currentLabel: string;
  onSelectPlace: (location: LatLng, label: string) => void;
}

export function GlobalAddressSearch({
  language,
  currentLabel,
  onSelectPlace,
}: GlobalAddressSearchProps) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<GeocodedPlace[]>([]);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const wrapperRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const runSearch = async (raw: string, autoPickFirst = false) => {
    const trimmed = raw.trim();
    if (trimmed.length < 2) {
      setErrorMsg(
        language === 'ar'
          ? 'اكتب عنواناً أو مدينة أو طريقاً سريعاً.'
          : 'Enter an address, highway, or city.'
      );
      return;
    }
    setErrorMsg('');
    setLoading(true);
    const found = await searchAddressOsm(trimmed, language);
    setLoading(false);
    setResults(found);
    setOpen(true);

    if (found.length === 0) {
      setErrorMsg(
        language === 'ar'
          ? 'لم يتم العثور على العنوان — جرّب اسم مدينة أو طريق أقرب.'
          : 'No matching place found — try a nearby city or highway name.'
      );
      return;
    }

    if (autoPickFirst && found[0]) {
      onSelectPlace(found[0].location, found[0].displayName);
      setQuery(found[0].shortName);
      setOpen(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void runSearch(query, true);
  };

  const handlePick = (place: GeocodedPlace) => {
    onSelectPlace(place.location, place.displayName);
    setQuery(place.shortName);
    setOpen(false);
    setErrorMsg('');
  };

  return (
    <div ref={wrapperRef} className="relative flex-1 min-w-[240px] max-w-[460px]">
      <form onSubmit={handleSubmit} className="flex items-center gap-1.5">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 start-3 h-3.5 w-3.5 -translate-y-1/2 text-[#F5B800]" />
          <input
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              if (errorMsg) setErrorMsg('');
            }}
            onFocus={() => {
              if (results.length > 0) setOpen(true);
            }}
            aria-label={
              language === 'ar'
                ? 'ابحث عن عنوانك أو موقعك في أي مكان بالعالم'
                : 'Search your address anywhere in the world'
            }
            placeholder={
              currentLabel
                ? `${currentLabel}`
                : language === 'ar'
                  ? 'اكتب عنوانك أو الطريق أو المدينة في أي مكان بالعالم...'
                  : 'Enter any address, highway, or city worldwide...'
            }
            className="recessed-input w-full rounded-lg py-1.5 ps-9 pe-8 text-xs font-medium text-white placeholder:text-[#8E98AB]"
            data-testid="manual-address-input"
          />
          {query && (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setResults([]);
                setOpen(false);
                setErrorMsg('');
              }}
              aria-label={language === 'ar' ? 'مسح البحث' : 'Clear search'}
              className="absolute top-1/2 end-2 -translate-y-1/2 text-[#7D8799] hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
        <button
          type="submit"
          disabled={loading}
          className="btn-3d-amber inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-bold whitespace-nowrap shrink-0"
        >
          {loading ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <span>{language === 'ar' ? 'بحث يدوي' : 'Find'}</span>
          )}
        </button>
      </form>

      {errorMsg && (
        <div className="mt-1 text-[11px] text-[#FCA5A5]">{errorMsg}</div>
      )}

      {open && results.length > 0 && (
        <ul
          className="absolute top-full right-0 left-0 z-[1200] mt-1.5 max-h-64 overflow-y-auto rounded-xl border border-[#2C3442] bg-[#10141B] p-1.5 shadow-2xl"
          role="listbox"
        >
          {results.map((place) => (
            <li key={place.id}>
              <button
                type="button"
                onClick={() => handlePick(place)}
                className="flex w-full items-start gap-2 rounded-lg px-3 py-2 text-start text-xs text-[#E2E8F0] hover:bg-[#F5B800]/15 hover:text-[#F5B800]"
              >
                <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#F5B800]" />
                <div className="min-w-0">
                  <div className="truncate font-semibold">{place.shortName}</div>
                  <div className="truncate text-[10px] text-[#8E98AB]">{place.displayName}</div>
                </div>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
