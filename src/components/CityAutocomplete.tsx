import { useState, useEffect, useRef } from 'react';
import { MapPin } from 'lucide-react';
import { supabase } from '../lib/supabaseClient';
import { Tables } from '../lib/dbTables';
import { expandCityVariants, geoNorm } from '../lib/geoAliases';
import { useLanguage } from '../context/LanguageContext';
import type { Lang } from '../lib/i18n';

interface City {
  name_fr: string;
  name_ar?: string;
  governorate_fr?: string;
}

interface CityAutocompleteProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
}

export default function CityAutocomplete({ value, onChange, placeholder = 'Ville', className = '' }: CityAutocompleteProps) {
  const { language } = useLanguage();
  const [cities, setCities] = useState<City[]>([]);
  const [showDropdown, setShowDropdown] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const wrapperRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(event.target as Node)) {
        setShowDropdown(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    let active=true;
    const input=value.trim();
    setCities([]);
    setShowDropdown(false);
    setIsLoading(false);
    if(input.length<2)return;
    const debounce=setTimeout(async()=>{
      if(!active)return;
      setIsLoading(true);
      try{
        const variants=expandCityVariants(input,language as Lang).slice(0,12);
        const responses=await Promise.all(variants.map(variant=>supabase.from(Tables.CITIES).select('nom')
          .ilike('nom','%'+variant.replace(/[%_\\]/g,'')+'%').order('nom',{ascending:true}).limit(8)));
        if(!active)return;
        const seen=new Set<string>();
        const rows:City[]=[];
        for(const response of responses){
          if(response.error)continue;
          for(const row of response.data??[]){
            if(typeof row.nom!=='string'||!row.nom.trim())continue;
            const key=geoNorm(row.nom,language as Lang);
            if(seen.has(key))continue;
            seen.add(key);rows.push({name_fr:row.nom});
          }
        }
        setCities(rows.slice(0,8));
        setShowDropdown(rows.length>0);
      }catch{if(active){setCities([]);setShowDropdown(false);}}
      finally{if(active)setIsLoading(false);}
    },300);
    return ()=>{active=false;clearTimeout(debounce);};
  }, [value,language]);

  const handleSelect = (city: City) => {
    onChange(city.name_fr);
    setShowDropdown(false);
    setCities([]);
  };

  return (
    <div ref={wrapperRef} className="relative flex-1">
      <span className="absolute inset-y-0 left-3 flex items-center pointer-events-none">
        <MapPin className="w-4 h-4 text-gray-400" />
      </span>
      <input
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        data-search-bar="true"
        data-search-scope="ville"
        data-component-name="CityAutocomplete"
        className={`w-full pl-9 pr-3 py-3 rounded-lg border border-gray-200 focus:ring-2 focus:ring-orange-200 focus:border-orange-300 outline-none text-sm ${className}`}
        autoComplete="off"
      />
      {showDropdown && cities.length > 0 && (
        <div className="absolute z-50 w-full mt-1 bg-white border border-gray-200 rounded-lg shadow-lg max-h-60 overflow-y-auto">
          {cities.map((city, index) => (
            <button
              key={index}
              type="button"
              onClick={() => handleSelect(city)}
              className="w-full px-4 py-2.5 text-left hover:bg-gray-50 transition-colors flex items-start gap-2 border-b border-gray-100 last:border-b-0"
            >
              <MapPin className="w-4 h-4 text-orange-600 mt-0.5 flex-shrink-0" />
              <div className="flex-1">
                <div className="text-sm font-medium text-gray-900">{city.name_fr}</div>
                {city.governorate_fr && (
                  <div className="text-xs text-gray-500">{city.governorate_fr}</div>
                )}
              </div>
            </button>
          ))}
        </div>
      )}
      {isLoading && value.length >= 2 && (
        <div className="absolute right-3 top-1/2 transform -translate-y-1/2">
          <div className="animate-spin rounded-full h-4 w-4 border-2 border-orange-600 border-t-transparent"></div>
        </div>
      )}
    </div>
  );
}
