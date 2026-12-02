import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Building2,
  CalendarCheck,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  ExternalLink,
  MapPin,
  MessageCircle,
  Phone,
  Search,
  ShieldCheck,
  Star,
  Stethoscope,
  X,
  ZoomIn,
} from 'lucide-react';
import { Navbar } from '../components/Navbar.tsx';
import { Footer } from '../components/Footer.tsx';
import { FloatingActions } from '../components/FloatingActions.tsx';
import { BookingModal } from '../components/BookingModal.tsx';
import { HospitalMap } from '../components/HospitalMap.tsx';
import { MedicalIcon } from '../components/MedicalIcon.tsx';
import {
  GalleryItem,
  PublicBootstrapData,
} from '../types/hospital.ts';
import {
  DEFAULT_HOSPITAL_SETTINGS,
  fetchPublicHospitalBootstrap,
  submitContactEnquiry,
} from '../lib/hospital-firestore.ts';

const GALLERY_CATEGORIES = [
  'All',
  'Hospital Exterior',
  'Reception',
  'Hospital Interior',
  'Medical Facilities',
  'Patient Care Areas',
  'Other Hospital Facilities',
] as const;

export function PublicHospitalSite() {
  const [data, setData] = useState<PublicBootstrapData | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  // About tab state
  const [aboutTab, setAboutTab] = useState<
    'overview' | 'mission' | 'philosophy' | 'infrastructure'
  >('overview');

  // Gallery filter & lightbox
  const [galleryCategory, setGalleryCategory] = useState<string>('All');
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);

  // Booking Modal state
  const [bookingOpen, setBookingOpen] = useState(false);
  const [bookingMode, setBookingMode] = useState<'book' | 'status'>('book');
  const [preselectedDeptId, setPreselectedDeptId] = useState<string | null>(null);
  const [preselectedDocId, setPreselectedDocId] = useState<string | null>(null);
  const [fatalError, setFatalError] = useState<Error | null>(null);

  if (fatalError) {
    throw fatalError;
  }

  // Contact form state
  const [contactName, setContactName] = useState('');
  const [contactMobile, setContactMobile] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [contactMessage, setContactMessage] = useState('');
  const [contactSubmitting, setContactSubmitting] = useState(false);
  const [contactSuccess, setContactSuccess] = useState('');
  const [contactError, setContactError] = useState('');

  const fetchBootstrap = useCallback(async () => {
    try {
      const json = await fetchPublicHospitalBootstrap();
      setData(json);
      setLoadError('');
    } catch (err) {
      if (err instanceof Error && err.message.startsWith('{') && err.message.includes('operationType')) {
        setFatalError(err);
        return;
      }
      setLoadError(
        err instanceof Error ? err.message : 'Unable to connect to hospital service.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchBootstrap();
  }, [fetchBootstrap]);

  const settings = data?.settings ?? DEFAULT_HOSPITAL_SETTINGS;
  const departments = data?.departments ?? [];
  const doctors = data?.doctors ?? [];
  const gallery = data?.gallery ?? [];
  const todayDate =
    data?.todayDate ||
    new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());

  const filteredGallery = useMemo(() => {
    if (galleryCategory === 'All') return gallery;
    return gallery.filter((g) => g.category === galleryCategory);
  }, [gallery, galleryCategory]);

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (lightboxIndex === null) return;
      if (e.key === 'Escape') setLightboxIndex(null);
      if (e.key === 'ArrowRight') {
        setLightboxIndex((prev) =>
          prev === null ? null : (prev + 1) % filteredGallery.length
        );
      }
      if (e.key === 'ArrowLeft') {
        setLightboxIndex((prev) =>
          prev === null
            ? null
            : (prev - 1 + filteredGallery.length) % filteredGallery.length
        );
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [lightboxIndex, filteredGallery.length]);

  const openBooking = (deptId: string | null = null, docId: string | null = null) => {
    setBookingMode('book');
    setPreselectedDeptId(deptId);
    setPreselectedDocId(docId);
    setBookingOpen(true);
  };

  const openStatusLookup = () => {
    setBookingMode('status');
    setPreselectedDeptId(null);
    setPreselectedDocId(null);
    setBookingOpen(true);
  };

  const handleContactSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setContactSubmitting(true);
    setContactError('');
    setContactSuccess('');
    try {
      const json = await submitContactEnquiry({
        name: contactName,
        mobile: contactMobile,
        email: contactEmail,
        message: contactMessage,
      });
      setContactSuccess(json.message);
      setContactName('');
      setContactMobile('');
      setContactEmail('');
      setContactMessage('');
    } catch (err) {
      if (err instanceof Error && err.message.startsWith('{') && err.message.includes('operationType')) {
        setFatalError(err);
        return;
      }
      setContactError(
        err instanceof Error ? err.message : 'Could not send enquiry. Please try again.'
      );
    } finally {
      setContactSubmitting(false);
    }
  };

  const activeCallNumber = settings.emergencyPhone || settings.phone;
  const whatsappDigits = settings.whatsappNumber.replace(/\D/g, '');
  const whatsappUrl =
    whatsappDigits.length >= 10
      ? `https://wa.me/${
          whatsappDigits.length === 10 ? `91${whatsappDigits}` : whatsappDigits
        }?text=${encodeURIComponent(
          'Hello Sidhvin Hospital, I would like to enquire about an appointment. Please share the available doctors and consultation timings.'
        )}`
      : null;

  return (
    <div className="min-h-screen flex flex-col bg-white text-[#172B42]">
      <Navbar
        hospitalName={settings.hospitalName}
        onBookAppointment={() => openBooking(null, null)}
      />

      {loadError && (
        <div className="bg-amber-50 border-b border-amber-200 px-4 py-2.5 text-xs sm:text-sm text-amber-900 text-center">
          {loadError}
        </div>
      )}

      <main className="flex-1">
        {/* HERO SECTION */}
        <section
          id="home"
          className="relative overflow-hidden bg-[#123B65] text-white"
        >
          <div className="absolute inset-0">
            <img
              src={settings.heroImageUrl}
              alt={`${settings.hospitalName} interior and reception`}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover object-center opacity-40"
            />
            <div className="absolute inset-0 bg-gradient-to-r from-[#123B65]/95 via-[#123B65]/80 to-[#123B65]/55" />
          </div>

          <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20 lg:py-28">
            <div className="max-w-3xl">
              <p className="text-xs sm:text-sm font-semibold tracking-wide text-[#5EEAD4]">
                {settings.hospitalName} &middot; {settings.alternativeName} &middot; Chikkaballapur
              </p>
              <h1
                className="font-display font-extrabold tracking-tight text-white mt-3 leading-[1.12]"
                style={{
                  fontSize: 'clamp(2.15rem, 4vw, 3.6rem)',
                  textWrap: 'balance',
                }}
              >
                COMPASSIONATE CARE. BETTER HEALTH. BRIGHTER FUTURE.
              </h1>
              <p className="text-base sm:text-lg text-white/90 mt-5 leading-relaxed max-w-2xl">
                Your trusted healthcare destination in Chikkaballapur. Dedicated to providing quality healthcare with a patient-first approach.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-3.5">
                <button
                  type="button"
                  onClick={() => openBooking(null, null)}
                  className="inline-flex items-center gap-2 px-6 py-3.5 rounded-lg bg-[#16A6A1] hover:bg-[#138f8b] text-white font-semibold text-sm sm:text-base shadow-sm transition-colors cursor-pointer"
                >
                  <CalendarCheck className="w-4 h-4" />
                  Book Appointment
                </button>

                <a
                  href="#departments"
                  className="inline-flex items-center gap-2 px-5 py-3.5 rounded-lg bg-white/10 hover:bg-white/20 border border-white/25 text-white font-semibold text-sm sm:text-base transition-colors"
                >
                  Explore Our Services
                </a>

                <a
                  href="#contact"
                  className="inline-flex items-center gap-2 px-5 py-3.5 rounded-lg bg-transparent hover:bg-white/10 border border-white/25 text-white font-medium text-sm sm:text-base transition-colors"
                >
                  Contact Hospital
                </a>
              </div>

              <div className="mt-6">
                <button
                  type="button"
                  onClick={openStatusLookup}
                  className="inline-flex items-center gap-1.5 text-xs sm:text-sm text-[#5EEAD4] hover:text-white font-medium underline underline-offset-4 cursor-pointer"
                >
                  <Search className="w-3.5 h-3.5" />
                  Already submitted an appointment request? Check booking status
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* VERIFIED HOSPITAL FACTS STRIP */}
        <section className="bg-[#F3F8FC] border-b border-[#123B65]/10">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
              <div>
                <p className="text-xs font-medium text-[#172B42]/65">Hospital Identity</p>
                <p className="font-display font-bold text-sm sm:text-base text-[#123B65] mt-1">
                  {settings.hospitalName}
                </p>
                <p className="text-xs text-[#172B42]/75 mt-0.5">
                  Formerly {settings.alternativeName}
                </p>
              </div>

              <div>
                <p className="text-xs font-medium text-[#172B42]/65">Operating Hours</p>
                <p className="font-display font-bold text-sm sm:text-base text-[#123B65] mt-1">
                  {settings.operatingHours}
                </p>
                <p className="text-xs text-[#172B42]/75 mt-0.5">
                  Round-the-clock patient assistance
                </p>
              </div>

              <div>
                <p className="text-xs font-medium text-[#172B42]/65">Google Maps Rating</p>
                <p className="font-display font-bold text-sm sm:text-base text-[#123B65] mt-1 tabular-nums flex items-center gap-1.5">
                  <Star className="w-4 h-4 text-amber-500 fill-amber-500" aria-hidden="true" />
                  <span>{settings.mapsRating} / 5</span>
                  <span className="font-normal text-xs text-[#172B42]/75">
                    ({settings.mapsReviewCount} reviews)
                  </span>
                </p>
                <a
                  href={settings.mapsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-xs text-[#16A6A1] hover:underline mt-0.5 inline-block"
                >
                  View verified listing &rarr;
                </a>
              </div>

              <div>
                <p className="text-xs font-medium text-[#172B42]/65">Location</p>
                <p className="font-display font-bold text-sm sm:text-base text-[#123B65] mt-1">
                  DBM Road, Chikkaballapur
                </p>
                <p className="text-xs text-[#172B42]/75 mt-0.5">
                  Karnataka, India – 562101
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* ABOUT US SECTION */}
        <section id="about" className="py-16 lg:py-20 bg-white">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
              <div className="lg:col-span-5 flex flex-col justify-between">
                <div>
                  <p className="text-xs font-semibold text-[#16A6A1] tracking-wide">
                    About {settings.hospitalName}
                  </p>
                  <h2 className="font-display font-bold text-2xl sm:text-3xl text-[#123B65] mt-2 leading-tight">
                    Trusted Healthcare on DBM Road, Chikkaballapur
                  </h2>
                  <p className="text-sm sm:text-base text-[#172B42]/80 mt-4 leading-relaxed">
                    {settings.aboutIntro}
                  </p>
                </div>

                <div className="mt-6 rounded-xl overflow-hidden border border-[#123B65]/10 bg-[#F3F8FC] h-64 lg:h-72">
                  <img
                    src="/src/assets/images/hospital_patient_ward_1796228120957.jpg"
                    alt="Clean inpatient recovery suite at Sidhvin Hospital"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </div>
              </div>

              <div className="lg:col-span-7 flex flex-col">
                <div className="flex flex-wrap gap-1.5 p-1 bg-[#F3F8FC] rounded-xl border border-[#123B65]/10 w-fit">
                  {(
                    [
                      ['overview', 'History & Heritage'],
                      ['mission', 'Mission & Vision'],
                      ['philosophy', 'Care & Expertise'],
                      ['infrastructure', 'Infrastructure'],
                    ] as const
                  ).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setAboutTab(key)}
                      className={`px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                        aboutTab === key
                          ? 'bg-white text-[#123B65] shadow-sm'
                          : 'text-[#172B42]/70 hover:text-[#123B65]'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                <div className="mt-6 flex-1 rounded-xl border border-[#123B65]/10 bg-[#F3F8FC]/60 p-6 sm:p-8 flex flex-col justify-between">
                  {aboutTab === 'overview' && (
                    <div className="space-y-4">
                      <h3 className="font-display font-bold text-xl text-[#123B65]">
                        From Old Manjunatha Hospital to Sidhvin Hospital
                      </h3>
                      <p className="text-sm sm:text-base text-[#172B42]/85 leading-relaxed">
                        {settings.aboutHistory}
                      </p>
                      <div className="pt-4 border-t border-[#123B65]/10 grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                        <div>
                          <p className="font-semibold text-[#123B65]">24/7 Availability</p>
                          <p className="text-xs text-[#172B42]/75 mt-1">
                            Open 24 hours a day, all 7 days of the week for continuous clinical support.
                          </p>
                        </div>
                        <div>
                          <p className="font-semibold text-[#123B65]">Community Focus</p>
                          <p className="text-xs text-[#172B42]/75 mt-1">
                            Serving Chikkaballapur and surrounding towns from DBM Road.
                          </p>
                        </div>
                      </div>
                    </div>
                  )}

                  {aboutTab === 'mission' && (
                    <div className="space-y-6">
                      <div>
                        <h3 className="font-display font-bold text-lg text-[#123B65]">
                          Our Mission
                        </h3>
                        <p className="text-sm sm:text-base text-[#172B42]/85 mt-2 leading-relaxed">
                          {settings.mission}
                        </p>
                      </div>
                      <div className="pt-5 border-t border-[#123B65]/10">
                        <h3 className="font-display font-bold text-lg text-[#123B65]">
                          Our Vision
                        </h3>
                        <p className="text-sm sm:text-base text-[#172B42]/85 mt-2 leading-relaxed">
                          {settings.vision}
                        </p>
                      </div>
                    </div>
                  )}

                  {aboutTab === 'philosophy' && (
                    <div className="space-y-6">
                      <div>
                        <h3 className="font-display font-bold text-lg text-[#123B65]">
                          Patient Care Philosophy
                        </h3>
                        <p className="text-sm sm:text-base text-[#172B42]/85 mt-2 leading-relaxed">
                          {settings.carePhilosophy}
                        </p>
                      </div>
                      <div className="pt-5 border-t border-[#123B65]/10">
                        <h3 className="font-display font-bold text-lg text-[#123B65]">
                          Medical Expertise
                        </h3>
                        <p className="text-sm sm:text-base text-[#172B42]/85 mt-2 leading-relaxed">
                          {settings.medicalExpertise}
                        </p>
                      </div>
                    </div>
                  )}

                  {aboutTab === 'infrastructure' && (
                    <div className="space-y-4">
                      <h3 className="font-display font-bold text-xl text-[#123B65]">
                        Hospital Infrastructure &amp; Care Zones
                      </h3>
                      <p className="text-sm sm:text-base text-[#172B42]/85 leading-relaxed">
                        {settings.infrastructure}
                      </p>
                      <div className="pt-4 border-t border-[#123B65]/10 flex flex-wrap gap-3">
                        <a
                          href="#facilities"
                          className="text-sm font-semibold text-[#16A6A1] hover:text-[#123B65] inline-flex items-center gap-1"
                        >
                          Explore hospital facilities <ArrowRight className="w-4 h-4" />
                        </a>
                      </div>
                    </div>
                  )}

                  <div className="mt-6 pt-4 border-t border-[#123B65]/10 flex flex-wrap items-center justify-between gap-3">
                    <span className="text-xs text-[#172B42]/70">
                      Need to schedule a visit?
                    </span>
                    <button
                      type="button"
                      onClick={() => openBooking(null, null)}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#123B65] text-white text-xs sm:text-sm font-semibold hover:bg-[#0E2F52] cursor-pointer"
                    >
                      Book Appointment
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* MEDICAL DEPARTMENTS */}
        <section id="departments" className="py-16 lg:py-20 bg-[#F3F8FC] border-y border-[#123B65]/10">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-10">
              <div>
                <p className="text-xs font-semibold text-[#16A6A1] tracking-wide">
                  Clinical Services
                </p>
                <h2 className="font-display font-bold text-2xl sm:text-3xl text-[#123B65] mt-1.5">
                  Medical Departments
                </h2>
                <p className="text-sm sm:text-base text-[#172B42]/75 mt-2 max-w-2xl">
                  Active outpatient and clinical departments verified by Sidhvin Hospital management.
                </p>
              </div>
              <button
                type="button"
                onClick={() => openBooking(null, null)}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#123B65] text-white text-sm font-semibold hover:bg-[#0E2F52] transition-colors self-start md:self-auto cursor-pointer"
              >
                Book Appointment
              </button>
            </div>

            {loading ? (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {Array.from({ length: 3 }).map((_, idx) => (
                  <div key={idx} className="h-48 rounded-xl bg-white border border-[#123B65]/10 animate-pulse" />
                ))}
              </div>
            ) : departments.length === 0 ? (
              <div className="rounded-xl bg-white border border-[#123B65]/15 p-8 text-center max-w-2xl mx-auto">
                <Stethoscope className="w-8 h-8 text-[#16A6A1] mx-auto mb-3" />
                <h3 className="font-display font-semibold text-lg text-[#123B65]">
                  Departments Pending Management Confirmation
                </h3>
                <p className="text-sm text-[#172B42]/75 mt-2 leading-relaxed">
                  To ensure complete accuracy, only medical departments confirmed by Sidhvin Hospital administration are displayed here. Hospital administrators can add and activate departments in the Admin Dashboard.
                </p>
                <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
                  <a
                    href="#contact"
                    className="px-4 py-2 rounded-lg bg-[#123B65] text-white text-sm font-semibold hover:bg-[#0E2F52]"
                  >
                    Contact Hospital Desk
                  </a>
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {departments.map((dept) => {
                  const deptDoctors = doctors.filter((d) => d.departmentId === dept.id);
                  return (
                    <article
                      key={dept.id}
                      className="rounded-xl bg-white border border-[#123B65]/12 p-6 flex flex-col justify-between hover:border-[#16A6A1]/60 transition-colors"
                    >
                      <div>
                        <div className="flex items-start justify-between gap-4">
                          <div className="w-11 h-11 rounded-lg bg-[#123B65]/8 text-[#123B65] flex items-center justify-center shrink-0">
                            <MedicalIcon name={dept.iconName} className="w-5 h-5" />
                          </div>
                          <span className="text-xs text-[#172B42]/65 tabular-nums">
                            {deptDoctors.length}{' '}
                            {deptDoctors.length === 1 ? 'Doctor' : 'Doctors'}
                          </span>
                        </div>

                        <h3 className="font-display font-bold text-lg text-[#123B65] mt-4">
                          {dept.name}
                        </h3>
                        {dept.shortDescription && (
                          <p className="text-sm text-[#172B42]/80 mt-2 leading-relaxed">
                            {dept.shortDescription}
                          </p>
                        )}
                        {dept.consultationInfo && (
                          <p className="text-xs text-[#172B42]/65 mt-3">
                            {dept.consultationInfo}
                          </p>
                        )}
                        {deptDoctors.length > 0 && (
                          <p className="text-xs text-[#123B65] font-medium mt-3">
                            Doctors: {deptDoctors.map((d) => d.fullName).join(', ')}
                          </p>
                        )}
                      </div>

                      <div className="mt-6 pt-4 border-t border-[#123B65]/10">
                        <button
                          type="button"
                          onClick={() => openBooking(dept.id, null)}
                          className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#16A6A1] hover:text-[#123B65] transition-colors cursor-pointer"
                        >
                          Book Appointment <ArrowRight className="w-4 h-4" />
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        </section>

        {/* OUR DOCTORS SECTION (STRICTLY NO DOCTOR PHOTOGRAPHS) */}
        <section id="doctors" className="py-16 lg:py-20 bg-white">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="mb-10">
              <p className="text-xs font-semibold text-[#16A6A1] tracking-wide">
                Medical Team Directory
              </p>
              <h2 className="font-display font-bold text-2xl sm:text-3xl text-[#123B65] mt-1.5">
                Our Doctors
              </h2>
              <p className="text-sm sm:text-base text-[#172B42]/75 mt-2 max-w-2xl">
                Verified specialist profiles, qualifications, and consultation schedules managed by Sidhvin Hospital administration.
              </p>
            </div>

            {loading ? (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {Array.from({ length: 3 }).map((_, idx) => (
                  <div key={idx} className="h-52 rounded-xl bg-[#F3F8FC] animate-pulse" />
                ))}
              </div>
            ) : doctors.length === 0 ? (
              <div className="rounded-xl bg-[#F3F8FC] border border-[#123B65]/15 p-8 text-center max-w-2xl mx-auto">
                <Stethoscope className="w-8 h-8 text-[#123B65] mx-auto mb-3" />
                <h3 className="font-display font-semibold text-lg text-[#123B65]">
                  Doctor Directory Pending Confirmation
                </h3>
                <p className="text-sm text-[#172B42]/75 mt-2 leading-relaxed">
                  Doctor names, qualifications, consultation timings, and fees are published strictly after verification by Sidhvin Hospital management. Please enquire at the reception desk or via WhatsApp for current specialist timings.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {doctors.map((doc) => {
                  const isUnavailable =
                    doc.availabilityStatus === 'On Leave' ||
                    doc.availabilityStatus === 'Unavailable';
                  return (
                    <article
                      key={doc.id}
                      className="rounded-xl bg-white border border-[#123B65]/12 p-6 flex flex-col justify-between"
                    >
                      <div>
                        <div className="flex items-start justify-between gap-3">
                          <div className="w-11 h-11 rounded-lg bg-[#16A6A1]/12 text-[#123B65] flex items-center justify-center shrink-0">
                            <Stethoscope className="w-5 h-5" aria-hidden="true" />
                          </div>
                          <span
                            className={`text-xs font-semibold ${
                              isUnavailable ? 'text-amber-700' : 'text-[#16A6A1]'
                            }`}
                          >
                            {doc.availabilityStatus}
                          </span>
                        </div>

                        <h3 className="font-display font-bold text-lg text-[#123B65] mt-4">
                          {doc.fullName}
                        </h3>
                        <p className="text-sm font-medium text-[#172B42]/85 mt-1">
                          {doc.qualification}
                        </p>
                        <p className="text-xs text-[#172B42]/70 mt-1">
                          {doc.specialization}
                          {doc.departmentName ? ` · ${doc.departmentName}` : ''}
                        </p>

                        <dl className="mt-4 pt-4 border-t border-[#123B65]/10 space-y-1.5 text-xs text-[#172B42]/80">
                          {doc.experienceYears !== null && (
                            <div className="flex justify-between gap-2">
                              <dt className="text-[#172B42]/60">Experience</dt>
                              <dd className="font-medium tabular-nums">
                                {doc.experienceYears} years
                              </dd>
                            </div>
                          )}
                          {doc.consultationFee && (
                            <div className="flex justify-between gap-2">
                              <dt className="text-[#172B42]/60">Consultation Fee</dt>
                              <dd className="font-medium tabular-nums">
                                {doc.consultationFee}
                              </dd>
                            </div>
                          )}
                          {doc.consultationTimings && (
                            <div className="flex justify-between gap-2">
                              <dt className="text-[#172B42]/60">Timings</dt>
                              <dd className="font-medium text-right">
                                {doc.consultationTimings}
                              </dd>
                            </div>
                          )}
                        </dl>
                      </div>

                      <div className="mt-5 pt-4 border-t border-[#123B65]/10">
                        <button
                          type="button"
                          disabled={isUnavailable}
                          onClick={() => openBooking(doc.departmentId, doc.id)}
                          className="w-full py-2.5 px-4 rounded-lg bg-[#123B65] hover:bg-[#0E2F52] disabled:bg-slate-200 disabled:text-slate-500 text-white text-sm font-semibold transition-colors cursor-pointer disabled:cursor-not-allowed"
                        >
                          {isUnavailable ? 'Currently Unavailable' : 'Book Appointment'}
                        </button>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </div>
        </section>

        {/* WHY CHOOSE SIDHVIN HOSPITAL & FACILITIES */}
        <section id="facilities" className="py-16 lg:py-20 bg-[#F3F8FC] border-y border-[#123B65]/10">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-14">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
              <div className="lg:col-span-5">
                <p className="text-xs font-semibold text-[#16A6A1] tracking-wide">
                  Patient-First Care
                </p>
                <h2 className="font-display font-bold text-2xl sm:text-3xl text-[#123B65] mt-1.5">
                  Why Choose {settings.hospitalName}?
                </h2>
                <p className="text-sm sm:text-base text-[#172B42]/80 mt-3 leading-relaxed">
                  Built on decades of local trust in Chikkaballapur, we focus on dependable availability, clean clinical environments, and clear doctor scheduling.
                </p>

                <div className="mt-6 space-y-4">
                  <div className="flex items-start gap-3">
                    <Clock className="w-5 h-5 text-[#16A6A1] shrink-0 mt-0.5" />
                    <div>
                      <h3 className="font-semibold text-sm text-[#123B65]">
                        24 Hours · 7 Days Access
                      </h3>
                      <p className="text-xs sm:text-sm text-[#172B42]/75 mt-0.5">
                        Hospital assistance remains accessible day and night on DBM Road.
                      </p>
                    </div>
                  </div>
                  <div className="flex items-start gap-3">
                    <ShieldCheck className="w-5 h-5 text-[#16A6A1] shrink-0 mt-0.5" />
                    <div>
                      <h3 className="font-semibold text-sm text-[#123B65]">
                        Verified Schedules &amp; Slot Protection
                      </h3>
                      <p className="text-xs sm:text-sm text-[#172B42]/75 mt-0.5">
                        Online appointments match real doctor availability and protect against double bookings.
                      </p>
                    </div>
                  </div>
                  <div className="flex items-start gap-3">
                    <Building2 className="w-5 h-5 text-[#16A6A1] shrink-0 mt-0.5" />
                    <div>
                      <h3 className="font-semibold text-sm text-[#123B65]">
                        Clean Clinical Infrastructure
                      </h3>
                      <p className="text-xs sm:text-sm text-[#172B42]/75 mt-0.5">
                        Dedicated reception, diagnostic corridors, surgical suites, and recovery areas.
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="rounded-xl overflow-hidden border border-[#123B65]/10 bg-white">
                  <div className="h-44 overflow-hidden">
                    <img
                      src="/src/assets/images/hospital_emergency_icu_1796228119653.jpg"
                      alt="Emergency and Critical Care Bay"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="p-4">
                    <h3 className="font-display font-semibold text-sm text-[#123B65]">
                      Critical &amp; Emergency Care Bays
                    </h3>
                    <p className="text-xs text-[#172B42]/75 mt-1">
                      Monitored patient bays structured for rapid clinical triage and continuous care.
                    </p>
                  </div>
                </div>

                <div className="rounded-xl overflow-hidden border border-[#123B65]/10 bg-white">
                  <div className="h-44 overflow-hidden">
                    <img
                      src="/src/assets/images/hospital_diagnostics_lab_1796228119864.jpg"
                      alt="Clinical Diagnostics and Laboratory Wing"
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="p-4">
                    <h3 className="font-display font-semibold text-sm text-[#123B65]">
                      Clinical Diagnostics &amp; Lab Support
                    </h3>
                    <p className="text-xs text-[#172B42]/75 mt-1">
                      Organized pathology and imaging workflows supporting timely clinical evaluation.
                    </p>
                  </div>
                </div>

                <div className="rounded-xl overflow-hidden border border-[#123B65]/10 bg-white sm:col-span-2">
                  <div className="grid grid-cols-1 sm:grid-cols-2">
                    <div className="h-44 sm:h-auto overflow-hidden">
                      <img
                        src="/src/assets/images/hospital_operation_theatre_1796228122363.jpg"
                        alt="Sterile Modular Operation Theatre"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="p-5 flex flex-col justify-center">
                      <h3 className="font-display font-semibold text-base text-[#123B65]">
                        Surgical &amp; Inpatient Care Environment
                      </h3>
                      <p className="text-xs sm:text-sm text-[#172B42]/75 mt-2 leading-relaxed">
                        Hygienic modular surgical infrastructure paired with calm inpatient recovery spaces for post-procedure comfort.
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* EMERGENCY CONTACT SECTION */}
            <div className="rounded-2xl bg-[#123B65] text-white p-6 sm:p-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
              <div className="max-w-2xl">
                <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#5EEAD4]">
                  <AlertTriangle className="w-4 h-4" aria-hidden="true" />
                  <span>24/7 Urgent Care Advisory</span>
                </div>
                <h2 className="font-display font-bold text-2xl sm:text-3xl text-white mt-2">
                  NEED EMERGENCY MEDICAL ASSISTANCE?
                </h2>
                <p className="text-sm sm:text-base text-white/85 mt-3 leading-relaxed">
                  Emergency patients should contact the hospital directly or local emergency services immediately and must not wait for online appointment confirmation.
                </p>
                <p className="text-xs sm:text-sm text-white/75 mt-2">
                  Location: {settings.address} &middot; {settings.operatingHours}
                </p>
              </div>

              <div className="flex flex-col sm:flex-row lg:flex-col gap-3 shrink-0">
                {activeCallNumber ? (
                  <a
                    href={`tel:${activeCallNumber}`}
                    className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-lg bg-[#16A6A1] hover:bg-[#128985] text-white font-semibold text-sm transition-colors whitespace-nowrap"
                  >
                    <Phone className="w-4 h-4" />
                    Call Hospital: {activeCallNumber}
                  </a>
                ) : (
                  <a
                    href={settings.mapsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-lg bg-[#16A6A1] hover:bg-[#128985] text-white font-semibold text-sm transition-colors whitespace-nowrap"
                  >
                    <MapPin className="w-4 h-4" />
                    Visit Hospital Immediately
                  </a>
                )}
                {!activeCallNumber && (
                  <span className="text-xs text-white/70 text-center">
                    Emergency telephone awaiting admin entry
                  </span>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* HOSPITAL GALLERY */}
        <section id="gallery" className="py-16 lg:py-20 bg-white">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-5 mb-8">
              <div>
                <p className="text-xs font-semibold text-[#16A6A1] tracking-wide">
                  Hospital Spaces
                </p>
                <h2 className="font-display font-bold text-2xl sm:text-3xl text-[#123B65] mt-1.5">
                  Hospital Gallery
                </h2>
              </div>

              <div className="flex flex-wrap gap-1.5 p-1 bg-[#F3F8FC] rounded-xl border border-[#123B65]/10">
                {GALLERY_CATEGORIES.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => {
                      setGalleryCategory(cat);
                      setLightboxIndex(null);
                    }}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                      galleryCategory === cat
                        ? 'bg-white text-[#123B65] shadow-sm'
                        : 'text-[#172B42]/70 hover:text-[#123B65]'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>

            {filteredGallery.length === 0 ? (
              <div className="rounded-xl border border-[#123B65]/10 bg-[#F3F8FC] p-10 text-center text-sm text-[#172B42]/75">
                No photographs uploaded in the &ldquo;{galleryCategory}&rdquo; category yet.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                {filteredGallery.map((item: GalleryItem, idx: number) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setLightboxIndex(idx)}
                    className="group text-left rounded-xl overflow-hidden border border-[#123B65]/12 bg-white hover:border-[#16A6A1] transition-colors cursor-pointer"
                  >
                    <div className="relative aspect-[4/3] bg-[#F3F8FC] overflow-hidden">
                      <img
                        src={item.imageUrl}
                        alt={item.title}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                      <span className="absolute bottom-3 right-3 w-8 h-8 rounded-lg bg-[#123B65]/80 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                        <ZoomIn className="w-4 h-4" />
                      </span>
                    </div>
                    <div className="p-4">
                      <p className="text-xs text-[#16A6A1] font-medium">{item.category}</p>
                      <h3 className="font-display font-semibold text-sm text-[#123B65] mt-1">
                        {item.title}
                      </h3>
                      {item.caption && (
                        <p className="text-xs text-[#172B42]/70 mt-1 line-clamp-2">
                          {item.caption}
                        </p>
                      )}
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* VERIFIED GOOGLE MAPS RATING & PATIENT FEEDBACK */}
        <section className="py-14 bg-[#F3F8FC] border-y border-[#123B65]/10">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
            <div>
              <p className="text-xs font-semibold text-[#16A6A1] tracking-wide">
                Verified Community Feedback
              </p>
              <h2 className="font-display font-bold text-2xl text-[#123B65] mt-1">
                Patient Reviews on Google Maps
              </h2>
              <p className="text-sm text-[#172B42]/80 mt-2 max-w-2xl">
                Sidhvin Hospital (Old Manjunatha Hospital) holds a verified{' '}
                <strong className="text-[#123B65] tabular-nums">
                  {settings.mapsRating} / 5
                </strong>{' '}
                rating across{' '}
                <strong className="text-[#123B65] tabular-nums">
                  {settings.mapsReviewCount} patient reviews
                </strong>{' '}
                on Google Maps. Read authentic patient experiences directly on our Google Maps listing.
              </p>
            </div>
            <a
              href={settings.mapsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 px-5 py-3 rounded-lg bg-white border border-[#123B65]/20 text-[#123B65] hover:border-[#16A6A1] text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
            >
              <Star className="w-4 h-4 text-amber-500 fill-amber-500" />
              Read {settings.mapsReviewCount} Reviews on Google Maps
              <ExternalLink className="w-4 h-4" />
            </a>
          </div>
        </section>

        {/* CONTACT US & GOOGLE MAPS SECTION */}
        <section id="contact" className="py-16 lg:py-20 bg-white">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="mb-10">
              <p className="text-xs font-semibold text-[#16A6A1] tracking-wide">
                Visit or Reach Out
              </p>
              <h2 className="font-display font-bold text-2xl sm:text-3xl text-[#123B65] mt-1.5">
                Contact {settings.hospitalName}
              </h2>
              <p className="text-sm text-[#172B42]/75 mt-1">
                {settings.hospitalName} &middot; {settings.alternativeName}
              </p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              {/* Left Column: Info + Interactive Map */}
              <div className="lg:col-span-7 space-y-6">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="p-5 rounded-xl bg-[#F3F8FC] border border-[#123B65]/10">
                    <p className="text-xs font-semibold text-[#16A6A1]">Hospital Address</p>
                    <p className="font-semibold text-sm text-[#123B65] mt-1.5">
                      {settings.hospitalName} ({settings.alternativeName})
                    </p>
                    <p className="text-xs sm:text-sm text-[#172B42]/80 mt-1">
                      {settings.address}
                    </p>
                  </div>

                  <div className="p-5 rounded-xl bg-[#F3F8FC] border border-[#123B65]/10">
                    <p className="text-xs font-semibold text-[#16A6A1]">Operating Hours &amp; Direct Desk</p>
                    <p className="font-semibold text-sm text-[#123B65] mt-1.5">
                      {settings.operatingHours}
                    </p>
                    {settings.phone ? (
                      <p className="text-xs sm:text-sm text-[#172B42]/80 mt-1 tabular-nums">
                        Phone: {settings.phone}
                      </p>
                    ) : (
                      <p className="text-xs text-[#172B42]/65 mt-1">
                        Phone number editable by hospital admin in Dashboard Settings.
                      </p>
                    )}
                  </div>
                </div>

                {/* Action Buttons */}
                <div className="flex flex-wrap gap-3">
                  {settings.phone ? (
                    <a
                      href={`tel:${settings.phone}`}
                      className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#123B65] hover:bg-[#0E2F52] text-white text-sm font-semibold transition-colors"
                    >
                      <Phone className="w-4 h-4" />
                      Call Hospital
                    </a>
                  ) : (
                    <span className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-slate-100 text-slate-500 text-sm font-medium border border-slate-200">
                      <Phone className="w-4 h-4" />
                      Call Hospital (Pending Admin Setup)
                    </span>
                  )}

                  {whatsappUrl ? (
                    <a
                      href={whatsappUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#16A6A1] hover:bg-[#128985] text-white text-sm font-semibold transition-colors"
                    >
                      <MessageCircle className="w-4 h-4" />
                      WhatsApp Enquiry
                    </a>
                  ) : (
                    <span className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-slate-100 text-slate-500 text-sm font-medium border border-slate-200">
                      <MessageCircle className="w-4 h-4" />
                      WhatsApp (Pending Admin Setup)
                    </span>
                  )}

                  <a
                    href={settings.mapsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-[#123B65]/20 text-[#123B65] hover:bg-[#F3F8FC] text-sm font-semibold transition-colors"
                  >
                    <MapPin className="w-4 h-4" />
                    Get Directions
                  </a>
                </div>

                <HospitalMap
                  hospitalName={settings.hospitalName}
                  alternativeName={settings.alternativeName}
                  address={settings.address}
                  mapsUrl={settings.mapsUrl}
                />
              </div>

              {/* Right Column: Contact Form */}
              <div className="lg:col-span-5 rounded-2xl border border-[#123B65]/15 bg-[#F3F8FC] p-6 sm:p-8">
                <h3 className="font-display font-bold text-xl text-[#123B65]">
                  Send an Enquiry
                </h3>
                <p className="text-xs sm:text-sm text-[#172B42]/75 mt-1">
                  Have a question about doctor schedules or facilities? Send a message directly to hospital administration.
                </p>

                <form onSubmit={handleContactSubmit} className="mt-5 space-y-4">
                  <div>
                    <label className="block text-xs font-semibold text-[#172B42] mb-1.5">
                      Your Name *
                    </label>
                    <input
                      type="text"
                      required
                      value={contactName}
                      onChange={(e) => setContactName(e.target.value)}
                      placeholder="Full name"
                      className="w-full px-3.5 py-2.5 rounded-lg bg-white border border-[#123B65]/20 text-sm focus:outline-none focus:ring-2 focus:ring-[#16A6A1]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#172B42] mb-1.5">
                      Mobile Number *
                    </label>
                    <input
                      type="tel"
                      required
                      value={contactMobile}
                      onChange={(e) => setContactMobile(e.target.value)}
                      placeholder="10-digit mobile number"
                      className="w-full px-3.5 py-2.5 rounded-lg bg-white border border-[#123B65]/20 text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-[#16A6A1]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#172B42] mb-1.5">
                      Email Address (Optional)
                    </label>
                    <input
                      type="email"
                      value={contactEmail}
                      onChange={(e) => setContactEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="w-full px-3.5 py-2.5 rounded-lg bg-white border border-[#123B65]/20 text-sm focus:outline-none focus:ring-2 focus:ring-[#16A6A1]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#172B42] mb-1.5">
                      Message *
                    </label>
                    <textarea
                      rows={4}
                      required
                      value={contactMessage}
                      onChange={(e) => setContactMessage(e.target.value)}
                      placeholder="Write your question or enquiry..."
                      className="w-full px-3.5 py-2.5 rounded-lg bg-white border border-[#123B65]/20 text-sm focus:outline-none focus:ring-2 focus:ring-[#16A6A1]"
                    />
                  </div>

                  {contactError && (
                    <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg p-3">
                      {contactError}
                    </p>
                  )}

                  {contactSuccess && (
                    <div className="text-xs text-[#123B65] bg-white border border-[#16A6A1]/40 rounded-lg p-3 flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-[#16A6A1] shrink-0" />
                      <span>{contactSuccess}</span>
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={contactSubmitting}
                    className="w-full py-3 px-5 rounded-lg bg-[#123B65] hover:bg-[#0E2F52] disabled:opacity-60 text-white text-sm font-semibold transition-colors cursor-pointer"
                  >
                    {contactSubmitting ? 'Sending Message...' : 'Send Message'}
                  </button>
                </form>
              </div>
            </div>
          </div>
        </section>
      </main>

      <Footer
        settings={settings}
        onCheckStatus={openStatusLookup}
        onBookAppointment={() => openBooking(null, null)}
      />

      {!bookingOpen && (
        <FloatingActions
          whatsappNumber={settings.whatsappNumber}
          onBookAppointment={() => openBooking(null, null)}
        />
      )}

      <BookingModal
        isOpen={bookingOpen}
        initialMode={bookingMode}
        initialDepartmentId={preselectedDeptId}
        initialDoctorId={preselectedDocId}
        departments={departments}
        doctors={doctors}
        settings={settings}
        todayDate={todayDate}
        onClose={() => setBookingOpen(false)}
      />

      {/* Lightbox Zoom Modal */}
      {lightboxIndex !== null && filteredGallery[lightboxIndex] && (
        <div
          className="fixed inset-0 z-50 bg-[#172B42]/90 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Hospital gallery image preview"
        >
          <button
            type="button"
            onClick={() => setLightboxIndex(null)}
            aria-label="Close image preview"
            className="absolute top-4 right-4 w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>

          {filteredGallery.length > 1 && (
            <button
              type="button"
              onClick={() =>
                setLightboxIndex(
                  (lightboxIndex - 1 + filteredGallery.length) % filteredGallery.length
                )
              }
              aria-label="Previous image"
              className="absolute left-4 w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
          )}

          <div className="max-w-4xl w-full bg-white rounded-2xl overflow-hidden shadow-2xl">
            <img
              src={filteredGallery[lightboxIndex].imageUrl}
              alt={filteredGallery[lightboxIndex].title}
              referrerPolicy="no-referrer"
              className="w-full max-h-[75vh] object-contain bg-[#172B42]"
            />
            <div className="p-4 sm:p-5 flex items-center justify-between gap-4">
              <div>
                <p className="text-xs font-semibold text-[#16A6A1]">
                  {filteredGallery[lightboxIndex].category}
                </p>
                <h3 className="font-display font-bold text-base text-[#123B65]">
                  {filteredGallery[lightboxIndex].title}
                </h3>
                {filteredGallery[lightboxIndex].caption && (
                  <p className="text-xs text-[#172B42]/75 mt-1">
                    {filteredGallery[lightboxIndex].caption}
                  </p>
                )}
              </div>
              <span className="text-xs text-[#172B42]/60 tabular-nums shrink-0">
                {lightboxIndex + 1} / {filteredGallery.length}
              </span>
            </div>
          </div>

          {filteredGallery.length > 1 && (
            <button
              type="button"
              onClick={() =>
                setLightboxIndex((lightboxIndex + 1) % filteredGallery.length)
              }
              aria-label="Next image"
              className="absolute right-4 w-10 h-10 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
          )}
        </div>
      )}
    </div>
  );
}
