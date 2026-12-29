import React, { useState } from 'react';
import { Plus, ShieldCheck, Check, X, Truck, Star } from 'lucide-react';
import {
  AvailabilityStatus,
  CurrencyCode,
  DistanceUnit,
  FaultType,
  GlobalCity,
  Language,
  RequestStatus,
  ServiceRequest,
  VehicleType,
  Workshop,
} from '../types/truckaid';
import { convertDistance, formatMoney } from '../utils/dispatch';
import { t } from '../utils/i18n';

interface WorkshopDashboardProps {
  workshops: Workshop[];
  cities: GlobalCity[];
  requests: ServiceRequest[];
  selectedCityId: string;
  language: Language;
  distanceUnit: DistanceUnit;
  currency: CurrencyCode;
  onUpdateWorkshop: (id: string, patch: Partial<Workshop>) => void;
  onUpdateRequestStatus: (requestId: string, status: RequestStatus) => void;
  onRegisterWorkshop: (workshop: Workshop) => void;
}

export function WorkshopDashboard({
  workshops,
  cities,
  requests,
  selectedCityId,
  language,
  distanceUnit,
  currency,
  onUpdateWorkshop,
  onUpdateRequestStatus,
  onRegisterWorkshop,
}: WorkshopDashboardProps) {
  const copy = t(language);
  const [activeWorkshopId, setActiveWorkshopId] = useState<string>(workshops[0]?.id ?? '');
  const [showRegister, setShowRegister] = useState(false);

  // Registration form state
  const [nameAr, setNameAr] = useState('');
  const [nameEn, setNameEn] = useState('');
  const [cityId, setCityId] = useState(selectedCityId);
  const [phone, setPhone] = useState('');
  const [calloutUsd, setCalloutUsd] = useState('60');
  const [hourlyUsd, setHourlyUsd] = useState('75');
  const [vehicles, setVehicles] = useState<VehicleType[]>(['truck', 'trailer']);
  const [faults, setFaults] = useState<FaultType[]>(['tires', 'mechanical']);
  const [formError, setFormError] = useState('');

  const activeWorkshop = workshops.find((w) => w.id === activeWorkshopId) ?? workshops[0];
  const workshopRequests = requests.filter((r) => r.workshopId === activeWorkshop?.id);
  const allRelevantRequests = workshopRequests.length > 0 ? workshopRequests : requests;

  const completedRevenueUsd = requests
    .filter((r) => r.status === 'completed')
    .reduce((acc, r) => acc + r.estimatedTotalUsd, 0);

  const toggleVehicle = (v: VehicleType) => {
    setVehicles((prev) => (prev.includes(v) ? prev.filter((x) => x !== v) : [...prev, v]));
  };

  const toggleFault = (f: FaultType) => {
    setFaults((prev) => (prev.includes(f) ? prev.filter((x) => x !== f) : [...prev, f]));
  };

  const handleRegisterSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!nameAr.trim() && !nameEn.trim()) {
      setFormError(language === 'ar' ? 'يرجى إدخال اسم الورشة.' : 'Please enter a workshop name.');
      return;
    }
    if (phone.trim().length < 6) {
      setFormError(language === 'ar' ? 'يرجى إدخال رقم هاتف صحيح.' : 'Please enter a valid phone number.');
      return;
    }
    if (vehicles.length === 0 || faults.length === 0) {
      setFormError(
        language === 'ar'
          ? 'اختر نوع مركبة واحد وعطل واحد على الأقل.'
          : 'Select at least one vehicle type and one fault specialty.'
      );
      return;
    }

    const targetCity = cities.find((c) => c.id === cityId) ?? cities[0];
    const jitterLat = (Math.random() - 0.5) * 0.08;
    const jitterLng = (Math.random() - 0.5) * 0.08;
    const newWs: Workshop = {
      id: `ws-custom-${Date.now()}`,
      cityId: targetCity.id,
      nameAr: nameAr.trim() || nameEn.trim(),
      nameEn: nameEn.trim() || nameAr.trim(),
      location: {
        lat: targetCity.center.lat + jitterLat,
        lng: targetCity.center.lng + jitterLng,
      },
      addressAr: targetCity.highwayAr,
      addressEn: targetCity.highwayEn,
      phone: phone.trim(),
      whatsapp: phone.replace(/[^\d]/g, ''),
      verified: true,
      availability: 'available_24_7',
      coverageRadiusKm: 110,
      vehicles,
      faults,
      rating: 5.0,
      reviewCount: 0,
      calloutFeeUsd: Math.max(15, Number(calloutUsd) || 60),
      hourlyRateUsd: Math.max(20, Number(hourlyUsd) || 75),
      towPerKmUsd: 3.8,
      avgResponseMin: 24,
      mobileUnits: 2,
      reviews: [],
    };

    onRegisterWorkshop(newWs);
    setActiveWorkshopId(newWs.id);
    setShowRegister(false);
    setNameAr('');
    setNameEn('');
    setPhone('');
    setFormError('');
  };

  if (!activeWorkshop) return null;

  return (
    <div className="space-y-6" data-testid="workshop-dashboard">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-white">{copy.workshopPanelTitle}</h2>
          <p className="mt-1 text-xs text-[#9AA4B5]">
            {language === 'ar'
              ? 'حدث حالة التوفر، نطاق التغطية الجغرافي، وأدر طلبات الطوارئ الواردة بشكل مباشر.'
              : 'Update live availability, coverage radius, and dispatch incoming emergency truck orders.'}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowRegister((prev) => !prev)}
          className="btn-3d-amber inline-flex items-center gap-2 rounded-lg px-4 py-2.5 text-xs font-bold whitespace-nowrap"
        >
          <Plus className="h-4 w-4" />
          <span>{copy.registerWorkshop}</span>
        </button>
      </div>

      {/* Register New Workshop Form */}
      {showRegister && (
        <form onSubmit={handleRegisterSubmit} className="surface-3d space-y-4 rounded-2xl p-5">
          <div className="flex items-center justify-between border-b border-[#272D38] pb-3">
            <h3 className="text-base font-bold text-[#F5B800]">{copy.registerWorkshop}</h3>
            <button
              type="button"
              onClick={() => setShowRegister(false)}
              className="text-xs text-[#9AA4B5] hover:text-white"
            >
              {copy.close}
            </button>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block text-xs font-medium text-[#CFD6E3]">
              {language === 'ar' ? 'اسم الورشة (عربي)' : 'Workshop Name (Arabic)'}
              <input
                type="text"
                value={nameAr}
                onChange={(e) => setNameAr(e.target.value)}
                className="recessed-input mt-1.5 w-full rounded-lg px-3 py-2 text-sm text-white"
                placeholder={language === 'ar' ? 'ورشة الإنقاذ السريع للشاحنات' : 'Quick Heavy Rescue'}
              />
            </label>
            <label className="block text-xs font-medium text-[#CFD6E3]">
              {language === 'ar' ? 'اسم الورشة (إنجليزي)' : 'Workshop Name (English)'}
              <input
                type="text"
                value={nameEn}
                onChange={(e) => setNameEn(e.target.value)}
                className="recessed-input mt-1.5 w-full rounded-lg px-3 py-2 text-sm text-white"
                placeholder="Apex Heavy Recovery"
              />
            </label>
          </div>
          <div className="grid gap-4 sm:grid-cols-4">
            <label className="block text-xs font-medium text-[#CFD6E3]">
              {language === 'ar' ? 'المدينة' : 'City Corridor'}
              <select
                value={cityId}
                onChange={(e) => setCityId(e.target.value)}
                className="recessed-input mt-1.5 w-full rounded-lg px-3 py-2 text-sm text-white"
              >
                {cities.map((c) => (
                  <option key={c.id} value={c.id}>
                    {language === 'ar' ? c.nameAr : c.nameEn}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-xs font-medium text-[#CFD6E3]">
              {copy.driverPhone}
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="recessed-input mt-1.5 w-full rounded-lg px-3 py-2 font-mono text-sm text-white"
                dir="ltr"
                placeholder="+966501234567"
              />
            </label>
            <label className="block text-xs font-medium text-[#CFD6E3]">
              {language === 'ar' ? 'رسوم الكشف (USD)' : 'Call-out Fee (USD)'}
              <input
                type="number"
                value={calloutUsd}
                onChange={(e) => setCalloutUsd(e.target.value)}
                className="recessed-input mt-1.5 w-full rounded-lg px-3 py-2 font-mono text-sm text-white"
              />
            </label>
            <label className="block text-xs font-medium text-[#CFD6E3]">
              {language === 'ar' ? 'سعر الساعة (USD)' : 'Hourly Rate (USD)'}
              <input
                type="number"
                value={hourlyUsd}
                onChange={(e) => setHourlyUsd(e.target.value)}
                className="recessed-input mt-1.5 w-full rounded-lg px-3 py-2 font-mono text-sm text-white"
              />
            </label>
          </div>
          <div className="flex flex-wrap gap-6">
            <div>
              <span className="text-xs font-medium text-[#9AA4B5]">{copy.vehicleLabel}</span>
              <div className="mt-1.5 flex gap-1.5">
                {(['truck', 'trailer', 'reefer'] as VehicleType[]).map((v) => (
                  <button
                    key={v}
                    type="button"
                    onClick={() => toggleVehicle(v)}
                    className={`rounded-md px-3 py-1.5 text-xs font-semibold ${
                      vehicles.includes(v)
                        ? 'bg-[#F5B800] text-[#0B0D10]'
                        : 'border border-[#303746] bg-[#10141A] text-[#9AA4B5]'
                    }`}
                  >
                    {copy.vehicles[v]}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <span className="text-xs font-medium text-[#9AA4B5]">{copy.faultLabel}</span>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {(['tires', 'mechanical', 'electrical', 'towing', 'cooling'] as FaultType[]).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => toggleFault(f)}
                    className={`rounded-md px-3 py-1.5 text-xs font-semibold ${
                      faults.includes(f)
                        ? 'bg-[#F5B800] text-[#0B0D10]'
                        : 'border border-[#303746] bg-[#10141A] text-[#9AA4B5]'
                    }`}
                  >
                    {copy.faults[f]}
                  </button>
                ))}
              </div>
            </div>
          </div>
          {formError && (
            <p className="rounded-lg border border-[#7F1D1D] bg-[#3B1212] px-3 py-2 text-xs text-[#FCA5A5]">
              {formError}
            </p>
          )}
          <div className="flex justify-end gap-2">
            <button type="submit" className="btn-3d-amber rounded-lg px-5 py-2 text-xs font-bold">
              {language === 'ar' ? 'اعتماد وإضافة للخريطة' : 'Publish to Global Map'}
            </button>
          </div>
        </form>
      )}

      {/* Workshop Switcher + KPI Summary */}
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="surface-3d rounded-2xl p-5 lg:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <label className="text-xs font-medium text-[#9AA4B5]">
              {copy.workshopSelect}
              <select
                value={activeWorkshop.id}
                onChange={(e) => setActiveWorkshopId(e.target.value)}
                className="recessed-input ms-3 rounded-lg px-3 py-2 text-sm font-semibold text-white"
              >
                {workshops.map((ws) => (
                  <option key={ws.id} value={ws.id}>
                    {language === 'ar' ? ws.nameAr : ws.nameEn}
                  </option>
                ))}
              </select>
            </label>
            {activeWorkshop.verified && (
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#22C55E]">
                <ShieldCheck className="h-4 w-4" />
                {copy.verified}
              </span>
            )}
          </div>

          <div className="mt-5 grid gap-5 sm:grid-cols-2">
            <div>
              <div className="mb-2 text-xs font-medium text-[#9AA4B5]">
                {language === 'ar' ? 'حالة التوفر الفورية' : 'Live Availability Status'}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {(['available_24_7', 'busy', 'offline'] as AvailabilityStatus[]).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => onUpdateWorkshop(activeWorkshop.id, { availability: st })}
                    className={`rounded-lg border px-3 py-2 text-xs font-semibold transition-colors ${
                      activeWorkshop.availability === st
                        ? st === 'available_24_7'
                          ? 'border-[#22C55E] bg-[#22C55E]/15 text-[#4ADE80]'
                          : st === 'busy'
                            ? 'border-[#F5B800] bg-[#F5B800]/15 text-[#F5B800]'
                            : 'border-[#E02424] bg-[#E02424]/15 text-[#FCA5A5]'
                        : 'border-[#2A313E] bg-[#0F1218] text-[#8E98AB]'
                    }`}
                  >
                    {copy.availability[st]}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="mb-2 flex items-center justify-between text-xs font-medium text-[#9AA4B5]">
                <span>{copy.coverageRadius}</span>
                <span className="font-mono font-bold text-[#F5B800] tabular-nums" dir="ltr">
                  {Math.round(convertDistance(activeWorkshop.coverageRadiusKm, distanceUnit))}{' '}
                  {distanceUnit}
                </span>
              </div>
              <input
                type="range"
                min={25}
                max={300}
                step={5}
                value={activeWorkshop.coverageRadiusKm}
                onChange={(e) =>
                  onUpdateWorkshop(activeWorkshop.id, { coverageRadiusKm: Number(e.target.value) })
                }
                className="w-full accent-[#F5B800]"
              />
            </div>
          </div>
        </div>

        <div className="surface-3d flex flex-col justify-between rounded-2xl p-5">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <div className="text-[11px] text-[#8E98AB]">
                {language === 'ar' ? 'إجمالي الطلبات' : 'Total Orders'}
              </div>
              <div className="mt-1 font-display text-3xl font-bold text-white tabular-nums">
                {requests.length}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-[#8E98AB]">
                {language === 'ar' ? 'التقييم العام' : 'Avg. Rating'}
              </div>
              <div className="mt-1 flex items-center gap-1 font-display text-3xl font-bold text-[#F5B800] tabular-nums">
                {activeWorkshop.rating.toFixed(1)}
                <Star className="h-5 w-5 fill-[#F5B800] text-[#F5B800]" />
              </div>
            </div>
            <div>
              <div className="text-[11px] text-[#8E98AB]">
                {language === 'ar' ? 'الوحدات المتنقلة' : 'Mobile Rigs'}
              </div>
              <div className="mt-1 font-display text-3xl font-bold text-white tabular-nums">
                {activeWorkshop.mobileUnits}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-[#8E98AB]">
                {language === 'ar' ? 'فواتير مكتملة' : 'Completed'}
              </div>
              <div className="mt-1 font-mono text-xl font-bold text-[#4ADE80] tabular-nums" dir="ltr">
                {formatMoney(completedRevenueUsd, currency)}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Incoming Orders Queue */}
      <section className="surface-3d overflow-hidden rounded-2xl">
        <div className="flex items-center justify-between border-b border-[#272D38] px-5 py-4">
          <h3 className="flex items-center gap-2 text-base font-bold text-white">
            <Truck className="h-4 w-4 text-[#F5B800]" />
            <span>{copy.incomingOrders}</span>
          </h3>
          <span className="font-mono text-xs text-[#9AA4B5] tabular-nums">
            {allRelevantRequests.length}
          </span>
        </div>

        {allRelevantRequests.length === 0 ? (
          <div className="px-6 py-12 text-center text-sm text-[#8E98AB]">{copy.noIncomingOrders}</div>
        ) : (
          <div className="divide-y divide-[#232934]">
            {allRelevantRequests.map((req) => (
              <div
                key={req.id}
                className="flex flex-wrap items-center justify-between gap-4 px-5 py-4 hover:bg-white/[0.02]"
              >
                <div className="min-w-[240px] flex-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-mono font-semibold text-[#F5B800]">
                      #{req.id.slice(0, 8)}
                    </span>
                    <span className="text-[#5C6678]">·</span>
                    <span className="font-bold text-white">{req.driverName}</span>
                    <span className="text-[#5C6678]">·</span>
                    <span className="text-[#B8C2D4]">{req.vehicleModel}</span>
                    <span className="text-[#5C6678]">·</span>
                    <span className="text-[#9AA4B5]">
                      {copy.vehicles[req.vehicleType]} / {copy.faults[req.faultType]}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-[#9AA4B5]">
                    {req.description} — {req.highwayNote}
                  </p>
                  <div className="mt-1.5 text-[11px] text-[#7F8A9E] tabular-nums">
                    {copy.status[req.status]} · {formatMoney(req.estimatedTotalUsd, currency)} ·{' '}
                    {req.paymentMethod === 'stripe' ? 'Stripe' : language === 'ar' ? 'دفع مباشر' : 'Direct Pay'}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {req.status === 'received' && (
                    <>
                      <button
                        type="button"
                        onClick={() => onUpdateRequestStatus(req.id, 'en_route')}
                        className="btn-3d-amber inline-flex items-center gap-1 rounded-lg px-3 py-2 text-xs font-bold"
                      >
                        <Check className="h-3.5 w-3.5" />
                        <span>{copy.acceptDispatch}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onUpdateRequestStatus(req.id, 'declined')}
                        className="btn-3d-steel inline-flex items-center gap-1 rounded-lg px-3 py-2 text-xs font-semibold text-[#FCA5A5]"
                      >
                        <X className="h-3.5 w-3.5" />
                        <span>{copy.declineOrder}</span>
                      </button>
                    </>
                  )}
                  {req.status === 'en_route' && (
                    <button
                      type="button"
                      onClick={() => onUpdateRequestStatus(req.id, 'on_site')}
                      className="btn-3d-amber rounded-lg px-3 py-2 text-xs font-bold"
                    >
                      {copy.markOnSite}
                    </button>
                  )}
                  {req.status === 'on_site' && (
                    <button
                      type="button"
                      onClick={() => onUpdateRequestStatus(req.id, 'completed')}
                      className="btn-3d-amber rounded-lg px-3 py-2 text-xs font-bold"
                    >
                      {copy.completeOrder}
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
