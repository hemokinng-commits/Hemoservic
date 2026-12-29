import React, { useState } from 'react';
import { X, Upload, ShieldCheck, CreditCard, Banknote, AlertTriangle } from 'lucide-react';
import {
  CurrencyCode,
  DistanceUnit,
  FaultType,
  Language,
  PaymentMethod,
  VehicleType,
  WorkshopWithMetrics,
} from '../types/truckaid';
import { estimateServicePricing, formatDistance, formatMoney } from '../utils/dispatch';
import { t } from '../utils/i18n';

interface DispatchModalProps {
  workshop: WorkshopWithMetrics;
  isSos: boolean;
  defaultVehicle: VehicleType;
  defaultFault: FaultType;
  defaultHighwayNote: string;
  language: Language;
  distanceUnit: DistanceUnit;
  currency: CurrencyCode;
  onClose: () => void;
  onSubmit: (payload: {
    driverName: string;
    driverPhone: string;
    vehicleType: VehicleType;
    vehicleModel: string;
    faultType: FaultType;
    description: string;
    highwayNote: string;
    paymentMethod: PaymentMethod;
    mediaPreview?: string;
    mediaName?: string;
  }) => void;
}

export function DispatchModal({
  workshop,
  isSos,
  defaultVehicle,
  defaultFault,
  defaultHighwayNote,
  language,
  distanceUnit,
  currency,
  onClose,
  onSubmit,
}: DispatchModalProps) {
  const copy = t(language);
  const [driverName, setDriverName] = useState('');
  const [driverPhone, setDriverPhone] = useState('');
  const [vehicleType, setVehicleType] = useState<VehicleType>(defaultVehicle);
  const [vehicleModel, setVehicleModel] = useState('');
  const [faultType, setFaultType] = useState<FaultType>(defaultFault);
  const [highwayNote, setHighwayNote] = useState(defaultHighwayNote);
  const [description, setDescription] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('stripe');
  const [mediaPreview, setMediaPreview] = useState<string | undefined>();
  const [mediaName, setMediaName] = useState<string | undefined>();
  const [error, setError] = useState('');

  const pricing = estimateServicePricing(workshop, workshop.distanceKm, faultType);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setMediaName(file.name);
    if (file.type.startsWith('image/')) {
      const reader = new FileReader();
      reader.onload = () => setMediaPreview(String(reader.result));
      reader.readAsDataURL(file);
    } else {
      setMediaPreview(undefined);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (driverName.trim().length < 2) {
      setError(language === 'ar' ? 'يرجى إدخال اسم السائق.' : 'Please enter the driver name.');
      return;
    }
    if (driverPhone.trim().length < 6) {
      setError(language === 'ar' ? 'يرجى إدخال رقم جوال صحيح.' : 'Please enter a valid phone number.');
      return;
    }
    if (vehicleModel.trim().length < 2) {
      setError(
        language === 'ar' ? 'يرجى إدخال نوع وموديل الشاحنة أو رقم اللوحة.' : 'Please enter truck model or plate number.'
      );
      return;
    }
    setError('');
    onSubmit({
      driverName: driverName.trim(),
      driverPhone: driverPhone.trim(),
      vehicleType,
      vehicleModel: vehicleModel.trim(),
      faultType,
      description:
        description.trim() ||
        (language === 'ar'
          ? `عطل ${copy.faults[faultType]} في ${copy.vehicles[vehicleType]} على الطريق.`
          : `${copy.faults[faultType]} breakdown on ${copy.vehicles[vehicleType]}.`),
      highwayNote: highwayNote.trim(),
      paymentMethod,
      mediaPreview,
      mediaName,
    });
  };

  return (
    <div
      className="fixed inset-0 z-[1000] flex items-center justify-center bg-black/75 p-4"
      role="dialog"
      aria-modal="true"
      aria-label={copy.confirmDispatch}
    >
      <div className="surface-3d max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl p-6">
        <div className="flex items-start justify-between gap-4 border-b border-[#272D38] pb-4">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold text-[#F5B800]">
              {isSos && <AlertTriangle className="h-4 w-4 text-[#FF4D4D]" />}
              <span>{isSos ? (language === 'ar' ? 'طلب طوارئ SOS فوري' : 'Instant SOS Dispatch') : copy.requestNow}</span>
              {workshop.verified && (
                <>
                  <span className="text-[#5C6678]">·</span>
                  <span className="inline-flex items-center gap-1 text-[#22C55E]">
                    <ShieldCheck className="h-3.5 w-3.5" />
                    {copy.verified}
                  </span>
                </>
              )}
            </div>
            <h2 className="mt-1 text-xl font-bold text-white">
              {language === 'ar' ? workshop.nameAr : workshop.nameEn}
            </h2>
            <p className="mt-0.5 text-xs text-[#9AA4B5] tabular-nums">
              {formatDistance(workshop.distanceKm, distanceUnit)} · {copy.etaLabel}: {workshop.etaMinutes} {copy.min}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-[#303746] p-2 text-[#A8B2C4] hover:text-white"
            aria-label={copy.close}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block text-xs font-medium text-[#CFD6E3]">
              {copy.driverName} *
              <input
                type="text"
                value={driverName}
                onChange={(e) => setDriverName(e.target.value)}
                className="recessed-input mt-1.5 w-full rounded-lg px-3 py-2.5 text-sm text-white"
                placeholder={language === 'ar' ? 'مثال: خالد الحربي' : 'e.g. Khalid Al-Harbi'}
              />
            </label>
            <label className="block text-xs font-medium text-[#CFD6E3]">
              {copy.driverPhone} *
              <input
                type="tel"
                value={driverPhone}
                onChange={(e) => setDriverPhone(e.target.value)}
                className="recessed-input mt-1.5 w-full rounded-lg px-3 py-2.5 font-mono text-sm text-white"
                placeholder="+966 5X XXX XXXX"
                dir="ltr"
              />
            </label>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block text-xs font-medium text-[#CFD6E3]">
              {copy.vehicleLabel}
              <select
                value={vehicleType}
                onChange={(e) => setVehicleType(e.target.value as VehicleType)}
                className="recessed-input mt-1.5 w-full rounded-lg px-3 py-2.5 text-sm text-white"
              >
                <option value="truck">{copy.vehicles.truck}</option>
                <option value="trailer">{copy.vehicles.trailer}</option>
                <option value="reefer">{copy.vehicles.reefer}</option>
              </select>
            </label>
            <label className="block text-xs font-medium text-[#CFD6E3]">
              {copy.faultLabel}
              <select
                value={faultType}
                onChange={(e) => setFaultType(e.target.value as FaultType)}
                className="recessed-input mt-1.5 w-full rounded-lg px-3 py-2.5 text-sm text-white"
              >
                <option value="tires">{copy.faults.tires}</option>
                <option value="mechanical">{copy.faults.mechanical}</option>
                <option value="electrical">{copy.faults.electrical}</option>
                <option value="towing">{copy.faults.towing}</option>
                <option value="cooling">{copy.faults.cooling}</option>
              </select>
            </label>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block text-xs font-medium text-[#CFD6E3]">
              {copy.vehicleModel} *
              <input
                type="text"
                value={vehicleModel}
                onChange={(e) => setVehicleModel(e.target.value)}
                className="recessed-input mt-1.5 w-full rounded-lg px-3 py-2.5 text-sm text-white"
                placeholder="Mercedes Actros 1845 · KSA 4821"
              />
            </label>
            <label className="block text-xs font-medium text-[#CFD6E3]">
              {copy.highwayNote}
              <input
                type="text"
                value={highwayNote}
                onChange={(e) => setHighwayNote(e.target.value)}
                className="recessed-input mt-1.5 w-full rounded-lg px-3 py-2.5 text-sm text-white"
              />
            </label>
          </div>

          <label className="block text-xs font-medium text-[#CFD6E3]">
            {copy.faultDetails}
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="recessed-input mt-1.5 w-full rounded-lg px-3 py-2 text-sm text-white"
              placeholder={
                language === 'ar'
                  ? 'اشرح حالة العطل بإيجاز (مثال: انفجار إطار المحور الخلفي الأيمن).'
                  : 'Briefly describe the issue (e.g. blown rear-right drive axle tire).'
              }
            />
          </label>

          {/* Media Upload Preview */}
          <div>
            <label className="flex cursor-pointer items-center justify-between gap-3 rounded-lg border border-dashed border-[#3A4354] bg-[#0E1116] px-4 py-3 text-xs text-[#CBD5E1] hover:border-[#F5B800]">
              <span className="flex items-center gap-2">
                <Upload className="h-4 w-4 text-[#F5B800]" />
                <span>{mediaName ? mediaName : copy.uploadMedia}</span>
              </span>
              <span className="font-semibold text-[#F5B800]">
                {language === 'ar' ? 'اختر ملف' : 'Browse'}
              </span>
              <input type="file" accept="image/*,video/*" onChange={handleFileChange} className="hidden" />
            </label>
            {mediaPreview && (
              <img
                src={mediaPreview}
                alt="Fault diagnostic preview"
                className="mt-2 h-24 w-40 rounded-lg border border-[#2C3340] object-cover"
              />
            )}
          </div>

          {/* Payment Options */}
          <div>
            <div className="mb-2 text-xs font-medium text-[#CFD6E3]">
              {language === 'ar' ? 'طريقة الدفع' : 'Payment Method'}
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => setPaymentMethod('stripe')}
                className={`flex items-center gap-2.5 rounded-lg border p-3 text-start text-xs font-semibold transition-colors ${
                  paymentMethod === 'stripe'
                    ? 'border-[#F5B800] bg-[#F5B800]/12 text-[#F5B800]'
                    : 'border-[#2D3545] bg-[#11151B] text-[#B8C2D4]'
                }`}
              >
                <CreditCard className="h-4 w-4 shrink-0" />
                <span>{copy.paymentStripe}</span>
              </button>
              <button
                type="button"
                onClick={() => setPaymentMethod('direct')}
                className={`flex items-center gap-2.5 rounded-lg border p-3 text-start text-xs font-semibold transition-colors ${
                  paymentMethod === 'direct'
                    ? 'border-[#F5B800] bg-[#F5B800]/12 text-[#F5B800]'
                    : 'border-[#2D3545] bg-[#11151B] text-[#B8C2D4]'
                }`}
              >
                <Banknote className="h-4 w-4 shrink-0" />
                <span>{copy.paymentDirect}</span>
              </button>
            </div>
          </div>

          {/* Pricing Breakdown */}
          <div className="rounded-xl border border-[#282E3A] bg-[#0D1015] p-4 text-xs">
            <div className="flex items-center justify-between text-[#9AA4B5]">
              <span>{copy.calloutFee}</span>
              <span className="font-mono tabular-nums text-[#E2E8F0]">
                {formatMoney(pricing.calloutUsd, currency)}
              </span>
            </div>
            <div className="mt-1.5 flex items-center justify-between text-[#9AA4B5]">
              <span>
                {faultType === 'towing'
                  ? language === 'ar'
                    ? 'تقدير ونش السحب حسب المسافة'
                    : 'Est. Heavy Towing Rate'
                  : language === 'ar'
                    ? 'تقدير الإصلاح الأولي'
                    : 'Est. Service Labor'}
              </span>
              <span className="font-mono tabular-nums text-[#E2E8F0]">
                {formatMoney(pricing.serviceUsd, currency)}
              </span>
            </div>
            <div className="mt-2.5 flex items-center justify-between border-t border-[#262D3A] pt-2.5 text-sm font-bold text-white">
              <span>{copy.estimatedFrom}</span>
              <span className="font-mono tabular-nums text-[#F5B800]">
                {formatMoney(pricing.totalUsd, currency)}
              </span>
            </div>
          </div>

          {error && (
            <p className="rounded-lg border border-[#7F1D1D] bg-[#3B1212] px-3 py-2 text-xs text-[#FCA5A5]">
              {error}
            </p>
          )}

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="btn-3d-steel rounded-lg px-5 py-2.5 text-xs font-semibold"
            >
              {copy.close}
            </button>
            <button
              type="submit"
              className={`${isSos ? 'btn-3d-sos' : 'btn-3d-amber'} rounded-lg px-6 py-2.5 text-xs font-bold`}
            >
              {copy.confirmDispatch}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
