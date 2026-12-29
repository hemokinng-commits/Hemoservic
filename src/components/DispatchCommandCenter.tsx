import { Radio, Users, Phone, MapPin, ShieldCheck, ArrowLeftRight } from 'lucide-react';
import {
  CurrencyCode,
  DistanceUnit,
  Language,
  NearbyOnlineUnit,
  OsmServiceSpot,
  RequestStatus,
  ServiceRequest,
  Workshop,
} from '../types/truckaid';
import { formatDistance, formatMoney } from '../utils/dispatch';
import { t } from '../utils/i18n';

interface DispatchCommandCenterProps {
  language: Language;
  distanceUnit: DistanceUnit;
  currency: CurrencyCode;
  workshops: Workshop[];
  requests: ServiceRequest[];
  nearbyUnits: NearbyOnlineUnit[];
  osmSpots: OsmServiceSpot[];
  onAssignWorkshop: (requestId: string, workshopId: string) => void;
  onUpdateRequestStatus: (requestId: string, status: RequestStatus) => void;
}

export function DispatchCommandCenter({
  language,
  distanceUnit,
  currency,
  workshops,
  requests,
  nearbyUnits,
  osmSpots,
  onAssignWorkshop,
  onUpdateRequestStatus,
}: DispatchCommandCenterProps) {
  const copy = t(language);
  const availableWorkshops = workshops.filter((w) => w.availability === 'available_24_7');
  const activeOrders = requests.filter((r) => r.status !== 'completed' && r.status !== 'declined');

  return (
    <div className="space-y-6" data-testid="dispatch-command-center">
      <div className="surface-3d rounded-2xl p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold text-[#60A5FA]">
              <Radio className="h-4 w-4" />
              <span>{language === 'ar' ? 'غرفة عمليات الدسباتش' : 'Central Dispatch Command'}</span>
            </div>
            <h2 className="mt-1 text-2xl font-bold text-white">
              {language === 'ar'
                ? 'مراقبة المتواجدين الآن وتوزيع بلاغات الطوارئ'
                : 'Live Road Presence & Emergency Routing'}
            </h2>
          </div>
          <div className="flex flex-wrap items-center gap-6 text-center tabular-nums">
            <div>
              <div className="font-display text-3xl font-bold text-[#F5B800]">{nearbyUnits.length}</div>
              <div className="text-[11px] text-[#9AA4B5]">
                {language === 'ar' ? 'متواجدون الآن' : 'Live Nearby'}
              </div>
            </div>
            <div>
              <div className="font-display text-3xl font-bold text-[#4ADE80]">
                {availableWorkshops.length}
              </div>
              <div className="text-[11px] text-[#9AA4B5]">
                {language === 'ar' ? 'ورش جاهزة 24/7' : '24/7 Ready'}
              </div>
            </div>
            <div>
              <div className="font-display text-3xl font-bold text-[#60A5FA]">{osmSpots.length}</div>
              <div className="text-[11px] text-[#9AA4B5]">
                {language === 'ar' ? 'نقاط OSM حية' : 'OSM Spots'}
              </div>
            </div>
            <div>
              <div className="font-display text-3xl font-bold text-white">{activeOrders.length}</div>
              <div className="text-[11px] text-[#9AA4B5]">
                {language === 'ar' ? 'بلاغات نشطة' : 'Active SOS'}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Live Online People & Units */}
      <section className="grid gap-6 lg:grid-cols-12">
        <div className="surface-3d rounded-2xl p-5 lg:col-span-5">
          <h3 className="flex items-center gap-2 text-base font-bold text-white">
            <Users className="h-4 w-4 text-[#F5B800]" />
            <span>
              {language === 'ar'
                ? 'السائقون والوحدات المتواجدة بالوقت الحالي'
                : 'Active Drivers & Rigs Online Now'}
            </span>
          </h3>
          <div className="mt-4 space-y-3">
            {nearbyUnits.map((unit) => (
              <div
                key={unit.id}
                className="flex items-center justify-between gap-3 rounded-xl border border-[#252B36] bg-[#0D1015] p-3.5"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2 text-sm font-bold text-white">
                    <span className="truncate">{unit.name}</span>
                  </div>
                  <div className="mt-0.5 text-xs text-[#9AA4B5]">
                    {unit.vehicleLabel} ·{' '}
                    {unit.role === 'mechanic'
                      ? language === 'ar'
                        ? 'فني متنقل'
                        : 'Mobile Tech'
                      : language === 'ar'
                        ? 'سائق'
                        : 'Driver'}
                  </div>
                  <div className="mt-1 text-[11px] text-[#4ADE80]">
                    {language === 'ar' ? unit.statusTextAr : unit.statusTextEn}
                  </div>
                </div>
                <a
                  href={`tel:${unit.phone}`}
                  className="btn-3d-steel inline-flex shrink-0 items-center justify-center rounded-lg p-2.5"
                  aria-label={`Call ${unit.name}`}
                >
                  <Phone className="h-4 w-4 text-[#F5B800]" />
                </a>
              </div>
            ))}
          </div>
        </div>

        {/* All Dispatch Requests & Manual Reassignment */}
        <div className="surface-3d rounded-2xl p-5 lg:col-span-7">
          <h3 className="flex items-center gap-2 text-base font-bold text-white">
            <ArrowLeftRight className="h-4 w-4 text-[#60A5FA]" />
            <span>
              {language === 'ar'
                ? 'إدارة وتوجيه البلاغات للورش'
                : 'Global Emergency Queue & Reassignment'}
            </span>
          </h3>

          {requests.length === 0 ? (
            <div className="mt-6 rounded-xl border border-dashed border-[#2C3442] bg-[#0D1015] p-10 text-center text-sm text-[#8E98AB]">
              {language === 'ar'
                ? 'لا توجد بلاغات مسجلة حتى الآن — يمكنك إطلاق بلاغ طوارئ SOS من شاشة السائق ليظهر هنا للتوجيه الفوري.'
                : 'No emergency orders yet — trigger an SOS request from the Driver view to route it here.'}
            </div>
          ) : (
            <div className="mt-4 space-y-3">
              {requests.map((req) => (
                <div
                  key={req.id}
                  className="rounded-xl border border-[#272D38] bg-[#0D1015] p-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="font-mono font-bold text-[#F5B800]">#{req.id.slice(0, 8)}</span>
                        <span className="text-[#5C6678]">·</span>
                        <span className="font-bold text-white">{req.driverName}</span>
                        <span className="text-[#5C6678]">·</span>
                        <span className="text-[#9AA4B5]">{req.vehicleModel}</span>
                      </div>
                      <p className="mt-1 text-xs text-[#9AA4B5]">
                        {req.description} ·{' '}
                        <span dir="ltr">{formatDistance(req.distanceKm, distanceUnit)}</span> ·{' '}
                        <span dir="ltr">{formatMoney(req.estimatedTotalUsd, currency)}</span>
                      </p>
                    </div>
                    <span className="text-xs font-semibold text-[#60A5FA]">
                      {copy.status[req.status]}
                    </span>
                  </div>

                  <div className="mt-3 flex flex-wrap items-center gap-3 border-t border-[#1F2530] pt-3">
                    <label className="flex flex-1 items-center gap-2 text-xs text-[#9AA4B5]">
                      <ShieldCheck className="h-3.5 w-3.5 text-[#4ADE80]" />
                      <select
                        value={req.workshopId}
                        onChange={(e) => onAssignWorkshop(req.id, e.target.value)}
                        className="recessed-input flex-1 rounded-lg px-2.5 py-1.5 text-xs text-white"
                      >
                        {workshops.map((ws) => (
                          <option key={ws.id} value={ws.id}>
                            {language === 'ar' ? ws.nameAr : ws.nameEn}
                          </option>
                        ))}
                      </select>
                    </label>
                    <select
                      value={req.status}
                      onChange={(e) => onUpdateRequestStatus(req.id, e.target.value as RequestStatus)}
                      className="recessed-input rounded-lg px-2.5 py-1.5 text-xs font-semibold text-[#F5B800]"
                    >
                      <option value="received">{copy.status.received}</option>
                      <option value="en_route">{copy.status.en_route}</option>
                      <option value="on_site">{copy.status.on_site}</option>
                      <option value="completed">{copy.status.completed}</option>
                      <option value="declined">{copy.status.declined}</option>
                    </select>
                  </div>
                </div>
              ))}
            </div>
          )}

          {osmSpots.length > 0 && (
            <div className="mt-5 border-t border-[#232934] pt-4">
              <div className="flex items-center gap-2 text-xs font-semibold text-[#9AA4B5]">
                <MapPin className="h-3.5 w-3.5 text-[#F5B800]" />
                <span>
                  {language === 'ar'
                    ? `تم جلب ${osmSpots.length} موقع خدمة حقيقي من OpenStreetMap Overpass حول المسار`
                    : `Synced ${osmSpots.length} live OpenStreetMap service stations around corridor`}
                </span>
              </div>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
