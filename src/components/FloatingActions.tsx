import { useState } from 'react';
import { CalendarPlus, Check, Copy, MessageCircle, X } from 'lucide-react';

interface FloatingActionsProps {
  whatsappNumber: string;
  onBookAppointment: () => void;
}

const WHATSAPP_PREFILLED_MESSAGE =
  'Hello Sidhvin Hospital, I would like to enquire about an appointment. Please share the available doctors and consultation timings.';

export function FloatingActions({
  whatsappNumber,
  onBookAppointment,
}: FloatingActionsProps) {
  const [showFallbackNotice, setShowFallbackNotice] = useState(false);
  const [copied, setCopied] = useState(false);

  const cleanDigits = whatsappNumber.replace(/\D/g, '');
  const formattedWaDigits =
    cleanDigits.length === 10 ? `91${cleanDigits}` : cleanDigits;
  const hasWhatsapp = formattedWaDigits.length >= 10;

  const handleWhatsappClick = () => {
    if (hasWhatsapp) {
      const encoded = encodeURIComponent(WHATSAPP_PREFILLED_MESSAGE);
      const url = `https://wa.me/${formattedWaDigits}?text=${encoded}`;
      const a = document.createElement('a');
      a.href = url;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      a.click();
    } else {
      setShowFallbackNotice((prev) => !prev);
    }
  };

  const handleCopyMessage = async () => {
    try {
      await navigator.clipboard.writeText(WHATSAPP_PREFILLED_MESSAGE);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore clipboard restrictions
    }
  };

  return (
    <div className="fixed bottom-4 right-4 z-40 flex flex-col items-end gap-2.5">
      {showFallbackNotice && !hasWhatsapp && (
        <div className="w-72 sm:w-80 rounded-xl bg-white border border-[#123B65]/15 shadow-lg p-4 text-left">
          <div className="flex items-start justify-between gap-2">
            <p className="text-xs font-semibold text-[#123B65]">
              WhatsApp Enquiry Message Ready
            </p>
            <button
              type="button"
              onClick={() => setShowFallbackNotice(false)}
              className="text-[#172B42]/60 hover:text-[#172B42] cursor-pointer"
              aria-label="Close WhatsApp notice"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <p className="text-xs text-[#172B42]/75 mt-1.5 leading-relaxed">
            The verified hospital WhatsApp number has not been entered in Admin Settings yet. Once added, this button opens WhatsApp directly with:
          </p>
          <p className="text-xs bg-[#F3F8FC] border border-[#123B65]/10 rounded-lg p-2.5 mt-2 text-[#172B42]">
            &ldquo;{WHATSAPP_PREFILLED_MESSAGE}&rdquo;
          </p>
          <button
            type="button"
            onClick={handleCopyMessage}
            className="mt-2.5 inline-flex items-center gap-1.5 text-xs font-medium text-[#16A6A1] hover:text-[#123B65] cursor-pointer"
          >
            {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            {copied ? 'Copied enquiry text' : 'Copy enquiry message'}
          </button>
        </div>
      )}

      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={handleWhatsappClick}
          aria-label="WhatsApp appointment enquiry"
          className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-full bg-[#16A6A1] hover:bg-[#128985] text-white text-xs sm:text-sm font-semibold shadow-md transition-transform active:scale-95 whitespace-nowrap cursor-pointer"
        >
          <MessageCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span className="hidden sm:inline">WhatsApp</span>
        </button>

        <button
          type="button"
          onClick={onBookAppointment}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-[#123B65] hover:bg-[#0D2B4A] text-white text-xs sm:text-sm font-semibold shadow-md transition-transform active:scale-95 whitespace-nowrap cursor-pointer"
        >
          <CalendarPlus className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>Book Appointment</span>
        </button>
      </div>
    </div>
  );
}
