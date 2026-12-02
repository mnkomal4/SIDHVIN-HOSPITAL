export interface HospitalSettings {
  id: string;
  hospitalName: string;
  alternativeName: string;
  address: string;
  mapsUrl: string;
  mapsRating: string;
  mapsReviewCount: number;
  operatingHours: string;
  phone: string;
  whatsappNumber: string;
  emergencyPhone: string;
  email: string;
  weeklyHolidays: number[];
  slotDurationMinutes: number;
  appointmentPolicy: string;
  aboutIntro: string;
  aboutHistory: string;
  mission: string;
  vision: string;
  medicalExpertise: string;
  carePhilosophy: string;
  infrastructure: string;
  heroImageUrl: string;
}

export interface Department {
  id: string;
  name: string;
  slug: string;
  iconName: string;
  shortDescription: string;
  consultationInfo: string;
  isActive: boolean;
  displayOrder: number;
}

export interface DoctorSchedule {
  dayOfWeek: number;
  startTime: string;
  endTime: string;
  slotDurationMinutes: number;
  isAvailable: boolean;
}

export interface Doctor {
  id: string;
  departmentId: string;
  departmentName?: string;
  fullName: string;
  qualification: string;
  specialization: string;
  experienceYears: number | null;
  consultationFee: string | null;
  consultationTimings: string;
  availabilityStatus: 'Available' | 'By Appointment' | 'On Leave' | 'Unavailable';
  isActive?: boolean;
  schedules: DoctorSchedule[];
}

export interface GalleryItem {
  id: string;
  title: string;
  category: string;
  imageUrl: string;
  caption: string;
  isHero: boolean;
  isActive?: boolean;
  displayOrder: number;
}

export interface SlotOption {
  time: string;
  label: string;
  available: boolean;
}

export interface AppointmentRecord {
  id: string;
  bookingCode: string;
  departmentId: string;
  doctorId: string;
  departmentName: string;
  doctorName: string;
  doctorQualification?: string;
  appointmentDate: string;
  appointmentSlot: string;
  appointmentSlotLabel: string;
  appointmentType: string;
  patientName: string;
  patientMobile: string;
  patientEmail: string | null;
  patientAge: number | null;
  additionalMessage: string | null;
  slotLockId: string;
  status: 'Pending' | 'Confirmed' | 'Rescheduled' | 'Completed' | 'Cancelled';
  adminNotes: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AdminUser {
  id: string;
  uid: string;
  email: string;
  name: string;
  role: 'super_admin' | 'admin' | 'staff';
  isActive: boolean;
  inviteId?: string;
  createdAt: string;
}

export interface AdminInvite {
  inviteId: string;
  email: string;
  name: string;
  role: 'super_admin' | 'admin' | 'staff';
  isActive: boolean;
  createdAt: string;
}

export interface NotificationItem {
  id: string;
  bookingCode?: string | null;
  enquiryId?: string | null;
  recipientType: string;
  channel: string;
  recipientContact: string;
  title: string;
  message: string;
  deliveryStatus: string;
  isRead: boolean;
  createdAt: string;
}

export interface EnquiryItem {
  id: string;
  name: string;
  mobile: string;
  email?: string;
  message: string;
  status: 'unread' | 'reviewed';
  createdAt: string;
}

export interface PublicBootstrapData {
  settings: HospitalSettings | null;
  departments: Department[];
  doctors: Doctor[];
  gallery: GalleryItem[];
  timezone: string;
  todayDate: string;
}
