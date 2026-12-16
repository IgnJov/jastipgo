import { useEffect, useState } from 'react';
import { api } from '../api/client';
import type { RegionItem } from '../types';
import { DEFAULT_CITIES } from '../hooks/useLookups';

interface AddressRegionPickerProps {
  idPrefix?: string;
  value: string;
  onChange: (composedAddress: string) => void;
  required?: boolean;
}

const FALLBACK_PROVINCES: RegionItem[] = [
  { code: '31', name: 'DKI Jakarta' },
  { code: '32', name: 'Jawa Barat' },
  { code: '36', name: 'Banten' },
  { code: '33', name: 'Jawa Tengah' },
  { code: '34', name: 'DI Yogyakarta' },
  { code: '35', name: 'Jawa Timur' },
  { code: '51', name: 'Bali' },
  { code: '12', name: 'Sumatera Utara' },
  { code: '21', name: 'Kepulauan Riau' },
  { code: '73', name: 'Sulawesi Selatan' },
];

export function AddressRegionPicker({
  idPrefix = 'addr',
  value,
  onChange,
  required,
}: AddressRegionPickerProps) {
  const [provinces, setProvinces] = useState<RegionItem[]>(FALLBACK_PROVINCES);
  const [regencies, setRegencies] = useState<RegionItem[]>(DEFAULT_CITIES);
  const [districts, setDistricts] = useState<RegionItem[]>([]);

  const [provinceCode, setProvinceCode] = useState('');
  const [regencyCode, setRegencyCode] = useState('');
  const [districtName, setDistrictName] = useState('');
  const [streetDetail, setStreetDetail] = useState(value);

  useEffect(() => {
    if (!value) {
      setStreetDetail('');
      setProvinceCode('');
      setRegencyCode('');
      setDistrictName('');
    }
  }, [value]);

  useEffect(() => {
    let active = true;
    if (typeof api.getRegions !== 'function') return;
    api
      .getRegions('provinces')
      .then((res) => {
        if (active && res.regions.length > 0) setProvinces(res.regions);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!provinceCode) {
      setRegencies(DEFAULT_CITIES);
      return;
    }
    if (typeof api.getRegions !== 'function') return;
    let active = true;
    api
      .getRegions('regencies', provinceCode)
      .then((res) => {
        if (active && res.regions.length > 0) setRegencies(res.regions);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [provinceCode]);

  useEffect(() => {
    if (!regencyCode || typeof api.getRegions !== 'function') {
      setDistricts([]);
      return;
    }
    let active = true;
    api
      .getRegions('districts', regencyCode)
      .then((res) => {
        if (active) setDistricts(res.regions);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [regencyCode]);

  const compose = (
    nextStreet: string,
    nextDistrict: string,
    nextRegencyCode: string,
    nextProvCode: string,
  ) => {
    const regName = regencies.find((r) => r.code === nextRegencyCode)?.name || '';
    const provName = provinces.find((p) => p.code === nextProvCode)?.name || '';
    const parts = [nextStreet.trim(), nextDistrict, regName, provName].filter(Boolean);
    onChange(parts.join(', '));
  };

  return (
    <div
      className="address-region-picker"
      role="group"
      aria-label="Alamat Pengiriman di Indonesia"
    >
      <div
        className="address-region-grid"
        style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 220px), 1fr))' }}
      >
        <div className="field">
          <label htmlFor={`${idPrefix}-prov`}>Provinsi</label>
          <select
            id={`${idPrefix}-prov`}
            value={provinceCode}
            onChange={(e) => {
              const code = e.target.value;
              setProvinceCode(code);
              setRegencyCode('');
              setDistrictName('');
              compose(streetDetail, '', '', code);
            }}
          >
            <option value="">Pilih Provinsi (Opsional)</option>
            {provinces.map((p) => (
              <option key={p.code} value={p.code}>
                {p.name}
              </option>
            ))}
          </select>
        </div>

        <div className="field">
          <label htmlFor={`${idPrefix}-city`}>Kota / Kabupaten</label>
          <select
            id={`${idPrefix}-city`}
            value={regencyCode}
            onChange={(e) => {
              const code = e.target.value;
              setRegencyCode(code);
              setDistrictName('');
              compose(streetDetail, '', code, provinceCode);
            }}
          >
            <option value="">Pilih Kota / Kab</option>
            {regencies.map((r) => (
              <option key={r.code} value={r.code}>
                {r.name}
              </option>
            ))}
          </select>
        </div>

        {districts.length > 0 && (
          <div className="field">
            <label htmlFor={`${idPrefix}-dist`}>Kecamatan</label>
            <select
              id={`${idPrefix}-dist`}
              value={districtName}
              onChange={(e) => {
                const name = e.target.value;
                setDistrictName(name);
                compose(streetDetail, name, regencyCode, provinceCode);
              }}
            >
              <option value="">Pilih Kecamatan</option>
              {districts.map((d) => (
                <option key={d.code} value={d.name}>
                  {d.name}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      <div className="field" style={{ marginTop: 8 }}>
        <label htmlFor={`${idPrefix}-street`}>Detail Alamat Jalan, Blok &amp; Kode Pos</label>
        <input
          id={`${idPrefix}-street`}
          required={required}
          value={streetDetail}
          onChange={(e) => {
            const val = e.target.value;
            setStreetDetail(val);
            compose(val, districtName, regencyCode, provinceCode);
          }}
          placeholder="Contoh: Jl. Senopati No. 18, Kebayoran Baru 12190"
        />
      </div>
    </div>
  );
}
