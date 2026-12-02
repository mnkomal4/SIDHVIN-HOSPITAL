import { useEffect, useState } from 'react';
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Search,
  UserCheck,
  X,
} from 'lucide-react';
import {
  Department,
  Doctor,
  HospitalSettings,
  SlotOption,
} from '../types/hospital.ts';
import { MedicalIcon } from './MedicalIcon.tsx';
import {
  computeAvailableSlots,
  lookupPublicAppointmentStatus,
  submitPublicAppointment,
} from '../lib/hospital-firestore.ts';

interface BookingModalProps {
  isOpen: boolean;
  initialMode?: 'book' | 'status';
  initialDepartmentId?: string | null;
  initialDoctorId?: string | null;
  departments: Department[];
  doctors: Doctor[];
  settings: HospitalSettings;
  todayDate: string;
  onClose: () => void;
}

interface BookingResult {
  bookingCode: string;
  status: string;
  appointmentDate: string;
  appointmentSlotLabel: string;
  appointmentType: string;
  patientName: string;
  doctorName: string;
  doctorQualification: string;
  departmentName: string;
}

interface StatusLookupResult {
  bookingCode: string;
  status: string;
  appointmentDate: string;
  appointmentSlotLabel: string;
  appointmentType: string;
  patientName: string;
  doctorName: string;
  doctorQualification: string;
  departmentName: string;
  adminNotes: string | null;
}

const APPOINTMENT_TYPES = [
  'New Consultation',
  'Follow-up',
  'Health Checkup',
  'Specialist Opinion',
];

export function BookingModal({
  isOpen,
  initialMode = 'book',
  initialDepartmentId = null,
  initialDoctorId = null,
  departments,
  doctors,
  settings,
  todayDate,
  onClose,
}: BookingModalProps) {
  const [mode, setMode] = useState<'book' | 'status'>(initialMode);
  const [step, setStep] = useState<number>(1);

  const [selectedDeptId, setSelectedDeptId] = useState<string | null>(initialDepartmentId);
  const [selectedDoctorId, setSelectedDoctorId] = useState<string | null>(initialDoctorId);
  const [selectedDate, setSelectedDate] = useState<string>(todayDate);
  const [slots, setSlots] = useState<SlotOption[]>([]);
  const [slotsLoading, setSlotsLoading] = useState(false);
  const [slotsMessage, setSlotsMessage] = useState('');
  const [selectedSlot, setSelectedSlot] = useState<string>('');

  const [fullName, setFullName] = useState('');
  const [mobileNumber, setMobileNumber] = useState('');
  const [email, setEmail] = useState('');
  const [age, setAge] = useState('');
  const [appointmentType, setAppointmentType] = useState(APPOINTMENT_TYPES[0]);
  const [additionalMessage, setAdditionalMessage] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [fatalError, setFatalError] = useState<Error | null>(null);
  const [confirmation, setConfirmation] = useState<BookingResult | null>(null);

  if (fatalError) {
    throw fatalError;
  }

  // Status check state
  const [lookupCode, setLookupCode] = useState('');
  const [lookupMobile, setLookupMobile] = useState('');
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupError, setLookupError] = useState('');
  const [lookupResult, setLookupResult] = useState<StatusLookupResult | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setMode(initialMode);
    setConfirmation(null);
    setSubmitError('');

    if (initialDoctorId) {
      const doc = doctors.find((d) => d.id === initialDoctorId);
      if (doc) {
        setSelectedDeptId(doc.departmentId);
        setSelectedDoctorId(doc.id);
        setStep(3);
        return;
      }
    }

    if (initialDepartmentId) {
      setSelectedDeptId(initialDepartmentId);
      setSelectedDoctorId(null);
      setStep(2);
      return;
    }

    setSelectedDeptId(null);
    setSelectedDoctorId(null);
    setStep(1);
  }, [isOpen, initialMode, initialDepartmentId, initialDoctorId, doctors]);

  useEffect(() => {
    if (!isOpen || !selectedDoctorId || !selectedDate) return;
    let cancelled = false;
    const doctorObj = doctors.find((d) => d.id === selectedDoctorId);

    async function fetchSlots() {
      setSlotsLoading(true);
      setSlotsMessage('');
      setSelectedSlot('');
      try {
        const data = await computeAvailableSlots(doctorObj, selectedDate, settings);
        if (!cancelled) {
          setSlots(data.slots || []);
          setSlotsMessage(data.reason || '');
        }
      } catch (err) {
        if (!cancelled) {
          if (err instanceof Error && err.message.startsWith('{') && err.message.includes('operationType')) {
            setFatalError(err);
            return;
          }
          setSlots([]);
          setSlotsMessage('Could not load available slots. Please try again.');
        }
      } finally {
        if (!cancelled) setSlotsLoading(false);
      }
    }

    void fetchSlots();
    return () => {
      cancelled = true;
    };
  }, [isOpen, selectedDoctorId, selectedDate, doctors, settings]);

  if (!isOpen) return null;

  const filteredDoctors = selectedDeptId
    ? doctors.filter((d) => d.departmentId === selectedDeptId)
    : [];
  const selectedDept = departments.find((d) => d.id === selectedDeptId) || null;
  const selectedDoctor = doctors.find((d) => d.id === selectedDoctorId) || null;
  const selectedSlotObj = slots.find((s) => s.time === selectedSlot) || null;

  const handleConfirmBooking = async () => {
    if (!selectedDept || !selectedDoctor) {
      setSubmitError('Please select a medical department and doctor.');
      return;
    }
    setSubmitting(true);
    setSubmitError('');
    try {
      const result = await submitPublicAppointment({
        department: selectedDept,
        doctor: selectedDoctor,
        appointmentDate: selectedDate,
        appointmentSlot: selectedSlot,
        appointmentType,
        patientName: fullName,
        mobileNumber,
        email: email || undefined,
        age: age || undefined,
        additionalMessage: additionalMessage || undefined,
        settings,
      });
      setConfirmation(result);
    } catch (err) {
      if (err instanceof Error && err.message.startsWith('{') && err.message.includes('operationType')) {
        setFatalError(err);
        return;
      }
      setSubmitError(
        err instanceof Error
          ? err.message
          : 'Unable to submit appointment request. Please try again.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleStatusLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    setLookupLoading(true);
    setLookupError('');
    setLookupResult(null);
    try {
      const result = await lookupPublicAppointmentStatus(lookupCode, lookupMobile);
      setLookupResult(result);
    } catch (err) {
      if (err instanceof Error && err.message.startsWith('{') && err.message.includes('operationType')) {
        setFatalError(err);
        return;
      }
      setLookupError(
        err instanceof Error ? err.message : 'Unable to locate appointment.'
      );
    } finally {
      setLookupLoading(false);
    }
  };

  const validatePatientDetails = () => {
    const cleanDigits = mobileNumber.replace(/\D/g, '');
    if (fullName.trim().length < 2) {
      setSubmitError('Please enter the patient’s full name.');
      return false;
    }
    if (cleanDigits.length < 10) {
      setSubmitError('Please enter a valid 10-digit mobile number.');
      return false;
    }
    if (email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setSubmitError('Please enter a valid email address or leave it blank.');
      return false;
    }
    setSubmitError('');
    return true;
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#172B42]/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Appointment booking and status portal"
    >
      <div className="bg-white w-full max-w-3xl rounded-2xl border border-[#123B65]/15 shadow-2xl overflow-hidden my-auto">
        {/* Header */}
        <div className="px-6 py-4 bg-[#123B65] text-white flex items-center justify-between gap-4">
          <div>
            <h2 className="font-display font-bold text-lg">
              {settings.hospitalName} · Appointment Portal
            </h2>
            <p className="text-xs text-white/75 mt-0.5">
              All times in Asia/Kolkata (IST) · Requests remain Pending until staff confirmation
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close booking modal"
            className="w-9 h-9 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Mode Switcher */}
        <div className="px-6 pt-4 pb-2 border-b border-[#123B65]/10 bg-[#F3F8FC] flex items-center gap-2">
          <button
            type="button"
            onClick={() => setMode('book')}
            className={`px-4 py-2 text-xs sm:text-sm font-semibold rounded-lg transition-colors cursor-pointer ${
              mode === 'book'
                ? 'bg-white text-[#123B65] shadow-sm border border-[#123B65]/15'
                : 'text-[#172B42]/70 hover:text-[#123B65]'
            }`}
          >
            Book New Appointment
          </button>
          <button
            type="button"
            onClick={() => setMode('status')}
            className={`px-4 py-2 text-xs sm:text-sm font-semibold rounded-lg transition-colors cursor-pointer ${
              mode === 'status'
                ? 'bg-white text-[#123B65] shadow-sm border border-[#123B65]/15'
                : 'text-[#172B42]/70 hover:text-[#123B65]'
            }`}
          >
            Check Booking Status
          </button>
        </div>

        {/* Body */}
        <div className="p-6 max-h-[75vh] overflow-y-auto">
          {mode === 'status' ? (
            <div>
              <h3 className="font-display font-semibold text-base text-[#123B65]">
                Verify Appointment Status
              </h3>
              <p className="text-sm text-[#172B42]/75 mt-1">
                Enter your Booking Reference ID and registered 10-digit mobile number to view your current status.
              </p>

              <form onSubmit={handleStatusLookup} className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#172B42] mb-1.5">
                    Booking Reference ID
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. SH-2026-A1B2C3"
                    value={lookupCode}
                    onChange={(e) => setLookupCode(e.target.value.toUpperCase())}
                    className="w-full px-3.5 py-2.5 rounded-lg border border-[#123B65]/20 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-[#16A6A1]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#172B42] mb-1.5">
                    Registered Mobile Number
                  </label>
                  <input
                    type="tel"
                    required
                    placeholder="10-digit mobile number"
                    value={lookupMobile}
                    onChange={(e) => setLookupMobile(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-lg border border-[#123B65]/20 text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-[#16A6A1]"
                  />
                </div>
                <div className="sm:col-span-2">
                  <button
                    type="submit"
                    disabled={lookupLoading}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#123B65] hover:bg-[#0E2F52] disabled:opacity-60 text-white text-sm font-semibold transition-colors cursor-pointer"
                  >
                    <Search className="w-4 h-4" />
                    {lookupLoading ? 'Checking...' : 'Check Status'}
                  </button>
                </div>
              </form>

              {lookupError && (
                <div className="mt-4 p-3.5 rounded-lg bg-red-50 border border-red-200 text-red-800 text-sm flex items-start gap-2.5">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{lookupError}</span>
                </div>
              )}

              {lookupResult && (
                <div className="mt-5 rounded-xl border border-[#123B65]/15 bg-[#F3F8FC] p-5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#123B65]/10">
                    <div>
                      <p className="text-xs text-[#172B42]/65">Booking Reference</p>
                      <p className="font-mono font-semibold text-base text-[#123B65]">
                        {lookupResult.bookingCode}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-xs text-[#172B42]/65">Current Status</p>
                      <p className="text-sm font-bold text-[#123B65]">{lookupResult.status}</p>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                    <div>
                      <span className="text-[#172B42]/65">Patient:</span>{' '}
                      <span className="font-medium text-[#172B42]">{lookupResult.patientName}</span>
                    </div>
                    <div>
                      <span className="text-[#172B42]/65">Department:</span>{' '}
                      <span className="font-medium text-[#172B42]">{lookupResult.departmentName}</span>
                    </div>
                    <div>
                      <span className="text-[#172B42]/65">Doctor:</span>{' '}
                      <span className="font-medium text-[#172B42]">
                        {lookupResult.doctorName} ({lookupResult.doctorQualification})
                      </span>
                    </div>
                    <div>
                      <span className="text-[#172B42]/65">Schedule:</span>{' '}
                      <span className="font-medium text-[#172B42] tabular-nums">
                        {lookupResult.appointmentDate} · {lookupResult.appointmentSlotLabel} IST
                      </span>
                    </div>
                  </div>
                  {lookupResult.adminNotes && (
                    <p className="text-xs text-[#172B42]/80 bg-white rounded-lg p-3 border border-[#123B65]/10">
                      <span className="font-semibold">Hospital Note:</span> {lookupResult.adminNotes}
                    </p>
                  )}
                </div>
              )}
            </div>
          ) : confirmation ? (
            <div className="space-y-5">
              <div className="flex items-start gap-3 p-4 rounded-xl bg-[#F3F8FC] border border-[#16A6A1]/30">
                <CheckCircle2 className="w-6 h-6 text-[#16A6A1] shrink-0 mt-0.5" />
                <div>
                  <h3 className="font-display font-bold text-lg text-[#123B65]">
                    Appointment Request Submitted
                  </h3>
                  <p className="text-sm text-[#172B42]/80 mt-1">
                    Your request has been saved to Sidhvin Hospital’s Firestore booking database and flagged for reception review. It remains{' '}
                    <span className="font-semibold text-[#123B65]">{confirmation.status}</span> until confirmed by hospital administration.
                  </p>
                </div>
              </div>

              <div className="rounded-xl border border-[#123B65]/15 p-5 grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                <div>
                  <p className="text-xs text-[#172B42]/60">Unique Booking ID</p>
                  <p className="font-mono font-bold text-lg text-[#123B65] mt-0.5">
                    {confirmation.bookingCode}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-[#172B42]/60">Booking Status</p>
                  <p className="font-semibold text-[#16A6A1] mt-0.5">{confirmation.status}</p>
                </div>
                <div>
                  <p className="text-xs text-[#172B42]/60">Patient</p>
                  <p className="font-medium text-[#172B42]">{confirmation.patientName}</p>
                </div>
                <div>
                  <p className="text-xs text-[#172B42]/60">Department &amp; Doctor</p>
                  <p className="font-medium text-[#172B42]">
                    {confirmation.departmentName} · {confirmation.doctorName}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-[#172B42]/60">Date &amp; Time (IST)</p>
                  <p className="font-medium text-[#172B42] tabular-nums">
                    {confirmation.appointmentDate} · {confirmation.appointmentSlotLabel}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-[#172B42]/60">Appointment Type</p>
                  <p className="font-medium text-[#172B42]">{confirmation.appointmentType}</p>
                </div>
              </div>

              <div className="rounded-xl border border-[#123B65]/10 bg-[#F3F8FC] p-4 text-xs text-[#172B42]/80 space-y-1">
                <p className="font-semibold text-[#123B65]">Admin Notification Recorded</p>
                <p>
                  Your slot has been reserved and an instant notification alert has been logged in the Sidhvin Hospital Administrator Dashboard.
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setLookupCode(confirmation.bookingCode);
                    setLookupMobile(mobileNumber);
                    setMode('status');
                  }}
                  className="text-sm font-semibold text-[#16A6A1] hover:text-[#123B65] cursor-pointer"
                >
                  Check Booking Status Anytime &rarr;
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="px-5 py-2.5 rounded-lg bg-[#123B65] text-white text-sm font-semibold hover:bg-[#0E2F52] cursor-pointer"
                >
                  Done
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-6">
              {/* Step Indicator */}
              <div className="flex items-center justify-between text-xs font-medium text-[#172B42]/70 border-b border-[#123B65]/10 pb-3">
                <span>
                  Step {step} of 6 &middot;{' '}
                  <strong className="text-[#123B65]">
                    {step === 1 && 'Select Department'}
                    {step === 2 && 'Select Doctor'}
                    {step === 3 && 'Preferred Date'}
                    {step === 4 && 'Available Time Slot'}
                    {step === 5 && 'Patient Details'}
                    {step === 6 && 'Review & Submit'}
                  </strong>
                </span>
                <span className="tabular-nums text-[#16A6A1] font-semibold">
                  {Math.round((step / 6) * 100)}%
                </span>
              </div>

              {/* Step 1: Select Department */}
              {step === 1 && (
                <div>
                  <h3 className="font-display font-semibold text-base text-[#123B65] mb-3">
                    Select Medical Department
                  </h3>
                  {departments.length === 0 ? (
                    <div className="p-6 rounded-xl border border-[#123B65]/15 bg-[#F3F8FC] text-sm text-[#172B42]/80">
                      Hospital administration has not published active outpatient departments yet. Please contact the hospital directly or sign in as administrator to publish departments and doctor schedules.
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {departments.map((dept) => {
                        const active = selectedDeptId === dept.id;
                        const docCount = doctors.filter((d) => d.departmentId === dept.id).length;
                        return (
                          <button
                            key={dept.id}
                            type="button"
                            onClick={() => {
                              setSelectedDeptId(dept.id);
                              setSelectedDoctorId(null);
                              setStep(2);
                            }}
                            className={`text-left p-4 rounded-xl border transition-colors cursor-pointer flex items-start gap-3 ${
                              active
                                ? 'border-[#16A6A1] bg-[#F3F8FC]'
                                : 'border-[#123B65]/15 hover:border-[#123B65]/40 bg-white'
                            }`}
                          >
                            <div className="w-10 h-10 rounded-lg bg-[#123B65]/10 text-[#123B65] flex items-center justify-center shrink-0">
                              <MedicalIcon name={dept.iconName} className="w-5 h-5" />
                            </div>
                            <div className="min-w-0">
                              <p className="font-semibold text-sm text-[#123B65]">{dept.name}</p>
                              <p className="text-xs text-[#172B42]/70 mt-0.5 line-clamp-2">
                                {dept.shortDescription || dept.consultationInfo || 'Outpatient consultation'}
                              </p>
                              <p className="text-xs text-[#16A6A1] font-medium mt-1.5 tabular-nums">
                                {docCount} {docCount === 1 ? 'Doctor' : 'Doctors'} available
                              </p>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* Step 2: Select Doctor (Text-based cards — NO doctor photos) */}
              {step === 2 && (
                <div>
                  <h3 className="font-display font-semibold text-base text-[#123B65] mb-3">
                    Select Available Doctor {selectedDept ? `· ${selectedDept.name}` : ''}
                  </h3>
                  {filteredDoctors.length === 0 ? (
                    <div className="p-6 rounded-xl border border-[#123B65]/15 bg-[#F3F8FC] text-sm text-[#172B42]/80">
                      No active doctors are currently scheduled in this department.
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {filteredDoctors.map((docItem) => {
                        const active = selectedDoctorId === docItem.id;
                        const isUnavailable =
                          docItem.availabilityStatus === 'On Leave' ||
                          docItem.availabilityStatus === 'Unavailable';
                        return (
                          <button
                            key={docItem.id}
                            type="button"
                            disabled={isUnavailable}
                            onClick={() => {
                              setSelectedDoctorId(docItem.id);
                              setStep(3);
                            }}
                            className={`w-full text-left p-4 rounded-xl border transition-colors flex items-start justify-between gap-4 ${
                              isUnavailable
                                ? 'opacity-60 cursor-not-allowed border-[#123B65]/10 bg-slate-50'
                                : active
                                ? 'border-[#16A6A1] bg-[#F3F8FC] cursor-pointer'
                                : 'border-[#123B65]/15 hover:border-[#123B65]/40 bg-white cursor-pointer'
                            }`}
                          >
                            <div className="flex items-start gap-3">
                              <div className="w-10 h-10 rounded-lg bg-[#16A6A1]/15 text-[#123B65] flex items-center justify-center shrink-0">
                                <UserCheck className="w-5 h-5" aria-hidden="true" />
                              </div>
                              <div>
                                <p className="font-semibold text-sm text-[#123B65]">
                                  {docItem.fullName}
                                </p>
                                <p className="text-xs text-[#172B42]/75 mt-0.5">
                                  {docItem.qualification} &middot; {docItem.specialization}
                                  {docItem.experienceYears !== null &&
                                    ` · ${docItem.experienceYears} yrs experience`}
                                </p>
                                <p className="text-xs text-[#172B42]/70 mt-1">
                                  {docItem.consultationTimings || 'Schedule configured per day'}
                                  {docItem.consultationFee ? ` · Fee: ${docItem.consultationFee}` : ''}
                                </p>
                              </div>
                            </div>
                            <span className="text-xs font-semibold text-[#16A6A1] shrink-0">
                              {docItem.availabilityStatus}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* Step 3: Preferred Date */}
              {step === 3 && (
                <div>
                  <h3 className="font-display font-semibold text-base text-[#123B65] mb-3">
                    Select Preferred Appointment Date
                  </h3>
                  <div className="max-w-sm">
                    <label className="block text-xs font-semibold text-[#172B42] mb-1.5">
                      Appointment Date (Asia/Kolkata)
                    </label>
                    <div className="relative">
                      <Calendar className="w-4 h-4 text-[#123B65]/60 absolute left-3.5 top-3 pointer-events-none" />
                      <input
                        type="date"
                        min={todayDate}
                        value={selectedDate}
                        onChange={(e) => setSelectedDate(e.target.value)}
                        className="w-full pl-10 pr-3.5 py-2.5 rounded-lg border border-[#123B65]/20 text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-[#16A6A1]"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* Step 4: Available Time Slots */}
              {step === 4 && (
                <div>
                  <h3 className="font-display font-semibold text-base text-[#123B65] mb-1">
                    Select Available Time Slot
                  </h3>
                  <p className="text-xs text-[#172B42]/70 mb-4 tabular-nums">
                    {selectedDoctor?.fullName} &middot; {selectedDate} (IST)
                  </p>

                  {slotsLoading ? (
                    <div className="grid grid-cols-3 sm:grid-cols-4 gap-2.5">
                      {Array.from({ length: 8 }).map((_, idx) => (
                        <div
                          key={idx}
                          className="h-10 rounded-lg bg-[#F3F8FC] animate-pulse"
                        />
                      ))}
                    </div>
                  ) : slots.length === 0 ? (
                    <div className="p-5 rounded-xl border border-[#123B65]/15 bg-[#F3F8FC] text-sm text-[#172B42]/80">
                      {slotsMessage || 'No consultation slots are open on this date. Please try another date.'}
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                      {slots.map((slot) => {
                        const chosen = selectedSlot === slot.time;
                        return (
                          <button
                            key={slot.time}
                            type="button"
                            disabled={!slot.available}
                            onClick={() => setSelectedSlot(slot.time)}
                            className={`px-3 py-2.5 rounded-lg text-xs font-semibold tabular-nums border flex items-center justify-center gap-1.5 transition-colors ${
                              !slot.available
                                ? 'bg-slate-100 border-slate-200 text-slate-400 line-through cursor-not-allowed'
                                : chosen
                                ? 'bg-[#123B65] border-[#123B65] text-white cursor-pointer'
                                : 'bg-white border-[#123B65]/20 text-[#123B65] hover:border-[#16A6A1] cursor-pointer'
                            }`}
                          >
                            <Clock className="w-3.5 h-3.5 shrink-0" />
                            <span>{slot.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* Step 5: Patient Details */}
              {step === 5 && (
                <div className="space-y-4">
                  <h3 className="font-display font-semibold text-base text-[#123B65]">
                    Enter Patient Details
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-[#172B42] mb-1.5">
                        Full Name *
                      </label>
                      <input
                        type="text"
                        required
                        placeholder="Patient full name"
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-lg border border-[#123B65]/20 text-sm focus:outline-none focus:ring-2 focus:ring-[#16A6A1]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#172B42] mb-1.5">
                        Mobile Number *
                      </label>
                      <input
                        type="tel"
                        required
                        placeholder="10-digit mobile number"
                        value={mobileNumber}
                        onChange={(e) => setMobileNumber(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-lg border border-[#123B65]/20 text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-[#16A6A1]"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-[#172B42] mb-1.5">
                        Email Address (Optional)
                      </label>
                      <input
                        type="email"
                        placeholder="patient@example.com"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-lg border border-[#123B65]/20 text-sm focus:outline-none focus:ring-2 focus:ring-[#16A6A1]"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-[#172B42] mb-1.5">
                          Age (Optional)
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={120}
                          placeholder="Years"
                          value={age}
                          onChange={(e) => setAge(e.target.value)}
                          className="w-full px-3.5 py-2.5 rounded-lg border border-[#123B65]/20 text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-[#16A6A1]"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-[#172B42] mb-1.5">
                          Visit Type
                        </label>
                        <select
                          value={appointmentType}
                          onChange={(e) => setAppointmentType(e.target.value)}
                          className="w-full px-3 py-2.5 rounded-lg border border-[#123B65]/20 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#16A6A1]"
                        >
                          {APPOINTMENT_TYPES.map((t) => (
                            <option key={t} value={t}>
                              {t}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-semibold text-[#172B42] mb-1.5">
                        Additional Message (Optional)
                      </label>
                      <textarea
                        rows={3}
                        placeholder="Reason for visit or any notes for the doctor"
                        value={additionalMessage}
                        onChange={(e) => setAdditionalMessage(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-lg border border-[#123B65]/20 text-sm focus:outline-none focus:ring-2 focus:ring-[#16A6A1]"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* Step 6: Booking Summary */}
              {step === 6 && (
                <div className="space-y-4">
                  <h3 className="font-display font-semibold text-base text-[#123B65]">
                    Review Booking Summary
                  </h3>
                  <div className="rounded-xl border border-[#123B65]/15 bg-[#F3F8FC] p-5 grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                    <div>
                      <p className="text-xs text-[#172B42]/60">Department</p>
                      <p className="font-semibold text-[#123B65]">{selectedDept?.name}</p>
                    </div>
                    <div>
                      <p className="text-xs text-[#172B42]/60">Doctor</p>
                      <p className="font-semibold text-[#123B65]">
                        {selectedDoctor?.fullName} ({selectedDoctor?.qualification})
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-[#172B42]/60">Appointment Date &amp; Time</p>
                      <p className="font-semibold text-[#123B65] tabular-nums">
                        {selectedDate} &middot; {selectedSlotObj?.label || selectedSlot} IST
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-[#172B42]/60">Consultation Type</p>
                      <p className="font-medium text-[#172B42]">{appointmentType}</p>
                    </div>
                    <div>
                      <p className="text-xs text-[#172B42]/60">Patient Name</p>
                      <p className="font-medium text-[#172B42]">{fullName}</p>
                    </div>
                    <div>
                      <p className="text-xs text-[#172B42]/60">Mobile &amp; Email</p>
                      <p className="font-medium text-[#172B42] tabular-nums">
                        {mobileNumber}
                        {email ? ` · ${email}` : ''}
                      </p>
                    </div>
                  </div>
                  <p className="text-xs text-[#172B42]/75 leading-relaxed">
                    {settings.appointmentPolicy}
                  </p>
                </div>
              )}

              {submitError && (
                <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-red-800 text-sm flex items-start gap-2.5">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{submitError}</span>
                </div>
              )}

              {/* Navigation Controls */}
              <div className="flex items-center justify-between pt-3 border-t border-[#123B65]/10">
                <button
                  type="button"
                  disabled={step === 1}
                  onClick={() => {
                    setSubmitError('');
                    setStep((s) => Math.max(1, s - 1));
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-[#123B65]/20 text-sm font-medium text-[#123B65] disabled:opacity-40 hover:bg-[#F3F8FC] cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                  Back
                </button>

                {step < 6 ? (
                  <button
                    type="button"
                    onClick={() => {
                      if (step === 1 && !selectedDeptId) {
                        setSubmitError('Please select a medical department.');
                        return;
                      }
                      if (step === 2 && !selectedDoctorId) {
                        setSubmitError('Please select an available doctor.');
                        return;
                      }
                      if (step === 3 && !selectedDate) {
                        setSubmitError('Please pick a preferred appointment date.');
                        return;
                      }
                      if (step === 4 && !selectedSlot) {
                        setSubmitError('Please choose an available time slot.');
                        return;
                      }
                      if (step === 5 && !validatePatientDetails()) {
                        return;
                      }
                      setSubmitError('');
                      setStep((s) => Math.min(6, s + 1));
                    }}
                    className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-lg bg-[#123B65] hover:bg-[#0E2F52] text-white text-sm font-semibold transition-colors cursor-pointer"
                  >
                    Continue
                    <ChevronRight className="w-4 h-4" />
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={handleConfirmBooking}
                    className="inline-flex items-center gap-2 px-6 py-2.5 rounded-lg bg-[#16A6A1] hover:bg-[#128985] disabled:opacity-60 text-white text-sm font-semibold transition-colors cursor-pointer"
                  >
                    {submitting ? 'Submitting Request...' : 'Submit Appointment Request'}
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
