import { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase.ts';
import {
  formatSlotLabel,
  generateSlotsForWindow,
  getDayOfWeekFromDateStr,
  getKolkataNowMinutes,
  getKolkataTodayStr,
  normalizeIndianMobile,
  parseTimeToMinutes,
} from './timezone.ts';
import {
  AdminInvite,
  AdminUser,
  AppointmentRecord,
  Department,
  Doctor,
  DoctorSchedule,
  EnquiryItem,
  GalleryItem,
  HospitalSettings,
  NotificationItem,
  PublicBootstrapData,
  SlotOption,
} from '../types/hospital.ts';

export const BOOTSTRAPPED_ADMIN_EMAIL = 'mnkomal4@gmail.com';

export const DEFAULT_HOSPITAL_SETTINGS: HospitalSettings = {
  id: 'hospital',
  hospitalName: 'Sidhvin Hospital',
  alternativeName: 'Old Manjunatha Hospital',
  address: 'DBM Road, Chikkaballapur, Karnataka, India – 562101',
  mapsUrl: 'https://maps.app.goo.gl/HPGZPNqGCQdGYgfWA?g_st=ic',
  mapsRating: '4.7',
  mapsReviewCount: 246,
  operatingHours: '24 Hours · All 7 Days',
  phone: '',
  whatsappNumber: '',
  emergencyPhone: '',
  email: '',
  weeklyHolidays: [],
  slotDurationMinutes: 30,
  appointmentPolicy:
    'All online appointment requests remain Pending until reviewed and confirmed by Sidhvin Hospital staff. Emergency patients must contact the hospital directly or local emergency services and should not wait for online confirmation.',
  aboutIntro:
    'Sidhvin Hospital (formerly Old Manjunatha Hospital) is a 24-hour healthcare centre situated on DBM Road, Chikkaballapur, Karnataka. Built around patient-first care, we combine attentive clinical communication with reliable day-and-night hospital access.',
  aboutHistory:
    'Known across Chikkaballapur for its roots as Old Manjunatha Hospital, Sidhvin Hospital continues that trusted community heritage on DBM Road with strengthened clinical spaces, streamlined outpatient booking, and round-the-clock care readiness.',
  mission:
    'To provide compassionate, ethical, and accessible medical care to patients and families in Chikkaballapur at every hour of the day.',
  vision:
    'To serve as a dependable community hospital where clinical clarity, patient dignity, and timely treatment come first.',
  medicalExpertise:
    'All listed clinical departments, doctors, qualifications, and consultation timings are maintained directly by Sidhvin Hospital administration so patients receive verified, accurate scheduling information.',
  carePhilosophy:
    'We believe quality healthcare starts with listening carefully, explaining options clearly, and supporting patients from first consultation through recovery.',
  infrastructure:
    'Our DBM Road campus operates 24 hours a day, 7 days a week, featuring patient reception lounges, clinical laboratory and imaging corridors, sterile surgical facilities, critical care bays, and calm inpatient recovery rooms.',
  heroImageUrl: '/src/assets/images/hospital_reception_lobby_1796228119390.jpg',
};

export const DEFAULT_GALLERY_ITEMS: GalleryItem[] = [
  {
    id: 'gal_reception_lobby',
    title: 'Main Reception & Patient Waiting Lounge',
    category: 'Reception',
    imageUrl: '/src/assets/images/hospital_reception_lobby_1796228119390.jpg',
    caption:
      'Welcoming reception desk and sunlit seating area for patients and accompanying family members.',
    isHero: true,
    isActive: true,
    displayOrder: 1,
  },
  {
    id: 'gal_emergency_icu',
    title: '24/7 Emergency & Intensive Care Bay',
    category: 'Medical Facilities',
    imageUrl: '/src/assets/images/hospital_emergency_icu_1796228119653.jpg',
    caption:
      'Equipped critical care bays designed for continuous patient monitoring and rapid response.',
    isHero: false,
    isActive: true,
    displayOrder: 2,
  },
  {
    id: 'gal_diagnostics_lab',
    title: 'Clinical Laboratory & Diagnostics Wing',
    category: 'Medical Facilities',
    imageUrl: '/src/assets/images/hospital_diagnostics_lab_1796228119864.jpg',
    caption:
      'Clean automated diagnostics corridor supporting timely pathology and imaging workflows.',
    isHero: false,
    isActive: true,
    displayOrder: 3,
  },
  {
    id: 'gal_operation_theatre',
    title: 'Modular Sterile Operation Theatre',
    category: 'Hospital Interior',
    imageUrl: '/src/assets/images/hospital_operation_theatre_1796228122363.jpg',
    caption: 'Precision-lit surgical suite engineered for sterile clinical procedures.',
    isHero: false,
    isActive: true,
    displayOrder: 4,
  },
  {
    id: 'gal_patient_ward',
    title: 'Private Patient Recovery Suite',
    category: 'Patient Care Areas',
    imageUrl: '/src/assets/images/hospital_patient_ward_1796228120957.jpg',
    caption: 'Quiet, naturally lit inpatient recovery room designed for rest and comfort.',
    isHero: false,
    isActive: true,
    displayOrder: 5,
  },
];

// ---------------------------------------------------------------------------
// Internal Helpers
// ---------------------------------------------------------------------------

function slugify(input: string): string {
  const base = input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
  return base || 'department';
}

function generateId(prefix: string): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 14)
      : Math.random().toString(36).slice(2, 12);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

function generateBookingCode(): string {
  const year = getKolkataTodayStr().slice(0, 4);
  const bytes = new Uint8Array(3);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    bytes[0] = Math.floor(Math.random() * 256);
    bytes[1] = Math.floor(Math.random() * 256);
    bytes[2] = Math.floor(Math.random() * 256);
  }
  const hex = Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase();
  return `SH-${year}-${hex}`;
}

export function buildSlotLockId(
  doctorId: string,
  appointmentDate: string,
  appointmentSlot: string
): string {
  return `${doctorId}_${appointmentDate}_${appointmentSlot.replace(':', '-')}`;
}

function maskPatientName(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'Patient';
  return parts
    .map((part) => (part.length <= 1 ? part : `${part[0]}${'*'.repeat(Math.min(4, part.length - 1))}`))
    .join(' ')
    .slice(0, 60);
}

async function sha256Hex(value: string): Promise<string> {
  const data = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function timestampToIso(value: unknown): string {
  if (value instanceof Timestamp) {
    return value.toDate().toISOString();
  }
  if (value && typeof value === 'object' && 'toDate' in value && typeof (value as any).toDate === 'function') {
    return (value as any).toDate().toISOString();
  }
  if (typeof value === 'string') return value;
  return new Date().toISOString();
}

function parseWeeklyHolidays(raw: unknown): number[] {
  if (Array.isArray(raw)) {
    return raw
      .map((n) => Number(n))
      .filter((n) => Number.isInteger(n) && n >= 0 && n <= 6)
      .slice(0, 7);
  }
  return [];
}

function normalizeSettingsDoc(data: Record<string, any> | undefined): HospitalSettings {
  if (!data) return { ...DEFAULT_HOSPITAL_SETTINGS };
  return {
    id: 'hospital',
    hospitalName: String(data.hospitalName || DEFAULT_HOSPITAL_SETTINGS.hospitalName).slice(0, 120),
    alternativeName: String(data.alternativeName ?? DEFAULT_HOSPITAL_SETTINGS.alternativeName).slice(0, 120),
    address: String(data.address || DEFAULT_HOSPITAL_SETTINGS.address).slice(0, 300),
    mapsUrl: String(data.mapsUrl ?? DEFAULT_HOSPITAL_SETTINGS.mapsUrl).slice(0, 400),
    mapsRating: String(data.mapsRating || DEFAULT_HOSPITAL_SETTINGS.mapsRating).slice(0, 16),
    mapsReviewCount: Number.isFinite(Number(data.mapsReviewCount))
      ? Math.max(0, Math.round(Number(data.mapsReviewCount)))
      : DEFAULT_HOSPITAL_SETTINGS.mapsReviewCount,
    operatingHours: String(data.operatingHours || DEFAULT_HOSPITAL_SETTINGS.operatingHours).slice(0, 120),
    phone: String(data.phone ?? '').slice(0, 40),
    whatsappNumber: String(data.whatsappNumber ?? '').slice(0, 40),
    emergencyPhone: String(data.emergencyPhone ?? '').slice(0, 40),
    email: String(data.email ?? '').slice(0, 160),
    weeklyHolidays: parseWeeklyHolidays(data.weeklyHolidays),
    slotDurationMinutes: Math.max(
      10,
      Math.min(120, Math.round(Number(data.slotDurationMinutes) || 30))
    ),
    appointmentPolicy: String(data.appointmentPolicy ?? DEFAULT_HOSPITAL_SETTINGS.appointmentPolicy).slice(0, 1500),
    aboutIntro: String(data.aboutIntro ?? DEFAULT_HOSPITAL_SETTINGS.aboutIntro).slice(0, 2000),
    aboutHistory: String(data.aboutHistory ?? DEFAULT_HOSPITAL_SETTINGS.aboutHistory).slice(0, 2000),
    mission: String(data.mission ?? DEFAULT_HOSPITAL_SETTINGS.mission).slice(0, 1500),
    vision: String(data.vision ?? DEFAULT_HOSPITAL_SETTINGS.vision).slice(0, 1500),
    medicalExpertise: String(data.medicalExpertise ?? DEFAULT_HOSPITAL_SETTINGS.medicalExpertise).slice(0, 2000),
    carePhilosophy: String(data.carePhilosophy ?? DEFAULT_HOSPITAL_SETTINGS.carePhilosophy).slice(0, 1500),
    infrastructure: String(data.infrastructure ?? DEFAULT_HOSPITAL_SETTINGS.infrastructure).slice(0, 2000),
    heroImageUrl: String(data.heroImageUrl || DEFAULT_HOSPITAL_SETTINGS.heroImageUrl).slice(0, 500000),
  };
}

function buildSettingsWritePayload(settings: HospitalSettings) {
  return {
    hospitalName: settings.hospitalName.trim().slice(0, 120) || DEFAULT_HOSPITAL_SETTINGS.hospitalName,
    alternativeName: settings.alternativeName.trim().slice(0, 120),
    address: settings.address.trim().slice(0, 300) || DEFAULT_HOSPITAL_SETTINGS.address,
    mapsUrl: settings.mapsUrl.trim().slice(0, 400),
    mapsRating: settings.mapsRating.trim().slice(0, 16) || '4.7',
    mapsReviewCount: Math.max(0, Math.round(Number(settings.mapsReviewCount) || 0)),
    operatingHours: settings.operatingHours.trim().slice(0, 120) || '24 Hours · All 7 Days',
    phone: settings.phone.trim().slice(0, 40),
    whatsappNumber: settings.whatsappNumber.trim().slice(0, 40),
    emergencyPhone: settings.emergencyPhone.trim().slice(0, 40),
    email: settings.email.trim().slice(0, 160),
    weeklyHolidays: parseWeeklyHolidays(settings.weeklyHolidays),
    slotDurationMinutes: Math.max(10, Math.min(120, Math.round(Number(settings.slotDurationMinutes) || 30))),
    appointmentPolicy: settings.appointmentPolicy.trim().slice(0, 1500),
    aboutIntro: settings.aboutIntro.trim().slice(0, 2000),
    aboutHistory: settings.aboutHistory.trim().slice(0, 2000),
    mission: settings.mission.trim().slice(0, 1500),
    vision: settings.vision.trim().slice(0, 1500),
    medicalExpertise: settings.medicalExpertise.trim().slice(0, 2000),
    carePhilosophy: settings.carePhilosophy.trim().slice(0, 1500),
    infrastructure: settings.infrastructure.trim().slice(0, 2000),
    heroImageUrl: settings.heroImageUrl.trim().slice(0, 500000) || DEFAULT_HOSPITAL_SETTINGS.heroImageUrl,
    updatedAt: serverTimestamp(),
  };
}

function normalizeDepartmentDoc(docId: string, data: Record<string, any>): Department {
  return {
    id: String(data.id || docId),
    name: String(data.name || ''),
    slug: String(data.slug || slugify(String(data.name || docId))),
    iconName: String(data.iconName || 'Stethoscope'),
    shortDescription: String(data.shortDescription || ''),
    consultationInfo: String(data.consultationInfo || ''),
    isActive: data.isActive !== false,
    displayOrder: Number.isFinite(Number(data.displayOrder)) ? Math.round(Number(data.displayOrder)) : 0,
  };
}

function sanitizeSchedules(rawSchedules: DoctorSchedule[]): DoctorSchedule[] {
  if (!Array.isArray(rawSchedules)) return [];
  return rawSchedules
    .filter(
      (s) =>
        Number.isInteger(Number(s.dayOfWeek)) &&
        Number(s.dayOfWeek) >= 0 &&
        Number(s.dayOfWeek) <= 6 &&
        /^\d{2}:\d{2}$/.test(String(s.startTime)) &&
        /^\d{2}:\d{2}$/.test(String(s.endTime))
    )
    .slice(0, 14)
    .map((s) => ({
      dayOfWeek: Number(s.dayOfWeek),
      startTime: String(s.startTime),
      endTime: String(s.endTime),
      slotDurationMinutes: Math.max(10, Math.min(120, Math.round(Number(s.slotDurationMinutes) || 30))),
      isAvailable: s.isAvailable !== false,
    }));
}

function normalizeDoctorDoc(docId: string, data: Record<string, any>): Doctor {
  return {
    id: String(data.id || docId),
    departmentId: String(data.departmentId || ''),
    departmentName: String(data.departmentName || ''),
    fullName: String(data.fullName || ''),
    qualification: String(data.qualification || ''),
    specialization: String(data.specialization || ''),
    experienceYears:
      data.experienceYears !== undefined && data.experienceYears !== null
        ? Number(data.experienceYears)
        : null,
    consultationFee:
      typeof data.consultationFee === 'string' && data.consultationFee.trim()
        ? data.consultationFee
        : null,
    consultationTimings: String(data.consultationTimings || ''),
    availabilityStatus: (data.availabilityStatus || 'Available') as Doctor['availabilityStatus'],
    isActive: data.isActive !== false,
    schedules: sanitizeSchedules(data.schedules || []),
  };
}

function normalizeGalleryDoc(docId: string, data: Record<string, any>): GalleryItem {
  return {
    id: String(data.id || docId),
    title: String(data.title || ''),
    category: String(data.category || 'Hospital Interior'),
    imageUrl: String(data.imageUrl || ''),
    caption: String(data.caption || ''),
    isHero: Boolean(data.isHero),
    isActive: data.isActive !== false,
    displayOrder: Number.isFinite(Number(data.displayOrder)) ? Math.round(Number(data.displayOrder)) : 0,
  };
}

function normalizeAppointmentDoc(docId: string, data: Record<string, any>): AppointmentRecord {
  return {
    id: String(data.bookingCode || docId),
    bookingCode: String(data.bookingCode || docId),
    departmentId: String(data.departmentId || ''),
    doctorId: String(data.doctorId || ''),
    departmentName: String(data.departmentName || ''),
    doctorName: String(data.doctorName || ''),
    doctorQualification: String(data.doctorQualification || ''),
    appointmentDate: String(data.appointmentDate || ''),
    appointmentSlot: String(data.appointmentSlot || ''),
    appointmentSlotLabel: String(data.appointmentSlotLabel || formatSlotLabel(String(data.appointmentSlot || ''))),
    appointmentType: String(data.appointmentType || 'New Consultation'),
    patientName: String(data.patientName || ''),
    patientMobile: String(data.patientMobile || ''),
    patientEmail: typeof data.patientEmail === 'string' ? data.patientEmail : null,
    patientAge:
      data.patientAge !== undefined && data.patientAge !== null ? Number(data.patientAge) : null,
    additionalMessage:
      typeof data.additionalMessage === 'string' ? data.additionalMessage : null,
    slotLockId: String(
      data.slotLockId ||
        buildSlotLockId(
          String(data.doctorId || ''),
          String(data.appointmentDate || ''),
          String(data.appointmentSlot || '')
        )
    ),
    status: (data.status || 'Pending') as AppointmentRecord['status'],
    adminNotes: typeof data.adminNotes === 'string' ? data.adminNotes : null,
    createdAt: timestampToIso(data.createdAt),
    updatedAt: timestampToIso(data.updatedAt),
  };
}

// ---------------------------------------------------------------------------
// PUBLIC READS & BOOKING WORKFLOW
// ---------------------------------------------------------------------------

export async function fetchPublicHospitalBootstrap(): Promise<PublicBootstrapData> {
  let settingsSnap;
  try {
    settingsSnap = await getDoc(doc(db, 'settings', 'hospital'));
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, 'settings/hospital');
  }

  let deptSnap;
  try {
    deptSnap = await getDocs(
      query(collection(db, 'departments'), where('isActive', '==', true))
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'departments');
  }

  let doctorSnap;
  try {
    doctorSnap = await getDocs(
      query(collection(db, 'doctors'), where('isActive', '==', true))
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'doctors');
  }

  let gallerySnap;
  try {
    gallerySnap = await getDocs(
      query(collection(db, 'gallery'), where('isActive', '==', true))
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'gallery');
  }

  const settings = settingsSnap.exists()
    ? normalizeSettingsDoc(settingsSnap.data())
    : { ...DEFAULT_HOSPITAL_SETTINGS };

  const activeDepartments = deptSnap.docs
    .map((d) => normalizeDepartmentDoc(d.id, d.data()))
    .sort((a, b) => a.displayOrder - b.displayOrder || a.name.localeCompare(b.name));

  const deptMap = new Map(activeDepartments.map((d) => [d.id, d]));

  const activeDoctors = doctorSnap.docs
    .map((d) => normalizeDoctorDoc(d.id, d.data()))
    .filter((docItem) => deptMap.has(docItem.departmentId))
    .map((docItem) => ({
      ...docItem,
      departmentName: deptMap.get(docItem.departmentId)?.name || docItem.departmentName || '',
    }))
    .sort((a, b) => a.fullName.localeCompare(b.fullName));

  const gallery =
    gallerySnap.docs.length > 0
      ? gallerySnap.docs
          .map((d) => normalizeGalleryDoc(d.id, d.data()))
          .sort((a, b) => a.displayOrder - b.displayOrder || a.title.localeCompare(b.title))
      : DEFAULT_GALLERY_ITEMS;

  return {
    settings,
    departments: activeDepartments,
    doctors: activeDoctors,
    gallery,
    timezone: 'Asia/Kolkata',
    todayDate: getKolkataTodayStr(),
  };
}

export async function computeAvailableSlots(
  doctor: Doctor | undefined,
  dateStr: string,
  settings: HospitalSettings
): Promise<{
  date: string;
  isHoliday: boolean;
  reason: string;
  slots: SlotOption[];
}> {
  const todayStr = getKolkataTodayStr();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    return { date: dateStr, isHoliday: false, reason: 'Please choose a valid date.', slots: [] };
  }
  if (dateStr < todayStr) {
    return { date: dateStr, isHoliday: false, reason: 'Past dates cannot be booked.', slots: [] };
  }
  if (!doctor || doctor.isActive === false) {
    return {
      date: dateStr,
      isHoliday: false,
      reason: 'Selected doctor is not currently active.',
      slots: [],
    };
  }

  let dayOfWeek: number;
  try {
    dayOfWeek = getDayOfWeekFromDateStr(dateStr);
  } catch (err: any) {
    return {
      date: dateStr,
      isHoliday: false,
      reason: err?.message || 'Invalid calendar date.',
      slots: [],
    };
  }

  const weeklyHolidays = parseWeeklyHolidays(settings.weeklyHolidays);
  if (weeklyHolidays.includes(dayOfWeek)) {
    return {
      date: dateStr,
      isHoliday: true,
      reason:
        'Scheduled outpatient consultations are closed on this weekly holiday. 24/7 emergency care remains open.',
      slots: [],
    };
  }

  if (doctor.availabilityStatus === 'On Leave' || doctor.availabilityStatus === 'Unavailable') {
    return {
      date: dateStr,
      isHoliday: false,
      reason: `Doctor is currently marked as ${doctor.availabilityStatus}.`,
      slots: [],
    };
  }

  const daySchedules = (doctor.schedules || [])
    .filter((s) => s.dayOfWeek === dayOfWeek && s.isAvailable !== false)
    .sort((a, b) => a.startTime.localeCompare(b.startTime));

  if (daySchedules.length === 0) {
    return {
      date: dateStr,
      isHoliday: false,
      reason: 'No consultation schedule configured for this doctor on the selected day.',
      slots: [],
    };
  }

  const rawSlots = new Set<string>();
  const defaultDuration = settings.slotDurationMinutes || 30;
  for (const sched of daySchedules) {
    for (const time of generateSlotsForWindow(
      sched.startTime,
      sched.endTime,
      sched.slotDurationMinutes || defaultDuration
    )) {
      rawSlots.add(time);
    }
  }

  let lockSnap;
  try {
    lockSnap = await getDocs(
      query(
        collection(db, 'slotLocks'),
        where('status', '==', 'Active'),
        where('doctorId', '==', doctor.id),
        where('appointmentDate', '==', dateStr)
      )
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'slotLocks');
  }

  const bookedSlots = new Set(
    lockSnap.docs.map((d) => String(d.data().appointmentSlot || ''))
  );

  const nowMinutes = getKolkataNowMinutes();
  const isToday = dateStr === todayStr;

  const slots = Array.from(rawSlots)
    .sort()
    .filter((time) => !isToday || parseTimeToMinutes(time) > nowMinutes + 15)
    .map((time) => ({
      time,
      label: formatSlotLabel(time),
      available: !bookedSlots.has(time),
    }));

  return {
    date: dateStr,
    isHoliday: false,
    reason: slots.length === 0 ? 'No remaining slots available for this date.' : '',
    slots,
  };
}

export interface SubmitAppointmentPayload {
  department: Department;
  doctor: Doctor;
  appointmentDate: string;
  appointmentSlot: string;
  appointmentType: string;
  patientName: string;
  mobileNumber: string;
  email?: string;
  age?: string;
  additionalMessage?: string;
  settings: HospitalSettings;
}

export async function submitPublicAppointment(payload: SubmitAppointmentPayload) {
  const cleanName = payload.patientName.trim().slice(0, 120);
  const cleanMobile = normalizeIndianMobile(payload.mobileNumber);
  const cleanEmail = payload.email ? payload.email.trim().slice(0, 160) : '';
  const cleanMessage = payload.additionalMessage
    ? payload.additionalMessage.trim().slice(0, 1000)
    : '';
  const parsedAge =
    payload.age !== undefined && payload.age.trim() !== '' ? Number(payload.age) : null;

  if (cleanName.length < 2) {
    throw new Error('Please enter the patient’s full name.');
  }
  if (!/^\d{10}$/.test(cleanMobile)) {
    throw new Error('Please enter a valid 10-digit mobile number.');
  }
  if (cleanEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    throw new Error('Please enter a valid email address.');
  }
  if (
    parsedAge !== null &&
    (!Number.isInteger(parsedAge) || parsedAge < 0 || parsedAge > 120)
  ) {
    throw new Error('Age must be between 0 and 120.');
  }
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(payload.appointmentDate) ||
    !/^\d{2}:\d{2}$/.test(payload.appointmentSlot)
  ) {
    throw new Error('Please select a valid appointment date and time slot.');
  }

  // Re-verify schedule against fresh slot computation
  const slotCheck = await computeAvailableSlots(
    payload.doctor,
    payload.appointmentDate,
    payload.settings
  );
  const matched = slotCheck.slots.find((s) => s.time === payload.appointmentSlot);
  if (!matched) {
    throw new Error(
      slotCheck.reason || 'Selected time slot is not available in this doctor’s schedule.'
    );
  }
  if (!matched.available) {
    throw new Error('This time slot has already been booked. Please select another slot.');
  }

  const slotLockId = buildSlotLockId(
    payload.doctor.id,
    payload.appointmentDate,
    payload.appointmentSlot
  );
  const slotLockRef = doc(db, 'slotLocks', slotLockId);

  try {
    const existingLock = await getDoc(slotLockRef);
    if (existingLock.exists()) {
      throw new Error('This time slot was just reserved by another patient. Please select another slot.');
    }
  } catch (err: any) {
    if (err instanceof Error && err.message.includes('just reserved')) throw err;
    handleFirestoreError(err, OperationType.GET, `slotLocks/${slotLockId}`);
  }

  const bookingCode = generateBookingCode();
  const appointmentSlotLabel = formatSlotLabel(payload.appointmentSlot);
  const verificationHash = await sha256Hex(`${bookingCode}:${cleanMobile}`);
  const notificationId = generateId('notif');

  const appointmentDoc: Record<string, unknown> = {
    bookingCode,
    departmentId: payload.department.id,
    departmentName: payload.department.name.slice(0, 120),
    doctorId: payload.doctor.id,
    doctorName: payload.doctor.fullName.slice(0, 120),
    doctorQualification: payload.doctor.qualification.slice(0, 120),
    appointmentDate: payload.appointmentDate,
    appointmentSlot: payload.appointmentSlot,
    appointmentSlotLabel: appointmentSlotLabel.slice(0, 24),
    appointmentType: payload.appointmentType,
    patientName: cleanName,
    patientMobile: cleanMobile,
    slotLockId,
    status: 'Pending',
    source: 'web_booking_form',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (cleanEmail) appointmentDoc.patientEmail = cleanEmail;
  if (parsedAge !== null) appointmentDoc.patientAge = parsedAge;
  if (cleanMessage) appointmentDoc.additionalMessage = cleanMessage;

  const slotLockDoc = {
    lockId: slotLockId,
    doctorId: payload.doctor.id,
    appointmentDate: payload.appointmentDate,
    appointmentSlot: payload.appointmentSlot,
    bookingCode,
    status: 'Active',
    createdAt: serverTimestamp(),
  };

  const statusDoc = {
    bookingCode,
    verificationHash,
    patientMaskedName: maskPatientName(cleanName),
    departmentName: payload.department.name.slice(0, 120),
    doctorName: payload.doctor.fullName.slice(0, 120),
    doctorQualification: payload.doctor.qualification.slice(0, 120),
    appointmentDate: payload.appointmentDate,
    appointmentSlot: payload.appointmentSlot,
    appointmentSlotLabel: appointmentSlotLabel.slice(0, 24),
    appointmentType: payload.appointmentType,
    status: 'Pending',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  const notificationDoc = {
    id: notificationId,
    bookingCode,
    recipientType: 'admin',
    channel: 'in_app',
    recipientContact: cleanMobile,
    title: `New Appointment Request · ${bookingCode}`.slice(0, 200),
    message: `${cleanName} (${cleanMobile}) requested ${payload.department.name} with ${payload.doctor.fullName} on ${payload.appointmentDate} at ${appointmentSlotLabel} IST.`.slice(
      0,
      2000
    ),
    deliveryStatus: 'recorded',
    isRead: false,
    createdAt: serverTimestamp(),
  };

  const batch = writeBatch(db);
  batch.set(doc(db, 'appointments', bookingCode), appointmentDoc);
  batch.set(slotLockRef, slotLockDoc);
  batch.set(doc(db, 'appointmentStatus', bookingCode), statusDoc);
  batch.set(doc(db, 'notifications', notificationId), notificationDoc);

  try {
    await batch.commit();
  } catch (err) {
    // Check whether a concurrent patient grabbed the slotLock between check and commit
    try {
      const lockCheck = await getDoc(slotLockRef);
      if (lockCheck.exists()) {
        throw new Error(
          'This time slot was just reserved by another patient. Please select another slot.'
        );
      }
    } catch (innerErr: any) {
      if (innerErr instanceof Error && innerErr.message.includes('just reserved')) {
        throw innerErr;
      }
    }
    handleFirestoreError(err, OperationType.WRITE, `appointments/${bookingCode}`);
  }

  return {
    bookingCode,
    status: 'Pending',
    appointmentDate: payload.appointmentDate,
    appointmentSlotLabel,
    appointmentType: payload.appointmentType,
    patientName: cleanName,
    doctorName: payload.doctor.fullName,
    doctorQualification: payload.doctor.qualification,
    departmentName: payload.department.name,
  };
}

export async function lookupPublicAppointmentStatus(
  rawBookingCode: string,
  rawMobileNumber: string
) {
  const bookingCode = rawBookingCode.trim().toUpperCase();
  const cleanMobile = normalizeIndianMobile(rawMobileNumber);

  if (!/^[a-zA-Z0-9_\-]{4,32}$/.test(bookingCode) || !/^\d{10}$/.test(cleanMobile)) {
    throw new Error(
      'Please enter both your Booking Reference ID and registered 10-digit mobile number.'
    );
  }

  let snap;
  try {
    snap = await getDoc(doc(db, 'appointmentStatus', bookingCode));
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `appointmentStatus/${bookingCode}`);
  }

  if (!snap.exists()) {
    throw new Error(
      'No matching appointment found. Verify your Booking ID and registered mobile number.'
    );
  }

  const data = snap.data();
  const expectedHash = await sha256Hex(`${bookingCode}:${cleanMobile}`);
  if (data.verificationHash !== expectedHash) {
    throw new Error(
      'No matching appointment found. Verify your Booking ID and registered mobile number.'
    );
  }

  return {
    bookingCode: String(data.bookingCode),
    status: String(data.status),
    appointmentDate: String(data.appointmentDate),
    appointmentSlotLabel: String(data.appointmentSlotLabel),
    appointmentType: String(data.appointmentType),
    patientName: String(data.patientMaskedName),
    doctorName: String(data.doctorName),
    doctorQualification: String(data.doctorQualification || ''),
    departmentName: String(data.departmentName),
    adminNotes: typeof data.adminNotes === 'string' ? data.adminNotes : null,
  };
}

export async function submitContactEnquiry(payload: {
  name: string;
  mobile: string;
  email?: string;
  message: string;
}) {
  const cleanName = payload.name.trim().slice(0, 120);
  const cleanMobile = normalizeIndianMobile(payload.mobile);
  const cleanEmail = payload.email ? payload.email.trim().slice(0, 160) : '';
  const cleanMessage = payload.message.trim().slice(0, 1500);

  if (cleanName.length < 2) {
    throw new Error('Please enter your name.');
  }
  if (!/^\d{10}$/.test(cleanMobile)) {
    throw new Error('Please enter a valid 10-digit mobile number.');
  }
  if (cleanEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    throw new Error('Please enter a valid email address or leave it blank.');
  }
  if (cleanMessage.length < 5) {
    throw new Error('Please enter a brief enquiry message.');
  }

  const enquiryId = generateId('enq');
  const notificationId = generateId('notif');

  const enquiryDoc: Record<string, unknown> = {
    id: enquiryId,
    name: cleanName,
    mobile: cleanMobile,
    message: cleanMessage,
    status: 'unread',
    createdAt: serverTimestamp(),
  };
  if (cleanEmail) enquiryDoc.email = cleanEmail;

  const notificationDoc = {
    id: notificationId,
    enquiryId,
    recipientType: 'admin',
    channel: 'contact_enquiry',
    recipientContact: cleanMobile,
    title: `Contact Enquiry from ${cleanName}`.slice(0, 200),
    message: `${cleanName} · Mobile: ${cleanMobile}${
      cleanEmail ? ` · Email: ${cleanEmail}` : ''
    }\n${cleanMessage}`.slice(0, 2000),
    deliveryStatus: 'recorded',
    isRead: false,
    createdAt: serverTimestamp(),
  };

  const batch = writeBatch(db);
  batch.set(doc(db, 'enquiries', enquiryId), enquiryDoc);
  batch.set(doc(db, 'notifications', notificationId), notificationDoc);

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `enquiries/${enquiryId}`);
  }

  return {
    success: true,
    message: 'Your enquiry has been received by Sidhvin Hospital administration.',
  };
}

// ---------------------------------------------------------------------------
// ADMIN AUTHENTICATION & BOOTSTRAP
// ---------------------------------------------------------------------------

export interface AdminAuthCheckResult {
  needsFirstAdminSetup: boolean;
  canClaimFirstAdmin: boolean;
  bootstrapEmailRestricted: boolean;
  isAuthorized: boolean;
  admin: AdminUser | null;
  userEmail: string;
}

export async function checkFirestoreAdminStatus(user: User): Promise<AdminAuthCheckResult> {
  const email = (user.email || '').trim().toLowerCase();
  const isBootstrapped = Boolean(user.emailVerified && email === BOOTSTRAPPED_ADMIN_EMAIL);

  let adminSnap;
  try {
    adminSnap = await getDoc(doc(db, 'admins', user.uid));
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `admins/${user.uid}`);
  }

  if (adminSnap.exists()) {
    const data = adminSnap.data();
    const admin: AdminUser = {
      id: user.uid,
      uid: user.uid,
      email: String(data.email || email),
      name: String(data.name || user.displayName || 'Hospital Administrator'),
      role: (data.role || 'admin') as AdminUser['role'],
      isActive: Boolean(data.isActive),
      inviteId: typeof data.inviteId === 'string' ? data.inviteId : undefined,
      createdAt: timestampToIso(data.createdAt),
    };
    return {
      needsFirstAdminSetup: false,
      canClaimFirstAdmin: false,
      bootstrapEmailRestricted: true,
      isAuthorized: admin.isActive,
      admin: admin.isActive ? admin : null,
      userEmail: user.email || '',
    };
  }

  // Check if user's verified email was invited by Super Admin
  if (user.emailVerified && email) {
    const inviteId = await sha256Hex(email);
    let inviteSnap;
    try {
      inviteSnap = await getDoc(doc(db, 'adminInvites', inviteId));
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, `adminInvites/${inviteId}`);
    }

    if (inviteSnap.exists()) {
      const inviteData = inviteSnap.data();
      if (inviteData.isActive === true && String(inviteData.email || '').toLowerCase() === email) {
        const displayName = String(
          inviteData.name || user.displayName || email.split('@')[0]
        ).slice(0, 120);
        const role = (inviteData.role || 'admin') as AdminUser['role'];
        try {
          await setDoc(doc(db, 'admins', user.uid), {
            uid: user.uid,
            email,
            name: displayName,
            role,
            isActive: true,
            inviteId,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, `admins/${user.uid}`);
        }

        const createdAdmin: AdminUser = {
          id: user.uid,
          uid: user.uid,
          email,
          name: displayName,
          role,
          isActive: true,
          inviteId,
          createdAt: new Date().toISOString(),
        };
        return {
          needsFirstAdminSetup: false,
          canClaimFirstAdmin: false,
          bootstrapEmailRestricted: true,
          isAuthorized: true,
          admin: createdAdmin,
          userEmail: user.email || '',
        };
      }
    }
  }

  return {
    needsFirstAdminSetup: isBootstrapped,
    canClaimFirstAdmin: isBootstrapped,
    bootstrapEmailRestricted: !isBootstrapped,
    isAuthorized: false,
    admin: null,
    userEmail: user.email || '',
  };
}

export async function claimSuperAdminProfile(user: User, displayNameInput: string) {
  const email = (user.email || '').trim().toLowerCase();
  if (!user.emailVerified || email !== BOOTSTRAPPED_ADMIN_EMAIL) {
    throw new Error(
      `Initial Super Admin setup is restricted to the verified owner email (${BOOTSTRAPPED_ADMIN_EMAIL}).`
    );
  }
  const cleanName = (displayNameInput || user.displayName || 'Hospital Administrator')
    .trim()
    .slice(0, 120);

  try {
    await setDoc(doc(db, 'admins', user.uid), {
      uid: user.uid,
      email,
      name: cleanName || 'Hospital Administrator',
      role: 'super_admin',
      isActive: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `admins/${user.uid}`);
  }
}

export async function ensureAdminFirestoreSeed(): Promise<void> {
  let settingsSnap;
  try {
    settingsSnap = await getDoc(doc(db, 'settings', 'hospital'));
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, 'settings/hospital');
  }

  if (!settingsSnap.exists()) {
    try {
      await setDoc(
        doc(db, 'settings', 'hospital'),
        buildSettingsWritePayload(DEFAULT_HOSPITAL_SETTINGS)
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'settings/hospital');
    }
  }

  let galSnap;
  try {
    galSnap = await getDocs(query(collection(db, 'gallery'), where('isActive', '==', true)));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'gallery');
  }

  if (galSnap.empty) {
    const batch = writeBatch(db);
    for (const item of DEFAULT_GALLERY_ITEMS) {
      batch.set(doc(db, 'gallery', item.id), {
        id: item.id,
        title: item.title,
        category: item.category,
        imageUrl: item.imageUrl,
        caption: item.caption,
        isHero: item.isHero,
        isActive: true,
        displayOrder: item.displayOrder,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    try {
      await batch.commit();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'gallery');
    }
  }
}

// ---------------------------------------------------------------------------
// ADMIN DASHBOARD READS & WRITES
// ---------------------------------------------------------------------------

export async function fetchAdminDashboardData(userEmail: string) {
  await ensureAdminFirestoreSeed();

  const isBootstrapped = userEmail.trim().toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL;

  let settingsSnap;
  try {
    settingsSnap = await getDoc(doc(db, 'settings', 'hospital'));
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, 'settings/hospital');
  }

  let deptsSnap;
  try {
    deptsSnap = await getDocs(
      isBootstrapped
        ? collection(db, 'departments')
        : query(collection(db, 'departments'), where('isActive', '==', true))
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'departments');
  }

  let docsSnap;
  try {
    docsSnap = await getDocs(
      isBootstrapped
        ? collection(db, 'doctors')
        : query(collection(db, 'doctors'), where('isActive', '==', true))
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'doctors');
  }

  let galSnap;
  try {
    galSnap = await getDocs(
      isBootstrapped
        ? collection(db, 'gallery')
        : query(collection(db, 'gallery'), where('isActive', '==', true))
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'gallery');
  }

  let apptsList: AppointmentRecord[] = [];
  let notificationsList: NotificationItem[] = [];
  let enquiriesList: EnquiryItem[] = [];
  let adminsList: AdminUser[] = [];
  let invitesList: AdminInvite[] = [];

  if (isBootstrapped) {
    let apptsSnap;
    try {
      apptsSnap = await getDocs(collection(db, 'appointments'));
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'appointments');
    }
    apptsList = apptsSnap.docs
      .map((d) => normalizeAppointmentDoc(d.id, d.data()))
      .sort(
        (a, b) =>
          b.appointmentDate.localeCompare(a.appointmentDate) ||
          a.appointmentSlot.localeCompare(b.appointmentSlot)
      );

    let notifsSnap;
    try {
      notifsSnap = await getDocs(collection(db, 'notifications'));
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'notifications');
    }
    notificationsList = notifsSnap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: String(data.id || d.id),
          bookingCode: typeof data.bookingCode === 'string' ? data.bookingCode : null,
          enquiryId: typeof data.enquiryId === 'string' ? data.enquiryId : null,
          recipientType: String(data.recipientType || 'admin'),
          channel: String(data.channel || 'in_app'),
          recipientContact: String(data.recipientContact || ''),
          title: String(data.title || ''),
          message: String(data.message || ''),
          deliveryStatus: String(data.deliveryStatus || 'recorded'),
          isRead: Boolean(data.isRead),
          createdAt: timestampToIso(data.createdAt),
        };
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    let enqSnap;
    try {
      enqSnap = await getDocs(collection(db, 'enquiries'));
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'enquiries');
    }
    enquiriesList = enqSnap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: String(data.id || d.id),
          name: String(data.name || ''),
          mobile: String(data.mobile || ''),
          email: typeof data.email === 'string' ? data.email : undefined,
          message: String(data.message || ''),
          status: (data.status === 'reviewed' ? 'reviewed' : 'unread') as EnquiryItem['status'],
          createdAt: timestampToIso(data.createdAt),
        };
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    let adminsSnap;
    try {
      adminsSnap = await getDocs(collection(db, 'admins'));
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'admins');
    }
    adminsList = adminsSnap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        uid: String(data.uid || d.id),
        email: String(data.email || ''),
        name: String(data.name || ''),
        role: (data.role || 'admin') as AdminUser['role'],
        isActive: Boolean(data.isActive),
        inviteId: typeof data.inviteId === 'string' ? data.inviteId : undefined,
        createdAt: timestampToIso(data.createdAt),
      };
    });

    let invitesSnap;
    try {
      invitesSnap = await getDocs(collection(db, 'adminInvites'));
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'adminInvites');
    }
    invitesList = invitesSnap.docs.map((d) => {
      const data = d.data();
      return {
        inviteId: String(data.inviteId || d.id),
        email: String(data.email || ''),
        name: String(data.name || ''),
        role: (data.role || 'admin') as AdminInvite['role'],
        isActive: Boolean(data.isActive),
        createdAt: timestampToIso(data.createdAt),
      };
    });
  }

  const settings = settingsSnap.exists()
    ? normalizeSettingsDoc(settingsSnap.data())
    : { ...DEFAULT_HOSPITAL_SETTINGS };

  const departments = deptsSnap.docs
    .map((d) => normalizeDepartmentDoc(d.id, d.data()))
    .sort((a, b) => a.displayOrder - b.displayOrder || a.name.localeCompare(b.name));

  const deptMap = new Map(departments.map((d) => [d.id, d.name]));

  const doctors = docsSnap.docs
    .map((d) => normalizeDoctorDoc(d.id, d.data()))
    .map((docItem) => ({
      ...docItem,
      departmentName: deptMap.get(docItem.departmentId) || docItem.departmentName || '',
    }))
    .sort((a, b) => a.fullName.localeCompare(b.fullName));

  const gallery = galSnap.docs
    .map((d) => normalizeGalleryDoc(d.id, d.data()))
    .sort((a, b) => a.displayOrder - b.displayOrder || a.title.localeCompare(b.title));

  const today = getKolkataTodayStr();
  const summary = {
    total: apptsList.length,
    today: 0,
    pending: 0,
    confirmed: 0,
    rescheduled: 0,
    completed: 0,
    cancelled: 0,
  };

  const byDate: Record<string, number> = {};
  const byDept: Record<string, number> = {};
  for (const a of apptsList) {
    if (a.appointmentDate === today) summary.today += 1;
    if (a.status === 'Pending') summary.pending += 1;
    else if (a.status === 'Confirmed') summary.confirmed += 1;
    else if (a.status === 'Rescheduled') summary.rescheduled += 1;
    else if (a.status === 'Completed') summary.completed += 1;
    else if (a.status === 'Cancelled') summary.cancelled += 1;
    byDate[a.appointmentDate] = (byDate[a.appointmentDate] ?? 0) + 1;
    byDept[a.departmentId] = (byDept[a.departmentId] ?? 0) + 1;
  }

  const trend: Array<{ date: string; count: number }> = [];
  const baseUtc = new Date(`${today}T00:00:00Z`);
  for (let offset = -3; offset <= 3; offset++) {
    const d = new Date(baseUtc.getTime() + offset * 86400000);
    const iso = d.toISOString().slice(0, 10);
    trend.push({ date: iso, count: byDate[iso] ?? 0 });
  }

  const departmentBreakdown = departments.map((d) => ({
    id: d.id,
    name: d.name,
    count: byDept[d.id] ?? 0,
  }));

  return {
    settings,
    departments,
    doctors,
    gallery,
    appointments: apptsList,
    enquiries: enquiriesList,
    unreadNotifications: notificationsList.filter((n) => !n.isRead).slice(0, 20),
    overview: {
      summary,
      todayDate: today,
      trend,
      departmentBreakdown,
    },
    admins: adminsList,
    invites: invitesList,
  };
}

export async function updateAppointmentByAdmin(
  appt: AppointmentRecord,
  updates: {
    status: 'Pending' | 'Confirmed' | 'Rescheduled' | 'Completed' | 'Cancelled';
    appointmentDate?: string;
    appointmentSlot?: string;
    adminNotes?: string;
  }
) {
  const nextDate = (updates.appointmentDate || appt.appointmentDate).trim();
  const nextSlot = (updates.appointmentSlot || appt.appointmentSlot).trim();
  const nextSlotLabel = formatSlotLabel(nextSlot);
  const nextNotes =
    updates.adminNotes !== undefined ? updates.adminNotes.trim().slice(0, 1000) : appt.adminNotes;

  if (
    updates.status === 'Rescheduled' &&
    (!/^\d{4}-\d{2}-\d{2}$/.test(nextDate) || !/^\d{2}:\d{2}$/.test(nextSlot))
  ) {
    throw new Error('Valid date and time slot are required to reschedule.');
  }

  const newLockId = buildSlotLockId(appt.doctorId, nextDate, nextSlot);
  const oldLockId = appt.slotLockId || buildSlotLockId(appt.doctorId, appt.appointmentDate, appt.appointmentSlot);

  if (updates.status === 'Rescheduled' && newLockId !== oldLockId) {
    try {
      const targetLockSnap = await getDoc(doc(db, 'slotLocks', newLockId));
      if (targetLockSnap.exists()) {
        throw new Error(
          'The selected reschedule slot is already occupied by another active appointment.'
        );
      }
    } catch (err: any) {
      if (err instanceof Error && err.message.includes('already occupied')) throw err;
      handleFirestoreError(err, OperationType.GET, `slotLocks/${newLockId}`);
    }
  }

  let statusDocExists = false;
  try {
    const statusSnap = await getDoc(doc(db, 'appointmentStatus', appt.bookingCode));
    statusDocExists = statusSnap.exists();
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `appointmentStatus/${appt.bookingCode}`);
  }

  let oldLockExists = false;
  try {
    const oldLockSnap = await getDoc(doc(db, 'slotLocks', oldLockId));
    oldLockExists = oldLockSnap.exists();
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `slotLocks/${oldLockId}`);
  }

  const batch = writeBatch(db);

  const apptPatch: Record<string, unknown> = {
    status: updates.status,
    appointmentDate: nextDate,
    appointmentSlot: nextSlot,
    appointmentSlotLabel: nextSlotLabel,
    slotLockId: newLockId !== oldLockId && updates.status !== 'Cancelled' ? newLockId : oldLockId,
    updatedAt: serverTimestamp(),
  };
  if (nextNotes !== null && nextNotes !== undefined) {
    apptPatch.adminNotes = nextNotes;
  }

  batch.update(doc(db, 'appointments', appt.bookingCode), apptPatch);

  if (statusDocExists) {
    const statusPatch: Record<string, unknown> = {
      status: updates.status,
      appointmentDate: nextDate,
      appointmentSlot: nextSlot,
      appointmentSlotLabel: nextSlotLabel,
      updatedAt: serverTimestamp(),
    };
    if (nextNotes !== null && nextNotes !== undefined) {
      statusPatch.adminNotes = nextNotes;
    }
    batch.update(doc(db, 'appointmentStatus', appt.bookingCode), statusPatch);
  }

  if (updates.status === 'Cancelled' && oldLockExists) {
    batch.delete(doc(db, 'slotLocks', oldLockId));
  } else if (updates.status === 'Rescheduled' && newLockId !== oldLockId) {
    if (oldLockExists) {
      batch.delete(doc(db, 'slotLocks', oldLockId));
    }
    batch.set(doc(db, 'slotLocks', newLockId), {
      lockId: newLockId,
      doctorId: appt.doctorId,
      appointmentDate: nextDate,
      appointmentSlot: nextSlot,
      bookingCode: appt.bookingCode,
      status: 'Active',
      createdAt: serverTimestamp(),
    });
  }

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `appointments/${appt.bookingCode}`);
  }
}

export async function saveDepartment(input: {
  id?: string | null;
  name: string;
  iconName: string;
  shortDescription: string;
  consultationInfo: string;
  isActive: boolean;
  displayOrder?: number;
}) {
  const cleanName = input.name.trim().slice(0, 120);
  if (cleanName.length < 2) {
    throw new Error('Department name must be at least 2 characters.');
  }

  const deptId = input.id || generateId('dept');
  const updatePayload = {
    name: cleanName,
    slug: slugify(cleanName),
    iconName: (input.iconName || 'Stethoscope').trim().slice(0, 40),
    shortDescription: (input.shortDescription || '').trim().slice(0, 1000),
    consultationInfo: (input.consultationInfo || '').trim().slice(0, 500),
    isActive: Boolean(input.isActive),
    displayOrder: Math.max(0, Math.min(10000, Math.round(Number(input.displayOrder ?? 0)))),
    updatedAt: serverTimestamp(),
  };

  if (input.id) {
    try {
      await updateDoc(doc(db, 'departments', deptId), updatePayload);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `departments/${deptId}`);
    }
  } else {
    try {
      await setDoc(doc(db, 'departments', deptId), {
        id: deptId,
        ...updatePayload,
        createdAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `departments/${deptId}`);
    }
  }
}

export async function deleteDepartment(departmentId: string, doctors: Doctor[]) {
  const hasLinked = doctors.some((d) => d.departmentId === departmentId);
  if (hasLinked) {
    throw new Error(
      'Cannot delete a department that has doctors assigned. Deactivate it or reassign doctors first.'
    );
  }
  try {
    await deleteDoc(doc(db, 'departments', departmentId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `departments/${departmentId}`);
  }
}

export async function saveDoctor(input: {
  id?: string | null;
  departmentId: string;
  departmentName: string;
  fullName: string;
  qualification: string;
  specialization: string;
  experienceYears: string;
  consultationFee: string;
  consultationTimings: string;
  availabilityStatus: string;
  isActive: boolean;
  schedules: DoctorSchedule[];
}) {
  const cleanName = input.fullName.trim().slice(0, 120);
  const cleanQual = input.qualification.trim().slice(0, 120);
  const cleanSpec = input.specialization.trim().slice(0, 120);

  if (!input.departmentId) {
    throw new Error('Please assign a valid department.');
  }
  if (cleanName.length < 2 || !cleanQual || !cleanSpec) {
    throw new Error('Doctor name, qualification, and specialization are required.');
  }

  const validExp =
    input.experienceYears.trim() !== '' ? Math.round(Number(input.experienceYears)) : null;
  if (validExp !== null && (!Number.isInteger(validExp) || validExp < 0 || validExp > 80)) {
    throw new Error('Experience years must be between 0 and 80.');
  }

  const cleanFee = input.consultationFee.trim().slice(0, 40);
  const doctorId = input.id || generateId('doc');
  const cleanSchedules = sanitizeSchedules(input.schedules);

  const basePayload: Record<string, unknown> = {
    departmentId: input.departmentId,
    departmentName: input.departmentName.trim().slice(0, 120) || 'Department',
    fullName: cleanName,
    qualification: cleanQual,
    specialization: cleanSpec,
    consultationTimings: input.consultationTimings.trim().slice(0, 200),
    availabilityStatus: input.availabilityStatus || 'Available',
    isActive: Boolean(input.isActive),
    schedules: cleanSchedules,
    updatedAt: serverTimestamp(),
  };

  if (input.id) {
    basePayload.experienceYears = validExp !== null ? validExp : deleteField();
    basePayload.consultationFee = cleanFee ? cleanFee : deleteField();
    try {
      await updateDoc(doc(db, 'doctors', doctorId), basePayload);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `doctors/${doctorId}`);
    }
  } else {
    basePayload.id = doctorId;
    basePayload.createdAt = serverTimestamp();
    if (validExp !== null) basePayload.experienceYears = validExp;
    if (cleanFee) basePayload.consultationFee = cleanFee;
    try {
      await setDoc(doc(db, 'doctors', doctorId), basePayload);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `doctors/${doctorId}`);
    }
  }
}

export async function deleteDoctor(doctorId: string) {
  try {
    await deleteDoc(doc(db, 'doctors', doctorId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `doctors/${doctorId}`);
  }
}

export async function saveHospitalSettings(settings: HospitalSettings) {
  const payload = buildSettingsWritePayload(settings);
  try {
    await setDoc(doc(db, 'settings', 'hospital'), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'settings/hospital');
  }
}

export async function compressGalleryImageFile(file: File): Promise<string> {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
    throw new Error('Please select a PNG, JPEG, or WebP photograph.');
  }
  if (file.size > 5 * 1024 * 1024) {
    throw new Error('Original image file must be under 5 MB.');
  }

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read the selected image file.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Selected file could not be decoded as an image.'));
      img.onload = () => {
        const maxDim = 1400;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          const scale = maxDim / Math.max(width, height);
          width = Math.round(width * scale);
          height = Math.round(height * scale);
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas context unavailable for image optimization.'));
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);

        let quality = 0.82;
        let dataUrl = canvas.toDataURL('image/jpeg', quality);
        while (dataUrl.length > 420000 && quality > 0.35) {
          quality -= 0.1;
          dataUrl = canvas.toDataURL('image/jpeg', quality);
        }
        if (dataUrl.length > 495000) {
          reject(new Error('Compressed image still exceeds storage limit. Please choose a smaller photograph.'));
          return;
        }
        resolve(dataUrl);
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

export async function addGalleryItem(
  input: {
    title: string;
    category: string;
    imageUrl: string;
    caption: string;
    isHero: boolean;
  },
  existingGallery: GalleryItem[],
  currentSettings: HospitalSettings | null
) {
  const cleanTitle = input.title.trim().slice(0, 160);
  const cleanUrl = input.imageUrl.trim();
  if (!cleanTitle || !cleanUrl) {
    throw new Error('Title and photograph image are required.');
  }
  if (cleanUrl.length > 500000) {
    throw new Error('Image URL/data exceeds 500 KB limit. Please compress or use a hosted image URL.');
  }

  const itemId = generateId('gal');
  const nextOrder = existingGallery.reduce((m, g) => Math.max(m, g.displayOrder), 0) + 1;

  const batch = writeBatch(db);
  if (input.isHero) {
    for (const g of existingGallery) {
      if (g.isHero) {
        batch.update(doc(db, 'gallery', g.id), {
          isHero: false,
          updatedAt: serverTimestamp(),
        });
      }
    }
    if (currentSettings) {
      batch.set(
        doc(db, 'settings', 'hospital'),
        buildSettingsWritePayload({ ...currentSettings, heroImageUrl: cleanUrl })
      );
    }
  }

  batch.set(doc(db, 'gallery', itemId), {
    id: itemId,
    title: cleanTitle,
    category: (input.category || 'Hospital Interior').trim().slice(0, 60),
    imageUrl: cleanUrl,
    caption: (input.caption || '').trim().slice(0, 500),
    isHero: Boolean(input.isHero),
    isActive: true,
    displayOrder: Math.min(10000, nextOrder),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `gallery/${itemId}`);
  }
}

export async function setHeroGalleryImage(
  targetItem: GalleryItem,
  existingGallery: GalleryItem[],
  currentSettings: HospitalSettings | null
) {
  const batch = writeBatch(db);
  for (const g of existingGallery) {
    if (g.isHero && g.id !== targetItem.id) {
      batch.update(doc(db, 'gallery', g.id), {
        isHero: false,
        updatedAt: serverTimestamp(),
      });
    }
  }
  batch.update(doc(db, 'gallery', targetItem.id), {
    isHero: true,
    updatedAt: serverTimestamp(),
  });
  if (currentSettings) {
    batch.set(
      doc(db, 'settings', 'hospital'),
      buildSettingsWritePayload({ ...currentSettings, heroImageUrl: targetItem.imageUrl })
    );
  }

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `gallery/${targetItem.id}`);
  }
}

export async function deleteGalleryItem(itemId: string) {
  try {
    await deleteDoc(doc(db, 'gallery', itemId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `gallery/${itemId}`);
  }
}

export async function markAllNotificationsRead(unread: NotificationItem[]) {
  if (unread.length === 0) return;
  const batch = writeBatch(db);
  for (const n of unread) {
    batch.update(doc(db, 'notifications', n.id), { isRead: true });
  }
  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'notifications');
  }
}

export async function markEnquiryReviewed(enquiryId: string) {
  try {
    await updateDoc(doc(db, 'enquiries', enquiryId), { status: 'reviewed' });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `enquiries/${enquiryId}`);
  }
}

export async function createAdminInvite(input: {
  email: string;
  name: string;
  role: 'super_admin' | 'admin' | 'staff';
}) {
  const cleanEmail = input.email.trim().toLowerCase().slice(0, 160);
  const cleanName = input.name.trim().slice(0, 120);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail) || !cleanName) {
    throw new Error('Please enter a valid staff name and Google email address.');
  }

  const inviteId = await sha256Hex(cleanEmail);
  try {
    await setDoc(doc(db, 'adminInvites', inviteId), {
      inviteId,
      email: cleanEmail,
      name: cleanName,
      role: input.role,
      isActive: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `adminInvites/${inviteId}`);
  }
}

export async function toggleAdminInviteActive(invite: AdminInvite) {
  try {
    await updateDoc(doc(db, 'adminInvites', invite.inviteId), {
      isActive: !invite.isActive,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `adminInvites/${invite.inviteId}`);
  }
}

export async function toggleAdminUserActive(adminItem: AdminUser) {
  try {
    await updateDoc(doc(db, 'admins', adminItem.uid), {
      isActive: !adminItem.isActive,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `admins/${adminItem.uid}`);
  }
}
