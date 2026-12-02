import { relations } from 'drizzle-orm';
import {
  boolean,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';

// 1. Admins
export const admins = pgTable('admins', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull().unique(),
  name: text('name').notNull(),
  role: text('role').notNull().default('admin'), // 'super_admin' | 'admin' | 'staff'
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// 2. Departments
export const departments = pgTable('departments', {
  id: serial('id').primaryKey(),
  name: text('name').notNull().unique(),
  slug: text('slug').notNull().unique(),
  iconName: text('icon_name').notNull().default('Stethoscope'),
  shortDescription: text('short_description').notNull().default(''),
  consultationInfo: text('consultation_info').notNull().default(''),
  isActive: boolean('is_active').notNull().default(true),
  displayOrder: integer('display_order').notNull().default(0),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// 3. Doctors (strictly NO photo/avatar columns)
export const doctors = pgTable('doctors', {
  id: serial('id').primaryKey(),
  departmentId: integer('department_id')
    .references(() => departments.id, { onDelete: 'restrict' })
    .notNull(),
  fullName: text('full_name').notNull(),
  qualification: text('qualification').notNull(),
  specialization: text('specialization').notNull(),
  experienceYears: integer('experience_years'),
  consultationFee: text('consultation_fee'),
  consultationTimings: text('consultation_timings').notNull().default(''),
  availabilityStatus: text('availability_status').notNull().default('Available'), // 'Available' | 'On Leave' | 'By Appointment' | 'Unavailable'
  isActive: boolean('is_active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// 4. Doctor Schedules
export const doctorSchedules = pgTable('doctor_schedules', {
  id: serial('id').primaryKey(),
  doctorId: integer('doctor_id')
    .references(() => doctors.id, { onDelete: 'cascade' })
    .notNull(),
  dayOfWeek: integer('day_of_week').notNull(), // 0 = Sunday .. 6 = Saturday
  startTime: text('start_time').notNull(), // '09:00' (24h Asia/Kolkata)
  endTime: text('end_time').notNull(), // '13:00'
  slotDurationMinutes: integer('slot_duration_minutes').notNull().default(30),
  isAvailable: boolean('is_available').notNull().default(true),
});

// 5. Patients
export const patients = pgTable('patients', {
  id: serial('id').primaryKey(),
  fullName: text('full_name').notNull(),
  mobileNumber: text('mobile_number').notNull().unique(),
  email: text('email'),
  age: integer('age'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// 6. Appointments
export const appointments = pgTable('appointments', {
  id: serial('id').primaryKey(),
  bookingCode: text('booking_code').notNull().unique(),
  patientId: integer('patient_id')
    .references(() => patients.id, { onDelete: 'restrict' })
    .notNull(),
  departmentId: integer('department_id')
    .references(() => departments.id, { onDelete: 'restrict' })
    .notNull(),
  doctorId: integer('doctor_id')
    .references(() => doctors.id, { onDelete: 'restrict' })
    .notNull(),
  appointmentDate: text('appointment_date').notNull(), // YYYY-MM-DD (Asia/Kolkata)
  appointmentSlot: text('appointment_slot').notNull(), // HH:MM (24h Asia/Kolkata)
  slotLockKey: text('slot_lock_key').unique(), // "${doctorId}:${appointmentDate}:${appointmentSlot}" when active, null when Cancelled
  appointmentType: text('appointment_type').notNull().default('New Consultation'),
  patientName: text('patient_name').notNull(),
  patientMobile: text('patient_mobile').notNull(),
  patientEmail: text('patient_email'),
  patientAge: integer('patient_age'),
  additionalMessage: text('additional_message'),
  status: text('status').notNull().default('Pending'), // 'Pending' | 'Confirmed' | 'Rescheduled' | 'Completed' | 'Cancelled'
  adminNotes: text('admin_notes'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// 7. Hospital Settings
export const hospitalSettings = pgTable('hospital_settings', {
  id: serial('id').primaryKey(),
  hospitalName: text('hospital_name').notNull().default('Sidhvin Hospital'),
  alternativeName: text('alternative_name').notNull().default('Old Manjunatha Hospital'),
  address: text('address')
    .notNull()
    .default('DBM Road, Chikkaballapur, Karnataka, India – 562101'),
  mapsUrl: text('maps_url')
    .notNull()
    .default('https://maps.app.goo.gl/HPGZPNqGCQdGYgfWA?g_st=ic'),
  mapsRating: text('maps_rating').notNull().default('4.7'),
  mapsReviewCount: integer('maps_review_count').notNull().default(246),
  operatingHours: text('operating_hours').notNull().default('24 Hours · All 7 Days'),
  phone: text('phone').notNull().default(''),
  whatsappNumber: text('whatsapp_number').notNull().default(''),
  emergencyPhone: text('emergency_phone').notNull().default(''),
  email: text('email').notNull().default(''),
  weeklyHolidays: text('weekly_holidays').notNull().default('[]'), // JSON array of day indices 0-6
  slotDurationMinutes: integer('slot_duration_minutes').notNull().default(30),
  appointmentPolicy: text('appointment_policy')
    .notNull()
    .default(
      'All online appointment requests remain Pending until reviewed and confirmed by hospital staff. For medical emergencies, please visit the hospital immediately or contact emergency services directly.'
    ),
  aboutIntro: text('about_intro')
    .notNull()
    .default(
      'Sidhvin Hospital (formerly known as Old Manjunatha Hospital) is a trusted healthcare centre located on DBM Road in Chikkaballapur, Karnataka, dedicated to patient-first clinical care around the clock.'
    ),
  aboutHistory: text('about_history')
    .notNull()
    .default(
      'Serving families across Chikkaballapur and neighbouring communities from our DBM Road campus, Sidhvin Hospital builds on the longstanding legacy of Old Manjunatha Hospital with modernised patient care workflows and 24-hour accessibility.'
    ),
  mission: text('mission')
    .notNull()
    .default(
      'To deliver ethical, compassionate, and timely medical care to every patient who walks through our doors, with transparent communication and respectful treatment.'
    ),
  vision: text('vision')
    .notNull()
    .default(
      'To be Chikkaballapur’s most dependable community healthcare institution, combining attentive clinical care with seamless patient access.'
    ),
  medicalExpertise: text('medical_expertise')
    .notNull()
    .default(
      'Confirmed clinical departments and specialist consultation schedules are maintained directly by hospital administration so patients always receive accurate, up-to-date doctor availability.'
    ),
  carePhilosophy: text('care_philosophy')
    .notNull()
    .default(
      'Every consultation begins with listening carefully. We prioritize clear diagnosis, dignity for patients and families, and coordinated follow-up.'
    ),
  infrastructure: text('infrastructure')
    .notNull()
    .default(
      'Our DBM Road facility operates 24 hours a day, 7 days a week, structured around clean patient reception zones, clinical consultation spaces, inpatient care areas, and dedicated diagnostic support.'
    ),
  heroImageUrl: text('hero_image_url')
    .notNull()
    .default('/src/assets/images/hospital_reception_lobby_1796228119390.jpg'),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// 8. Hospital Gallery
export const hospitalGallery = pgTable('hospital_gallery', {
  id: serial('id').primaryKey(),
  title: text('title').notNull(),
  category: text('category').notNull(), // 'Hospital Exterior' | 'Reception' | 'Hospital Interior' | 'Medical Facilities' | 'Patient Care Areas' | 'Other Hospital Facilities'
  imageUrl: text('image_url').notNull(),
  caption: text('caption').notNull().default(''),
  isHero: boolean('is_hero').notNull().default(false),
  displayOrder: integer('display_order').notNull().default(0),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// 9. Notifications (also supports contact enquiries via channel/type)
export const notifications = pgTable('notifications', {
  id: serial('id').primaryKey(),
  appointmentId: integer('appointment_id').references(() => appointments.id, {
    onDelete: 'set null',
  }),
  recipientType: text('recipient_type').notNull(), // 'admin' | 'patient'
  channel: text('channel').notNull().default('in_app'), // 'in_app' | 'email' | 'whatsapp' | 'contact_enquiry'
  recipientContact: text('recipient_contact').notNull().default(''),
  title: text('title').notNull(),
  message: text('message').notNull(),
  deliveryStatus: text('delivery_status').notNull().default('recorded'), // 'recorded' | 'sent' | 'integration_not_configured' | 'failed'
  isRead: boolean('is_read').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// Relations
export const departmentsRelations = relations(departments, ({ many }) => ({
  doctors: many(doctors),
  appointments: many(appointments),
}));

export const doctorsRelations = relations(doctors, ({ one, many }) => ({
  department: one(departments, {
    fields: [doctors.departmentId],
    references: [departments.id],
  }),
  schedules: many(doctorSchedules),
  appointments: many(appointments),
}));

export const doctorSchedulesRelations = relations(doctorSchedules, ({ one }) => ({
  doctor: one(doctors, {
    fields: [doctorSchedules.doctorId],
    references: [doctors.id],
  }),
}));

export const patientsRelations = relations(patients, ({ many }) => ({
  appointments: many(appointments),
}));

export const appointmentsRelations = relations(appointments, ({ one, many }) => ({
  patient: one(patients, {
    fields: [appointments.patientId],
    references: [patients.id],
  }),
  department: one(departments, {
    fields: [appointments.departmentId],
    references: [departments.id],
  }),
  doctor: one(doctors, {
    fields: [appointments.doctorId],
    references: [doctors.id],
  }),
  notifications: many(notifications),
}));

export const notificationsRelations = relations(notifications, ({ one }) => ({
  appointment: one(appointments, {
    fields: [notifications.appointmentId],
    references: [appointments.id],
  }),
}));
