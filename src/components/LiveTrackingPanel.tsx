import React, { useState } from 'react';
import {
  Phone,
  MessageSquare,
  Send,
  Star,
  CheckCircle2,
  Navigation,
  ExternalLink,
  X,
} from 'lucide-react';
import { CurrencyCode, DistanceUnit, Language, ServiceRequest } from '../types/truckaid';
import { formatDistance, formatMoney } from '../utils/dispatch';
import { t } from '../utils/i18n';

interface LiveTrackingPanelProps {
  request: ServiceRequest;
  workshopPhone: string;
  workshopWhatsapp: string;
  language: Language;
  distanceUnit: DistanceUnit;
  currency: CurrencyCode;
  onAdvanceSimulation: () => void;
  onSendChat: (text: string) => void;
  onSubmitReview: (rating: number, comment: string) => void;
  onDismiss: () => void;
}

const STEPS: ServiceRequest['status'][] = ['received', 'en_route', 'on_site', 'completed'];

export function LiveTrackingPanel({
  request,
  workshopPhone,
  workshopWhatsapp,
  language,
  distanceUnit,
  currency,
  onAdvanceSimulation,
  onSendChat,
  onSubmitReview,
  onDismiss,
}: LiveTrackingPanelProps) {
  const copy = t(language);
  const [chatOpen, setChatOpen] = useState(false);
  const [chatText, setChatText] = useState('');
  const [rating, setRating] = useState(5);
  const [reviewComment, setReviewComment] = useState('');

  const stepIndex = Math.max(0, STEPS.indexOf(request.status));
  const remainingKm = Math.max(0, request.distanceKm * (1 - request.progress));
  const remainingEta =
    request.status === 'completed' || request.status === 'on_site'
      ? 0
      : Math.max(1, Math.round(request.etaMinutes * (1 - request.progress)));

  const handleChatSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatText.trim()) return;
    onSendChat(chatText.trim());
    setChatText('');
  };

  const handleReviewSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSubmitReview(
      rating,
      reviewComment.trim() ||
        (language === 'ar' ? 'خدمة ممتازة واستجابة سريعة على الطريق.' : 'Fast roadside recovery and great service.')
    );
    setReviewComment('');
  };

  return (
    <section
      className="surface-3d rounded-2xl p-5"
      aria-label={copy.activeTracking}
      data-testid="live-tracking-panel"
    >
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#272D38] pb-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold text-[#F5B800]">
            <Navigation className="h-4 w-4" />
            <span>{copy.activeTracking}</span>
            <span className="text-[#5C6678]">·</span>
            <span className="font-mono text-[#CBD5E1]">{request.id.slice(0, 8)}</span>
          </div>
          <h3 className="mt-1 text-lg font-bold text-white">
            {language === 'ar' ? request.workshopNameAr : request.workshopNameEn}
          </h3>
          <p className="mt-0.5 text-xs text-[#9AA4B5] tabular-nums">
            {copy.status[request.status]} · {formatDistance(remainingKm, distanceUnit)} ·{' '}
            {formatMoney(request.estimatedTotalUsd, currency)}
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="rounded-lg border border-[#2C3442] bg-[#0D1015] px-4 py-2 text-center">
            <div className="text-[10px] text-[#8E98AB]">{copy.liveEta}</div>
            <div className="font-mono text-xl font-bold text-[#F5B800] tabular-nums">
              {remainingEta} {copy.min}
            </div>
          </div>
          <button
            type="button"
            onClick={onDismiss}
            className="rounded-lg border border-[#303746] p-2 text-[#9AA4B5] hover:text-white"
            aria-label={copy.close}
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* 4-Step Progress Bar */}
      <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {STEPS.map((st, idx) => {
          const active = idx <= stepIndex && request.status !== 'declined';
          return (
            <div
              key={st}
              className={`rounded-lg border px-3 py-2.5 text-xs font-semibold ${
                active
                  ? 'border-[#F5B800]/60 bg-[#F5B800]/10 text-[#F5B800]'
                  : 'border-[#252B36] bg-[#0F1217] text-[#6B768A]'
              }`}
            >
              <div className="font-mono text-[10px] tabular-nums">0{idx + 1}</div>
              <div className="mt-0.5">{copy.status[st]}</div>
            </div>
          );
        })}
      </div>

      {/* Action Buttons */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <a
            href={`tel:${workshopPhone}`}
            className="btn-3d-steel inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold"
          >
            <Phone className="h-3.5 w-3.5 text-[#F5B800]" />
            <span>{copy.call}</span>
          </a>
          <a
            href={`https://wa.me/${workshopWhatsapp}`}
            target="_blank"
            rel="noreferrer"
            className="btn-3d-steel inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold"
          >
            <ExternalLink className="h-3.5 w-3.5 text-[#22C55E]" />
            <span>{copy.whatsapp}</span>
          </a>
          <button
            type="button"
            onClick={() => setChatOpen((prev) => !prev)}
            className="btn-3d-steel inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold"
          >
            <MessageSquare className="h-3.5 w-3.5 text-[#60A5FA]" />
            <span>
              {copy.openChat} ({request.messages.length})
            </span>
          </button>
        </div>

        {request.status !== 'completed' && request.status !== 'declined' && (
          <button
            type="button"
            onClick={onAdvanceSimulation}
            className="btn-3d-amber rounded-lg px-4 py-2 text-xs font-bold"
          >
            {copy.simulateAdvance}
          </button>
        )}
      </div>

      {/* Instant Chat Drawer */}
      {chatOpen && (
        <div className="mt-4 rounded-xl border border-[#2A313E] bg-[#0D1015] p-4">
          <div className="max-h-44 space-y-2 overflow-y-auto pb-3">
            {request.messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex flex-col rounded-lg px-3 py-2 text-xs ${
                  msg.sender === 'driver'
                    ? 'ms-auto max-w-[82%] bg-[#F5B800]/16 text-[#F5F7FA]'
                    : 'me-auto max-w-[82%] bg-[#1B212B] text-[#E2E8F0]'
                }`}
              >
                <span>{msg.text}</span>
                {msg.attachmentName && (
                  <span className="mt-1 font-mono text-[10px] text-[#F5B800]">{msg.attachmentName}</span>
                )}
                <span className="mt-1 text-[10px] text-[#7D8799] tabular-nums">{msg.timestamp}</span>
              </div>
            ))}
          </div>
          <form onSubmit={handleChatSubmit} className="flex gap-2 border-t border-[#232934] pt-3">
            <input
              type="text"
              value={chatText}
              onChange={(e) => setChatText(e.target.value)}
              placeholder={
                language === 'ar'
                  ? 'اكتب رسالة للفني المتجه إليك...'
                  : 'Message the incoming mechanic...'
              }
              className="recessed-input flex-1 rounded-lg px-3 py-2 text-xs text-white"
            />
            <button
              type="submit"
              className="btn-3d-amber inline-flex items-center gap-1 rounded-lg px-4 py-2 text-xs font-bold"
              aria-label={language === 'ar' ? 'إرسال رسالة' : 'Send message'}
            >
              <Send className="h-3.5 w-3.5" />
            </button>
          </form>
        </div>
      )}

      {/* Post-Repair Rating Form */}
      {request.status === 'completed' && !request.rated && (
        <form
          onSubmit={handleReviewSubmit}
          className="mt-4 rounded-xl border border-[#2A313E] bg-[#0D1015] p-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="flex items-center gap-2 text-xs font-bold text-white">
              <CheckCircle2 className="h-4 w-4 text-[#22C55E]" />
              {copy.rateWorkshop}
            </span>
            <div className="flex items-center gap-1">
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  key={star}
                  type="button"
                  onClick={() => setRating(star)}
                  aria-label={`${star} stars`}
                  className="p-1"
                >
                  <Star
                    className={`h-4 w-4 ${
                      star <= rating ? 'fill-[#F5B800] text-[#F5B800]' : 'text-[#4B5565]'
                    }`}
                  />
                </button>
              ))}
            </div>
          </div>
          <div className="mt-3 flex flex-col gap-2 sm:flex-row">
            <input
              type="text"
              value={reviewComment}
              onChange={(e) => setReviewComment(e.target.value)}
              placeholder={
                language === 'ar' ? 'اكتب تقييمك للورشة وجودة الإصلاح...' : 'Share feedback on response & repair...'
              }
              className="recessed-input flex-1 rounded-lg px-3 py-2 text-xs text-white"
            />
            <button type="submit" className="btn-3d-amber rounded-lg px-4 py-2 text-xs font-bold">
              {copy.submitReview}
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
