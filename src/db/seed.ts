import { count } from 'drizzle-orm';
import { db } from './index.ts';
import { hospitalGallery, hospitalSettings } from './schema.ts';

let seedPromise: Promise<void> | null = null;

async function runSeed() {
  try {
    const settingsCount = await db.select({ value: count() }).from(hospitalSettings);
    if ((settingsCount[0]?.value ?? 0) === 0) {
      await db.insert(hospitalSettings).values({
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
        weeklyHolidays: '[]',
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
      });
    }

    const galleryCount = await db.select({ value: count() }).from(hospitalGallery);
    if ((galleryCount[0]?.value ?? 0) === 0) {
      await db.insert(hospitalGallery).values([
        {
          title: 'Main Reception & Patient Waiting Lounge',
          category: 'Reception',
          imageUrl: '/src/assets/images/hospital_reception_lobby_1796228119390.jpg',
          caption: 'Welcoming reception desk and sunlit seating area for patients and accompanying family members.',
          isHero: true,
          displayOrder: 1,
        },
        {
          title: '24/7 Emergency & Intensive Care Bay',
          category: 'Medical Facilities',
          imageUrl: '/src/assets/images/hospital_emergency_icu_1796228119653.jpg',
          caption: 'Equipped critical care bays designed for continuous patient monitoring and rapid response.',
          isHero: false,
          displayOrder: 2,
        },
        {
          title: 'Clinical Laboratory & Diagnostics Wing',
          category: 'Medical Facilities',
          imageUrl: '/src/assets/images/hospital_diagnostics_lab_1796228119864.jpg',
          caption: 'Clean automated diagnostics corridor supporting timely pathology and imaging workflows.',
          isHero: false,
          displayOrder: 3,
        },
        {
          title: 'Modular Sterile Operation Theatre',
          category: 'Hospital Interior',
          imageUrl: '/src/assets/images/hospital_operation_theatre_1796228122363.jpg',
          caption: 'Precision-lit surgical suite engineered for sterile clinical procedures.',
          isHero: false,
          displayOrder: 4,
        },
        {
          title: 'Private Patient Recovery Suite',
          category: 'Patient Care Areas',
          imageUrl: '/src/assets/images/hospital_patient_ward_1796228120957.jpg',
          caption: 'Quiet, naturally lit inpatient recovery room designed for rest and comfort.',
          isHero: false,
          displayOrder: 5,
        },
      ]);
    }
  } catch (error) {
    seedPromise = null;
    console.error('Initial database seed failed:', error);
    throw new Error('Failed to initialize hospital defaults.', { cause: error });
  }
}

export function ensureInitialSeed(): Promise<void> {
  if (!seedPromise) {
    seedPromise = runSeed();
  }
  return seedPromise;
}
