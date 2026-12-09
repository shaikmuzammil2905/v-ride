import React, { useEffect, useState } from 'react';
import {
  MapPin, Globe, Building2, Map, CheckCircle2, Edit3, Trash2,
  Power, RefreshCw, AlertCircle, ShieldCheck, X
} from 'lucide-react';
import { strictApiRequest } from '../../services/api';
import { useApp } from '../../context/AppContext';
import { FALLBACK_INDIA_CATALOG, formatBoundarySummary, getOnboardingSummary } from '../../utils/boundaryHelper';

const MODE_OPTIONS = [
  { id: 'single_city', label: 'Single City', desc: 'Enable rides in one selected city (e.g. Hyderabad)', icon: MapPin },
  { id: 'multiple_cities', label: 'Multiple Cities', desc: 'Enable rides across multiple selected cities', icon: Building2 },
  { id: 'entire_state', label: 'Entire State', desc: 'Enable rides throughout one full state', icon: Map },
  { id: 'multiple_states', label: 'Multiple States', desc: 'Enable rides across multiple states together', icon: Map },
  { id: 'across_india', label: 'Across India', desc: 'Enable rides throughout India with no city/state limits', icon: Globe }
];

export const AdminBoundariesModule = ({ showToast, addAudit }) => {
  const { setActiveBoundary, refreshActiveBoundary } = useApp();
  const [catalog, setCatalog] = useState(FALLBACK_INDIA_CATALOG);
  const [boundaries, setBoundaries] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  // Form state
  const [editingId, setEditingId] = useState(null);
  const [name, setName] = useState('');
  const [mode, setMode] = useState('single_city');
  const [selectedState, setSelectedState] = useState('Telangana');
  const [selectedCity, setSelectedCity] = useState('Hyderabad');
  const [selectedStates, setSelectedStates] = useState(['Telangana']);
  const [selectedCities, setSelectedCities] = useState([{ state: 'Telangana', city: 'Hyderabad' }]);
  const [onboardingSameAsService, setOnboardingSameAsService] = useState(true);
  const [onboardingZones, setOnboardingZones] = useState([]);
  const [onboardingStateFilter, setOnboardingStateFilter] = useState('Telangana');
  const [enabled, setEnabled] = useState(true);
  const [formMsg, setFormMsg] = useState({ type: '', text: '' });

  const loadBoundaries = async () => {
    setLoading(true);
    const [catRes, listRes] = await Promise.all([
      strictApiRequest('/boundaries/catalog'),
      strictApiRequest('/admin/boundaries')
    ]);
    if (catRes?.success && Array.isArray(catRes.data) && catRes.data.length > 0) {
      setCatalog(catRes.data);
    }
    if (listRes?.success && Array.isArray(listRes.data)) {
      setBoundaries(listRes.data);
      const active = listRes.data.find((b) => b.isActive) || listRes.data[0];
      if (active) setActiveBoundary(active);
    }
    setLoading(false);
  };

  useEffect(() => {
    loadBoundaries();
  }, []);

  const currentStateEntry = catalog.find((s) => s.state === selectedState) || catalog[0];
  const citiesForSelectedState = currentStateEntry?.cities || [];

  const handleStateDropdownChange = (newState) => {
    setSelectedState(newState);
    const st = catalog.find((s) => s.state === newState);
    const firstCity = st?.cities?.[0]?.city || '';
    setSelectedCity(firstCity);
  };

  const toggleMultiState = (stName) => {
    setSelectedStates((prev) =>
      prev.includes(stName) ? prev.filter((s) => s !== stName) : [...prev, stName]
    );
  };

  const toggleMultiCity = (stName, cityName) => {
    setSelectedCities((prev) => {
      const exists = prev.some((c) => c.city === cityName && c.state === stName);
      if (exists) return prev.filter((c) => !(c.city === cityName && c.state === stName));
      return [...prev, { state: stName, city: cityName }];
    });
  };

  const resetFormToNew = () => {
    setEditingId(null);
    setName('');
    setMode('single_city');
    setSelectedState('Telangana');
    setSelectedCity('Hyderabad');
    setSelectedStates(['Telangana']);
    setSelectedCities([{ state: 'Telangana', city: 'Hyderabad' }]);
    setOnboardingSameAsService(true);
    setOnboardingZones([]);
    setEnabled(true);
    setFormMsg({ type: '', text: '' });
  };

  const startEdit = (bnd) => {
    setEditingId(bnd.id);
    setName(bnd.name || '');
    setMode(bnd.mode || 'single_city');
    setEnabled(Boolean(bnd.enabled));
    const stList = Array.isArray(bnd.states) ? bnd.states : [];
    const ctList = Array.isArray(bnd.cities) ? bnd.cities : [];
    if (bnd.mode === 'single_city' && ctList[0]) {
      const st = ctList[0].state || stList[0] || 'Telangana';
      setSelectedState(st);
      setSelectedCity(ctList[0].city);
    } else if (bnd.mode === 'entire_state' && stList[0]) {
      setSelectedState(stList[0]);
    }
    setSelectedStates(stList.length ? stList : ['Telangana']);
    setSelectedCities(ctList);
    setOnboardingSameAsService(bnd.onboardingSameAsService !== false);
    setOnboardingZones(Array.isArray(bnd.onboardingZones) ? bnd.onboardingZones : []);
    setFormMsg({ type: '', text: '' });
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setFormMsg({ type: '', text: '' });

    let statesPayload = [];
    let citiesPayload = [];
    if (mode === 'single_city') {
      if (!selectedCity) {
        setFormMsg({ type: 'error', text: 'Please select a city.' });
        return;
      }
      statesPayload = [selectedState];
      citiesPayload = [{ state: selectedState, city: selectedCity }];
    } else if (mode === 'multiple_cities') {
      if (selectedCities.length === 0) {
        setFormMsg({ type: 'error', text: 'Please select at least one city.' });
        return;
      }
      statesPayload = [...new Set(selectedCities.map((c) => c.state).filter(Boolean))];
      citiesPayload = selectedCities;
    } else if (mode === 'entire_state') {
      if (!selectedState) {
        setFormMsg({ type: 'error', text: 'Please select a state.' });
        return;
      }
      statesPayload = [selectedState];
    } else if (mode === 'multiple_states') {
      if (selectedStates.length === 0) {
        setFormMsg({ type: 'error', text: 'Please select at least one state.' });
        return;
      }
      statesPayload = selectedStates;
    }

    setSaving(true);
    const endpoint = editingId ? `/admin/boundaries/${editingId}` : '/admin/boundaries';
    const method = editingId ? 'PUT' : 'POST';
    const res = await strictApiRequest(endpoint, {
      method,
      body: JSON.stringify({
        name: name.trim(),
        mode,
        states: statesPayload,
        cities: citiesPayload,
        onboardingSameAsService,
        onboardingZones,
        enabled,
        activate: true,
        isActive: true
      })
    });
    setSaving(false);

    if (!res?.success) {
      setFormMsg({ type: 'error', text: res?.message || 'Failed to save boundary settings.' });
      return;
    }

    if (res.activeBoundary) setActiveBoundary(res.activeBoundary);
    await loadBoundaries();
    await refreshActiveBoundary?.();
    const actionLabel = editingId ? 'Updated Boundary' : 'Saved Boundary';
    addAudit?.(actionLabel, 'Set Boundaries', res.data?.name || mode);
    setFormMsg({ type: 'success', text: `Boundary settings ${editingId ? 'updated' : 'saved'} and activated!` });
    showToast?.(`Service boundary ${editingId ? 'updated' : 'activated'}!`);
    if (editingId) setEditingId(null);
  };

  const handleToggle = async (bnd, patch) => {
    const res = await strictApiRequest(`/admin/boundaries/${bnd.id}/toggle`, {
      method: 'PATCH',
      body: JSON.stringify(patch)
    });
    if (!res?.success) {
      showToast?.(res?.message || 'Failed to update boundary');
      return;
    }
    if (res.activeBoundary) setActiveBoundary(res.activeBoundary);
    await loadBoundaries();
    await refreshActiveBoundary?.();
    addAudit?.(patch.isActive ? 'Activated Boundary' : 'Toggled Boundary', 'Set Boundaries', bnd.name);
    showToast?.('Boundary status updated');
  };

  const handleDelete = async (bnd) => {
    const res = await strictApiRequest(`/admin/boundaries/${bnd.id}`, { method: 'DELETE' });
    if (!res?.success) {
      showToast?.(res?.message || 'Cannot delete active boundary');
      return;
    }
    await loadBoundaries();
    addAudit?.('Deleted Boundary', 'Set Boundaries', bnd.name);
    showToast?.('Boundary configuration deleted');
  };

  const activeBoundaryItem = boundaries.find((b) => b.isActive) || boundaries[0];

  return (
    <div className="space-y-5">
      {/* ACTIVE SERVICE AREA SUMMARY */}
      <div className="bg-white rounded-2xl border border-gray-200 p-4 md:p-5 shadow-xs flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase bg-emerald-100 text-emerald-700">
              Active Zone
            </span>
            <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase ${activeBoundaryItem?.enabled ? 'bg-yellow-100 text-amber-800' : 'bg-gray-100 text-gray-600'}`}>
              {activeBoundaryItem?.enabled ? 'Restrictions Enabled' : 'Restrictions Disabled'}
            </span>
          </div>
          <h2 className="font-black text-base text-gray-900">
            Active Service Area: {activeBoundaryItem ? formatBoundarySummary(activeBoundaryItem) : 'Loading...'}
          </h2>
          <p className="text-xs text-gray-500">
            Controls customer ride booking and driver ride acceptance in real time across the app.
          </p>
          {activeBoundaryItem && (
            <p className="text-[11px] font-bold text-gray-700">
              Rider Onboarding Open In: <span className="text-emerald-700">{getOnboardingSummary(activeBoundaryItem)}</span>
            </p>
          )}
        </div>

        <div className="flex items-center gap-2">
          {activeBoundaryItem && (
            <button
              type="button"
              onClick={() => handleToggle(activeBoundaryItem, { enabled: !activeBoundaryItem.enabled })}
              className={`px-3 py-2 rounded-xl text-xs font-black flex items-center gap-1.5 border transition cursor-pointer ${
                activeBoundaryItem.enabled
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-700 hover:bg-emerald-100'
                  : 'bg-gray-100 border-gray-200 text-gray-700 hover:bg-gray-200'
              }`}
            >
              <Power className="w-3.5 h-3.5" />
              <span>{activeBoundaryItem.enabled ? 'Disable Boundaries' : 'Enable Boundaries'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={loadBoundaries}
            className="px-3 py-2 rounded-xl bg-gray-100 hover:bg-gray-200 text-xs font-black flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* BOUNDARY CONFIGURATION FORM */}
      <form onSubmit={handleSave} className="bg-white rounded-2xl border border-gray-200 p-4 md:p-5 shadow-xs space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="font-black text-sm text-gray-900">
              {editingId ? 'Edit Boundary Configuration' : 'Configure Ride Service Boundaries'}
            </h3>
            <p className="text-[11px] text-gray-500">
              Select a boundary mode and save to update customer &amp; rider validation immediately.
            </p>
          </div>
          {editingId && (
            <button
              type="button"
              onClick={resetFormToNew}
              className="px-3 py-1.5 rounded-xl bg-gray-100 hover:bg-gray-200 text-xs font-bold cursor-pointer"
            >
              Cancel Edit
            </button>
          )}
        </div>

        {/* 5 Boundary Modes */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
          {MODE_OPTIONS.map((opt) => {
            const Icon = opt.icon;
            const active = mode === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => { setMode(opt.id); setFormMsg({ type: '', text: '' }); }}
                className={`p-3 rounded-2xl border text-left transition cursor-pointer ${
                  active
                    ? 'bg-[#FFF9DB] border-[#FFD000] ring-2 ring-[#FFD000]/40'
                    : 'bg-gray-50 border-gray-200 hover:bg-gray-100'
                }`}
              >
                <div className="flex items-center gap-2">
                  <Icon className={`w-4 h-4 ${active ? 'text-amber-700' : 'text-gray-600'}`} />
                  <span className="font-black text-xs text-gray-900">{opt.label}</span>
                </div>
                <p className="text-[10px] text-gray-500 mt-1 leading-snug">{opt.desc}</p>
              </button>
            );
          })}
        </div>

        {/* Mode-specific controls */}
        <div className="p-4 rounded-2xl bg-gray-50 border border-gray-200 space-y-3">
          {mode === 'single_city' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div>
                <label className="text-[11px] font-black uppercase text-gray-500 block mb-1">Select State</label>
                <select
                  value={selectedState}
                  onChange={(e) => handleStateDropdownChange(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-gray-200 bg-white text-xs font-bold text-gray-900"
                >
                  {catalog.map((s) => (
                    <option key={s.state} value={s.state}>{s.state}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-[11px] font-black uppercase text-gray-500 block mb-1">Select City</label>
                <select
                  value={selectedCity}
                  onChange={(e) => setSelectedCity(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-gray-200 bg-white text-xs font-bold text-gray-900"
                >
                  {citiesForSelectedState.map((c) => (
                    <option key={c.city} value={c.city}>{c.city}</option>
                  ))}
                </select>
              </div>
            </div>
          )}

          {mode === 'multiple_cities' && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <label className="text-[11px] font-black uppercase text-gray-500 block mb-1">Filter Cities by State</label>
                  <select
                    value={selectedState}
                    onChange={(e) => handleStateDropdownChange(e.target.value)}
                    className="px-3 py-2 rounded-xl border border-gray-200 bg-white text-xs font-bold text-gray-900"
                  >
                    {catalog.map((s) => (
                      <option key={s.state} value={s.state}>{s.state}</option>
                    ))}
                  </select>
                </div>
                <span className="text-xs font-bold text-gray-600">
                  Selected: {selectedCities.length} {selectedCities.length === 1 ? 'city' : 'cities'}
                </span>
              </div>

              <div className="flex flex-wrap gap-2">
                {citiesForSelectedState.map((c) => {
                  const checked = selectedCities.some((item) => item.city === c.city && item.state === selectedState);
                  return (
                    <button
                      key={`${selectedState}-${c.city}`}
                      type="button"
                      onClick={() => toggleMultiCity(selectedState, c.city)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
                        checked
                          ? 'bg-[#FFD000] border-[#FFD000] text-black'
                          : 'bg-white border-gray-200 text-gray-700 hover:bg-gray-100'
                      }`}
                    >
                      {checked ? '✓ ' : '+ '}{c.city}
                    </button>
                  );
                })}
              </div>

              {selectedCities.length > 0 && (
                <div className="pt-2 border-t border-gray-200 flex flex-wrap gap-1.5">
                  {selectedCities.map((c) => (
                    <span
                      key={`sel-${c.state}-${c.city}`}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-gray-900 text-white text-[11px] font-bold"
                    >
                      <span>{c.city}{c.state ? ` (${c.state})` : ''}</span>
                      <button
                        type="button"
                        onClick={() => toggleMultiCity(c.state, c.city)}
                        className="hover:text-[#FFD000] cursor-pointer"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}

          {mode === 'entire_state' && (
            <div>
              <label className="text-[11px] font-black uppercase text-gray-500 block mb-1">Select State</label>
              <select
                value={selectedState}
                onChange={(e) => handleStateDropdownChange(e.target.value)}
                className="w-full md:w-80 px-3 py-2.5 rounded-xl border border-gray-200 bg-white text-xs font-bold text-gray-900"
              >
                {catalog.map((s) => (
                  <option key={s.state} value={s.state}>{s.state}</option>
                ))}
              </select>
            </div>
          )}

          {mode === 'multiple_states' && (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-[11px] font-black uppercase text-gray-500">Select Multiple States</label>
                <span className="text-xs font-bold text-gray-600">{selectedStates.length} selected</span>
              </div>
              <div className="flex flex-wrap gap-2">
                {catalog.map((s) => {
                  const checked = selectedStates.includes(s.state);
                  return (
                    <button
                      key={s.state}
                      type="button"
                      onClick={() => toggleMultiState(s.state)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer ${
                        checked
                          ? 'bg-[#FFD000] border-[#FFD000] text-black'
                          : 'bg-white border-gray-200 text-gray-700 hover:bg-gray-100'
                      }`}
                    >
                      {checked ? '✓ ' : '+ '}{s.state}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {mode === 'across_india' && (
            <div className="flex items-start gap-2.5 text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 p-3 rounded-xl">
              <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
              <div>
                <p className="font-black">Across India Mode</p>
                <p className="text-[11px] mt-0.5">
                  Rides and driver availability will work throughout India without city or state restrictions.
                </p>
              </div>
            </div>
          )}

          <div className="pt-3 border-t border-gray-200 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-black uppercase text-gray-600">Rider Onboarding Regions</span>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={() => setOnboardingSameAsService(true)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer ${
                    onboardingSameAsService ? 'bg-black text-[#FFD000] border-black' : 'bg-white text-gray-700 border-gray-200'
                  }`}
                >
                  Same as Customer Boundary
                </button>
                <button
                  type="button"
                  onClick={() => setOnboardingSameAsService(false)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border cursor-pointer ${
                    !onboardingSameAsService ? 'bg-black text-[#FFD000] border-black' : 'bg-white text-gray-700 border-gray-200'
                  }`}
                >
                  Custom Pre-Onboarding Regions
                </button>
              </div>
            </div>

            {!onboardingSameAsService && (
              <div className="p-3 rounded-xl bg-white border border-gray-200 space-y-2">
                <p className="text-[11px] text-gray-500">
                  Allow riders to register in additional states/cities (e.g. pre-onboard Hyderabad riders while Customers use Andhra Pradesh only).
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {catalog.map((s) => {
                    const active = onboardingZones.includes(s.state);
                    return (
                      <button
                        key={`ob-st-${s.state}`}
                        type="button"
                        onClick={() => setOnboardingZones((prev) => (prev.includes(s.state) ? prev.filter((x) => x !== s.state) : [...prev, s.state]))}
                        className={`px-2.5 py-1 rounded-lg text-[10px] font-bold border cursor-pointer ${
                          active ? 'bg-[#FFD000] border-[#FFD000] text-black' : 'bg-gray-50 border-gray-200 text-gray-700'
                        }`}
                      >
                        {active ? '✓ ' : '+ '}{s.state}
                      </button>
                    );
                  })}
                </div>
                <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-gray-100">
                  <select
                    value={onboardingStateFilter}
                    onChange={(e) => setOnboardingStateFilter(e.target.value)}
                    className="px-2 py-1 rounded-lg border border-gray-200 bg-gray-50 text-[10px] font-bold"
                  >
                    {catalog.map((s) => (
                      <option key={s.state} value={s.state}>{s.state}</option>
                    ))}
                  </select>
                  {(catalog.find((s) => s.state === onboardingStateFilter)?.cities || []).map((c) => {
                    const active = onboardingZones.includes(c.city);
                    return (
                      <button
                        key={`ob-ct-${c.city}`}
                        type="button"
                        onClick={() => setOnboardingZones((prev) => (prev.includes(c.city) ? prev.filter((x) => x !== c.city) : [...prev, c.city]))}
                        className={`px-2 py-1 rounded-lg text-[10px] font-bold border cursor-pointer ${
                          active ? 'bg-black border-black text-[#FFD000]' : 'bg-gray-50 border-gray-200 text-gray-700'
                        }`}
                      >
                        {active ? '✓ ' : '+ '}{c.city}
                      </button>
                    );
                  })}
                </div>
                {onboardingZones.length > 0 && (
                  <p className="text-[11px] font-bold text-emerald-700">
                    Permitted Rider Onboarding: {onboardingZones.join(', ')}
                  </p>
                )}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 border-t border-gray-200">
            <div>
              <label className="text-[11px] font-black uppercase text-gray-500 block mb-1">
                Configuration Label (Optional)
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Hyderabad Launch Zone, TS + AP"
                className="w-full px-3 py-2 rounded-xl border border-gray-200 bg-white text-xs font-semibold text-gray-900"
              />
            </div>
            <div className="flex items-end">
              <label className="flex items-center gap-2 px-3 py-2 rounded-xl bg-white border border-gray-200 text-xs font-bold text-gray-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={enabled}
                  onChange={(e) => setEnabled(e.target.checked)}
                  className="accent-[#FFD000] w-4 h-4"
                />
                <span>Enable Boundary Validation on Save</span>
              </label>
            </div>
          </div>
        </div>

        {formMsg.text && (
          <div className={`p-3 rounded-xl text-xs font-bold flex items-center gap-2 border ${
            formMsg.type === 'error'
              ? 'bg-red-50 border-red-200 text-red-700'
              : 'bg-emerald-50 border-emerald-200 text-emerald-700'
          }`}>
            {formMsg.type === 'error' ? <AlertCircle className="w-4 h-4 shrink-0" /> : <CheckCircle2 className="w-4 h-4 shrink-0" />}
            <span>{formMsg.text}</span>
          </div>
        )}

        <div className="flex flex-wrap gap-2">
          <button
            type="submit"
            disabled={saving}
            className="px-5 py-2.5 rounded-xl bg-[#FFD000] hover:bg-yellow-400 text-black font-black text-xs shadow-xs cursor-pointer disabled:opacity-60 transition"
          >
            {saving ? 'Saving...' : editingId ? 'Update Boundary Settings' : 'Save Boundary Settings'}
          </button>
        </div>
      </form>

      {/* SAVED BOUNDARY CONFIGURATIONS */}
      <div className="bg-white rounded-2xl border border-gray-200 p-4 md:p-5 shadow-xs space-y-3">
        <h3 className="font-black text-sm text-gray-900">Saved Boundary Configurations ({boundaries.length})</h3>
        {boundaries.length === 0 ? (
          <p className="text-xs text-gray-500 py-4 text-center">No boundary configurations saved yet.</p>
        ) : (
          <div className="space-y-2">
            {boundaries.map((b) => (
              <div
                key={b.id}
                className={`p-3.5 rounded-2xl border flex flex-wrap items-center justify-between gap-3 ${
                  b.isActive ? 'bg-[#FFF9DB]/50 border-[#FFD000]' : 'bg-gray-50 border-gray-200'
                }`}
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-black text-xs text-gray-900">{b.name}</span>
                    <span className="px-2 py-0.5 rounded-full bg-gray-900 text-white text-[10px] font-bold uppercase">
                      {String(b.mode || '').replace('_', ' ')}
                    </span>
                    {b.isActive && (
                      <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 text-[10px] font-black uppercase">
                        Active
                      </span>
                    )}
                    {!b.enabled && (
                      <span className="px-2 py-0.5 rounded-full bg-gray-200 text-gray-600 text-[10px] font-black uppercase">
                        Disabled
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-gray-600">{formatBoundarySummary(b)}</p>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {!b.isActive && (
                    <button
                      type="button"
                      onClick={() => handleToggle(b, { isActive: true })}
                      className="px-2.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-black cursor-pointer"
                    >
                      Activate
                    </button>
                  )}
                  {b.isActive && (
                    <button
                      type="button"
                      onClick={() => handleToggle(b, { enabled: !b.enabled })}
                      className="px-2.5 py-1.5 rounded-xl bg-white border border-gray-200 hover:bg-gray-100 text-gray-800 text-[11px] font-bold cursor-pointer"
                    >
                      {b.enabled ? 'Disable' : 'Enable'}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => startEdit(b)}
                    className="px-2.5 py-1.5 rounded-xl bg-white border border-gray-200 hover:bg-yellow-50 text-gray-800 text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <Edit3 className="w-3 h-3" />
                    <span>Edit</span>
                  </button>
                  {!b.isActive && (
                    <button
                      type="button"
                      onClick={() => handleDelete(b)}
                      className="p-1.5 rounded-xl bg-red-50 hover:bg-red-100 text-red-600 cursor-pointer"
                      title="Delete"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default AdminBoundariesModule;
