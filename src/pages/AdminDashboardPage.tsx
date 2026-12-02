import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  Bell,
  Building2,
  Calendar,
  Check,
  CheckCircle2,
  Edit3,
  ExternalLink,
  Image as ImageIcon,
  LayoutDashboard,
  LogOut,
  Menu,
  Plus,
  Search,
  Settings,
  Shield,
  Stethoscope,
  Trash2,
  UserPlus,
  X,
} from 'lucide-react';
import { useAdminAuth } from '../context/AdminAuthContext.tsx';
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
  SlotOption,
} from '../types/hospital.ts';
import { MEDICAL_ICON_OPTIONS, MedicalIcon } from '../components/MedicalIcon.tsx';
import {
  addGalleryItem,
  compressGalleryImageFile,
  computeAvailableSlots,
  createAdminInvite,
  deleteDepartment,
  deleteDoctor,
  deleteGalleryItem,
  fetchAdminDashboardData,
  markAllNotificationsRead,
  markEnquiryReviewed,
  saveDepartment,
  saveDoctor,
  saveHospitalSettings,
  setHeroGalleryImage,
  toggleAdminInviteActive,
  toggleAdminUserActive,
  updateAppointmentByAdmin,
} from '../lib/hospital-firestore.ts';

type AdminTab =
  | 'overview'
  | 'appointments'
  | 'doctors'
  | 'departments'
  | 'settings'
  | 'gallery'
  | 'team';

const SUGGESTED_DEPARTMENTS = [
  {
    name: 'General Medicine',
    iconName: 'Stethoscope',
    shortDescription:
      'Primary adult diagnosis, fever care, chronic condition management, and preventive health checkups.',
  },
  {
    name: 'General Surgery',
    iconName: 'Scissors',
    shortDescription:
      'Outpatient surgical consultations, pre-operative assessment, and post-surgical care.',
  },
  {
    name: 'Orthopaedics',
    iconName: 'Bone',
    shortDescription: 'Bone, joint, fracture, and musculoskeletal care.',
  },
  {
    name: 'Gynaecology',
    iconName: 'ShieldPlus',
    shortDescription: 'Women’s health, maternal consultation, and routine gynaecological care.',
  },
  {
    name: 'Paediatrics',
    iconName: 'Baby',
    shortDescription: 'Infant, child, and adolescent medical consultations and immunisation guidance.',
  },
  {
    name: 'Cardiology',
    iconName: 'HeartPulse',
    shortDescription: 'Heart health evaluation, blood pressure management, and cardiac follow-ups.',
  },
  {
    name: 'Emergency Care',
    iconName: 'Ambulance',
    shortDescription: '24/7 urgent clinical triage and stabilization support.',
  },
  {
    name: 'Diagnostics',
    iconName: 'Microscope',
    shortDescription: 'Clinical pathology, laboratory testing, and diagnostic reporting.',
  },
];

const WEEKDAYS = [
  { day: 1, label: 'Mon' },
  { day: 2, label: 'Tue' },
  { day: 3, label: 'Wed' },
  { day: 4, label: 'Thu' },
  { day: 5, label: 'Fri' },
  { day: 6, label: 'Sat' },
  { day: 0, label: 'Sun' },
];

const GALLERY_CATEGORIES = [
  'Hospital Exterior',
  'Reception',
  'Hospital Interior',
  'Medical Facilities',
  'Patient Care Areas',
  'Other Hospital Facilities',
];

function createDefaultSchedule(): DoctorSchedule[] {
  return [1, 2, 3, 4, 5, 6].map((dayOfWeek) => ({
    dayOfWeek,
    startTime: '09:00',
    endTime: '13:00',
    slotDurationMinutes: 30,
    isAvailable: true,
  }));
}

export function AdminDashboardPage() {
  const navigate = useNavigate();
  const { authLoading, statusLoading, adminStatus, logout } = useAdminAuth();

  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [bannerMessage, setBannerMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);
  const [fatalError, setFatalError] = useState<Error | null>(null);

  if (fatalError) {
    throw fatalError;
  }

  // Overview state
  const [overview, setOverview] = useState<{
    summary: {
      total: number;
      today: number;
      pending: number;
      confirmed: number;
      rescheduled: number;
      completed: number;
      cancelled: number;
    };
    todayDate: string;
    trend: Array<{ date: string; count: number }>;
    departmentBreakdown: Array<{ id: string; name: string; count: number }>;
    unreadNotifications: NotificationItem[];
  } | null>(null);

  // Appointments & enquiries state
  const [allAppointments, setAllAppointments] = useState<AppointmentRecord[]>([]);
  const [enquiriesList, setEnquiriesList] = useState<EnquiryItem[]>([]);
  const [apptSearch, setApptSearch] = useState('');
  const [apptDateFilter, setApptDateFilter] = useState('');
  const [apptDeptFilter, setApptDeptFilter] = useState('');
  const [apptDocFilter, setApptDocFilter] = useState('');
  const [apptStatusFilter, setApptStatusFilter] = useState('All');

  // Reschedule modal
  const [rescheduleTarget, setRescheduleTarget] = useState<AppointmentRecord | null>(null);
  const [rescheduleDate, setRescheduleDate] = useState('');
  const [rescheduleSlots, setRescheduleSlots] = useState<SlotOption[]>([]);
  const [rescheduleSlot, setRescheduleSlot] = useState('');
  const [rescheduleNotes, setRescheduleNotes] = useState('');

  // Departments state
  const [departmentsList, setDepartmentsList] = useState<Department[]>([]);
  const [editingDeptId, setEditingDeptId] = useState<string | null>(null);
  const [deptName, setDeptName] = useState('');
  const [deptIcon, setDeptIcon] = useState('Stethoscope');
  const [deptDesc, setDeptDesc] = useState('');
  const [deptConsultInfo, setDeptConsultInfo] = useState('');
  const [deptActive, setDeptActive] = useState(true);

  // Doctors state (STRICTLY NO PHOTO FIELDS)
  const [doctorsList, setDoctorsList] = useState<Doctor[]>([]);
  const [editingDoctorId, setEditingDoctorId] = useState<string | null>(null);
  const [docDeptId, setDocDeptId] = useState<string>('');
  const [docName, setDocName] = useState('');
  const [docQualification, setDocQualification] = useState('');
  const [docSpec, setDocSpec] = useState('');
  const [docExp, setDocExp] = useState('');
  const [docFee, setDocFee] = useState('');
  const [docTimings, setDocTimings] = useState('');
  const [docAvailability, setDocAvailability] = useState('Available');
  const [docActive, setDocActive] = useState(true);
  const [docSchedules, setDocSchedules] = useState<DoctorSchedule[]>(createDefaultSchedule());

  // Hospital Settings state
  const [settingsForm, setSettingsForm] = useState<HospitalSettings | null>(null);
  const [weeklyHolidays, setWeeklyHolidays] = useState<number[]>([]);

  // Gallery state
  const [galleryList, setGalleryList] = useState<GalleryItem[]>([]);
  const [galTitle, setGalTitle] = useState('');
  const [galCategory, setGalCategory] = useState(GALLERY_CATEGORIES[0]);
  const [galUrl, setGalUrl] = useState('');
  const [galCaption, setGalCaption] = useState('');
  const [galHero, setGalHero] = useState(false);
  const [galCompressing, setGalCompressing] = useState(false);

  // Team state
  const [teamList, setTeamList] = useState<AdminUser[]>([]);
  const [invitesList, setInvitesList] = useState<AdminInvite[]>([]);
  const [newAdminEmail, setNewAdminEmail] = useState('');
  const [newAdminName, setNewAdminName] = useState('');
  const [newAdminRole, setNewAdminRole] = useState<'admin' | 'staff' | 'super_admin'>('admin');

  const handleError = useCallback((err: unknown, fallback: string) => {
    if (
      err instanceof Error &&
      err.message.startsWith('{') &&
      err.message.includes('operationType')
    ) {
      setFatalError(err);
      return;
    }
    setBannerMessage({
      type: 'error',
      text: err instanceof Error ? err.message : fallback,
    });
  }, []);

  const loadAllAdminData = useCallback(async () => {
    if (!adminStatus?.userEmail) return;
    try {
      const data = await fetchAdminDashboardData(adminStatus.userEmail);
      setOverview({
        ...data.overview,
        unreadNotifications: data.unreadNotifications,
      });
      setAllAppointments(data.appointments);
      setEnquiriesList(data.enquiries);
      setDepartmentsList(data.departments);
      setDoctorsList(data.doctors);
      setGalleryList(data.gallery);
      setSettingsForm(data.settings);
      setWeeklyHolidays(data.settings.weeklyHolidays || []);
      setTeamList(data.admins);
      setInvitesList(data.invites);
      setDocDeptId((prev) => prev || data.departments[0]?.id || '');
    } catch (err) {
      handleError(err, 'Failed to load dashboard data.');
    }
  }, [adminStatus?.userEmail, handleError]);

  useEffect(() => {
    if (adminStatus?.isAuthorized) {
      void loadAllAdminData();
    }
  }, [adminStatus?.isAuthorized, loadAllAdminData]);

  useEffect(() => {
    if (!rescheduleTarget || !rescheduleDate || !settingsForm) return;
    let cancelled = false;
    const doctorObj = doctorsList.find((d) => d.id === rescheduleTarget.doctorId);

    computeAvailableSlots(doctorObj, rescheduleDate, settingsForm)
      .then((res) => {
        if (!cancelled) setRescheduleSlots(res.slots || []);
      })
      .catch(() => {
        if (!cancelled) setRescheduleSlots([]);
      });

    return () => {
      cancelled = true;
    };
  }, [rescheduleTarget, rescheduleDate, doctorsList, settingsForm]);

  const appointmentsList = useMemo(() => {
    const q = apptSearch.trim().toLowerCase();
    return allAppointments.filter((a) => {
      if (apptDateFilter && a.appointmentDate !== apptDateFilter) return false;
      if (apptDeptFilter && a.departmentId !== apptDeptFilter) return false;
      if (apptDocFilter && a.doctorId !== apptDocFilter) return false;
      if (apptStatusFilter && apptStatusFilter !== 'All' && a.status !== apptStatusFilter) {
        return false;
      }
      if (q) {
        const hay = `${a.patientName} ${a.patientMobile} ${a.bookingCode}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [
    allAppointments,
    apptSearch,
    apptDateFilter,
    apptDeptFilter,
    apptDocFilter,
    apptStatusFilter,
  ]);

  if (authLoading || statusLoading) {
    return (
      <div className="min-h-screen bg-[#F3F8FC] flex items-center justify-center text-sm text-[#123B65]">
        Loading hospital administration workspace...
      </div>
    );
  }

  if (!adminStatus?.isAuthorized) {
    return <Navigate to="/admin/login" replace />;
  }

  const notify = (type: 'success' | 'error', text: string) => {
    setBannerMessage({ type, text });
    setTimeout(() => setBannerMessage(null), 5000);
  };

  // Appointment status update
  const handleAppointmentStatus = async (
    appt: AppointmentRecord,
    status: 'Confirmed' | 'Cancelled' | 'Completed'
  ) => {
    try {
      await updateAppointmentByAdmin(appt, { status });
      notify('success', `Appointment ${appt.bookingCode} marked as ${status}.`);
      await loadAllAdminData();
    } catch (err) {
      handleError(err, 'Failed to update appointment.');
    }
  };

  const handleConfirmReschedule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rescheduleTarget || !rescheduleDate || !rescheduleSlot) return;
    try {
      await updateAppointmentByAdmin(rescheduleTarget, {
        status: 'Rescheduled',
        appointmentDate: rescheduleDate,
        appointmentSlot: rescheduleSlot,
        adminNotes: rescheduleNotes,
      });
      setRescheduleTarget(null);
      notify('success', 'Appointment rescheduled in Firestore.');
      await loadAllAdminData();
    } catch (err) {
      handleError(err, 'Failed to reschedule appointment.');
    }
  };

  // Department CRUD
  const resetDeptForm = () => {
    setEditingDeptId(null);
    setDeptName('');
    setDeptIcon('Stethoscope');
    setDeptDesc('');
    setDeptConsultInfo('');
    setDeptActive(true);
  };

  const handleSaveDepartment = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await saveDepartment({
        id: editingDeptId,
        name: deptName,
        iconName: deptIcon,
        shortDescription: deptDesc,
        consultationInfo: deptConsultInfo,
        isActive: deptActive,
        displayOrder: editingDeptId
          ? departmentsList.find((d) => d.id === editingDeptId)?.displayOrder ?? 0
          : departmentsList.length + 1,
      });
      notify(
        'success',
        editingDeptId ? 'Department updated.' : 'Department published to website.'
      );
      resetDeptForm();
      await loadAllAdminData();
    } catch (err) {
      handleError(err, 'Failed to save department.');
    }
  };

  const handleQuickAddDepartment = async (preset: (typeof SUGGESTED_DEPARTMENTS)[number]) => {
    try {
      await saveDepartment({
        name: preset.name,
        iconName: preset.iconName,
        shortDescription: preset.shortDescription,
        consultationInfo: 'Outpatient consultation by appointment',
        isActive: true,
        displayOrder: departmentsList.length + 1,
      });
      notify('success', `${preset.name} confirmed and added.`);
      await loadAllAdminData();
    } catch (err) {
      handleError(err, 'Failed to add department.');
    }
  };

  const handleToggleDepartmentActive = async (dept: Department) => {
    try {
      await saveDepartment({
        id: dept.id,
        name: dept.name,
        iconName: dept.iconName,
        shortDescription: dept.shortDescription,
        consultationInfo: dept.consultationInfo,
        isActive: !dept.isActive,
        displayOrder: dept.displayOrder,
      });
      await loadAllAdminData();
    } catch (err) {
      handleError(err, 'Failed to update department status.');
    }
  };

  const handleDeleteDepartment = async (id: string) => {
    try {
      await deleteDepartment(id, doctorsList);
      notify('success', 'Department removed.');
      await loadAllAdminData();
    } catch (err) {
      handleError(err, 'Failed to delete department.');
    }
  };

  // Doctor CRUD (STRICTLY NO PHOTO)
  const resetDoctorForm = () => {
    setEditingDoctorId(null);
    setDocDeptId(departmentsList[0]?.id ?? '');
    setDocName('');
    setDocQualification('');
    setDocSpec('');
    setDocExp('');
    setDocFee('');
    setDocTimings('');
    setDocAvailability('Available');
    setDocActive(true);
    setDocSchedules(createDefaultSchedule());
  };

  const handleEditDoctor = (docItem: Doctor) => {
    setEditingDoctorId(docItem.id);
    setDocDeptId(docItem.departmentId);
    setDocName(docItem.fullName);
    setDocQualification(docItem.qualification);
    setDocSpec(docItem.specialization);
    setDocExp(docItem.experienceYears !== null ? String(docItem.experienceYears) : '');
    setDocFee(docItem.consultationFee ?? '');
    setDocTimings(docItem.consultationTimings);
    setDocAvailability(docItem.availabilityStatus);
    setDocActive(docItem.isActive !== false);
    setDocSchedules(
      docItem.schedules && docItem.schedules.length > 0
        ? docItem.schedules
        : createDefaultSchedule()
    );
  };

  const handleSaveDoctor = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const dept = departmentsList.find((d) => d.id === docDeptId);
      await saveDoctor({
        id: editingDoctorId,
        departmentId: docDeptId,
        departmentName: dept?.name || 'Department',
        fullName: docName,
        qualification: docQualification,
        specialization: docSpec,
        experienceYears: docExp,
        consultationFee: docFee,
        consultationTimings: docTimings,
        availabilityStatus: docAvailability,
        isActive: docActive,
        schedules: docSchedules,
      });
      notify(
        'success',
        editingDoctorId
          ? 'Doctor profile and schedule updated.'
          : 'Doctor profile added and schedule published.'
      );
      resetDoctorForm();
      await loadAllAdminData();
    } catch (err) {
      handleError(err, 'Failed to save doctor profile.');
    }
  };

  const handleDeleteDoctor = async (id: string) => {
    try {
      await deleteDoctor(id);
      notify('success', 'Doctor profile removed.');
      await loadAllAdminData();
    } catch (err) {
      handleError(err, 'Failed to remove doctor profile.');
    }
  };

  const toggleDoctorScheduleDay = (dayNum: number) => {
    setDocSchedules((prev) => {
      const exists = prev.find((s) => s.dayOfWeek === dayNum);
      if (exists) {
        return prev.filter((s) => s.dayOfWeek !== dayNum);
      }
      return [
        ...prev,
        {
          dayOfWeek: dayNum,
          startTime: '09:00',
          endTime: '13:00',
          slotDurationMinutes: 30,
          isAvailable: true,
        },
      ];
    });
  };

  const updateScheduleField = (
    dayNum: number,
    field: 'startTime' | 'endTime' | 'slotDurationMinutes',
    value: string | number
  ) => {
    setDocSchedules((prev) =>
      prev.map((s) => (s.dayOfWeek === dayNum ? { ...s, [field]: value } : s))
    );
  };

  // Hospital Settings Save
  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!settingsForm) return;
    try {
      const updatedSettings: HospitalSettings = {
        ...settingsForm,
        weeklyHolidays,
      };
      await saveHospitalSettings(updatedSettings);
      setSettingsForm(updatedSettings);
      notify('success', 'Hospital settings saved to Firestore. Public website updated.');
    } catch (err) {
      handleError(err, 'Failed to save hospital settings.');
    }
  };

  // Gallery File Reader & Compression
  const handleGalleryFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setGalCompressing(true);
    try {
      const compressed = await compressGalleryImageFile(file);
      setGalUrl(compressed);
    } catch (err) {
      handleError(err, 'Could not process image file.');
    } finally {
      setGalCompressing(false);
    }
  };

  const handleAddGalleryItem = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await addGalleryItem(
        {
          title: galTitle,
          category: galCategory,
          imageUrl: galUrl,
          caption: galCaption,
          isHero: galHero,
        },
        galleryList,
        settingsForm
      );
      setGalTitle('');
      setGalUrl('');
      setGalCaption('');
      setGalHero(false);
      notify('success', 'Photograph added to hospital gallery.');
      await loadAllAdminData();
    } catch (err) {
      handleError(err, 'Failed to add gallery photograph.');
    }
  };

  const handleSetHeroImage = async (item: GalleryItem) => {
    try {
      await setHeroGalleryImage(item, galleryList, settingsForm);
      notify('success', 'Homepage hero photograph updated.');
      await loadAllAdminData();
    } catch (err) {
      handleError(err, 'Failed to update hero photograph.');
    }
  };

  const handleDeleteGallery = async (itemId: string) => {
    try {
      await deleteGalleryItem(itemId);
      notify('success', 'Gallery photograph removed.');
      await loadAllAdminData();
    } catch (err) {
      handleError(err, 'Failed to remove gallery photograph.');
    }
  };

  // Mark notifications read
  const handleMarkAllRead = async () => {
    if (!overview?.unreadNotifications) return;
    try {
      await markAllNotificationsRead(overview.unreadNotifications);
      await loadAllAdminData();
    } catch (err) {
      handleError(err, 'Failed to mark alerts as read.');
    }
  };

  const handleMarkEnquiryReviewed = async (enquiryId: string) => {
    try {
      await markEnquiryReviewed(enquiryId);
      await loadAllAdminData();
    } catch (err) {
      handleError(err, 'Failed to update enquiry status.');
    }
  };

  // Team management
  const handleAddAdminTeam = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await createAdminInvite({
        email: newAdminEmail,
        name: newAdminName,
        role: newAdminRole,
      });
      setNewAdminEmail('');
      setNewAdminName('');
      notify('success', 'Administrator invited. They can sign in with their Google account.');
      await loadAllAdminData();
    } catch (err) {
      handleError(err, 'Failed to authorize administrator email.');
    }
  };

  const handleToggleAdminActive = async (adminItem: AdminUser) => {
    try {
      await toggleAdminUserActive(adminItem);
      await loadAllAdminData();
    } catch (err) {
      handleError(err, 'Failed to update administrator status.');
    }
  };

  const handleToggleInviteActive = async (invite: AdminInvite) => {
    try {
      await toggleAdminInviteActive(invite);
      await loadAllAdminData();
    } catch (err) {
      handleError(err, 'Failed to update invitation status.');
    }
  };

  const navItems: Array<{ id: AdminTab; label: string; icon: typeof LayoutDashboard }> = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'appointments', label: 'Appointments', icon: Calendar },
    { id: 'doctors', label: 'Doctors & Schedules', icon: Stethoscope },
    { id: 'departments', label: 'Departments', icon: Building2 },
    { id: 'settings', label: 'Hospital Settings', icon: Settings },
    { id: 'gallery', label: 'Hospital Gallery', icon: ImageIcon },
  ];
  if (adminStatus.admin?.role === 'super_admin') {
    navItems.push({ id: 'team', label: 'Admin Access', icon: Shield });
  }

  const maxTrend = Math.max(1, ...(overview?.trend.map((t) => t.count) || [1]));
  const unreadEnquiries = enquiriesList.filter((e) => e.status === 'unread');

  return (
    <div className="min-h-screen bg-[#F3F8FC] flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex w-64 flex-col bg-[#123B65] text-white shrink-0">
        <div className="p-5 border-b border-white/10">
          <p className="font-display font-bold text-base tracking-tight">Sidhvin Hospital</p>
          <p className="text-xs text-white/70 mt-0.5">Administration Console</p>
        </div>

        <nav className="flex-1 p-3 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#16A6A1] text-white'
                    : 'text-white/80 hover:bg-white/10 hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-white/10 space-y-2 text-xs">
          <p className="font-semibold text-white truncate">{adminStatus.admin?.name}</p>
          <p className="text-white/70 truncate">{adminStatus.admin?.email}</p>
          <Link
            to="/"
            target="_blank"
            className="inline-flex items-center gap-1.5 text-[#5EEAD4] hover:underline pt-1"
          >
            View Public Website <ExternalLink className="w-3 h-3" />
          </Link>
        </div>
      </aside>

      {/* Mobile Sidebar Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="w-64 bg-[#123B65] text-white flex flex-col p-4">
            <div className="flex items-center justify-between pb-4 border-b border-white/10">
              <span className="font-display font-bold text-base">Sidhvin Admin</span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="p-1.5 rounded-lg hover:bg-white/10"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 py-4 space-y-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium ${
                      activeTab === item.id ? 'bg-[#16A6A1] text-white' : 'text-white/80'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
          </div>
          <div className="flex-1 bg-black/40" onClick={() => setMobileMenuOpen(false)} />
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Header */}
        <header className="h-16 bg-white border-b border-[#123B65]/10 px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 rounded-lg border border-[#123B65]/15 text-[#123B65]"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="text-sm text-[#172B42]/70 truncate">
              <span>Admin</span>
              <span className="mx-2">/</span>
              <span className="font-semibold text-[#123B65] capitalize">
                {navItems.find((n) => n.id === activeTab)?.label}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <Link
              to="/"
              className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#123B65]/15 text-xs font-medium text-[#123B65] hover:bg-[#F3F8FC]"
            >
              Public Site
            </Link>
            <button
              type="button"
              onClick={async () => {
                await logout();
                navigate('/admin/login');
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#123B65] hover:bg-[#0E2F52] text-white text-xs font-semibold cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              Logout
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto space-y-6">
          {bannerMessage && (
            <div
              className={`p-3.5 rounded-xl border text-sm flex items-center justify-between gap-3 ${
                bannerMessage.type === 'success'
                  ? 'bg-white border-[#16A6A1]/40 text-[#123B65]'
                  : 'bg-red-50 border-red-200 text-red-800'
              }`}
            >
              <div className="flex items-center gap-2">
                {bannerMessage.type === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 text-[#16A6A1] shrink-0" />
                ) : (
                  <AlertCircle className="w-4 h-4 shrink-0" />
                )}
                <span>{bannerMessage.text}</span>
              </div>
              <button
                type="button"
                onClick={() => setBannerMessage(null)}
                className="text-xs underline cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          )}

          {/* OVERVIEW TAB */}
          {activeTab === 'overview' && overview && (
            <div className="space-y-6">
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
                {[
                  { label: 'Total Appointments', val: overview.summary.total },
                  { label: 'Today (IST)', val: overview.summary.today },
                  { label: 'Pending', val: overview.summary.pending },
                  { label: 'Confirmed', val: overview.summary.confirmed },
                  { label: 'Completed', val: overview.summary.completed },
                  { label: 'Cancelled', val: overview.summary.cancelled },
                ].map((kpi) => (
                  <div
                    key={kpi.label}
                    className="bg-white rounded-xl border border-[#123B65]/10 p-4"
                  >
                    <p className="text-xs text-[#172B42]/70">{kpi.label}</p>
                    <p className="font-display font-bold text-2xl text-[#123B65] mt-1 tabular-nums">
                      {kpi.val}
                    </p>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                {/* 7-day trend chart */}
                <div className="lg:col-span-7 bg-white rounded-xl border border-[#123B65]/10 p-6">
                  <h2 className="font-display font-bold text-base text-[#123B65]">
                    7-Day Appointment Window (Asia/Kolkata)
                  </h2>
                  <p className="text-xs text-[#172B42]/65 mt-0.5">
                    Daily scheduled visits centered on today ({overview.todayDate})
                  </p>
                  <div className="mt-6 grid grid-cols-7 gap-3 items-end h-44 pt-4 border-b border-[#123B65]/10">
                    {overview.trend.map((pt) => {
                      const heightPct = Math.max(8, Math.round((pt.count / maxTrend) * 100));
                      const isToday = pt.date === overview.todayDate;
                      return (
                        <div key={pt.date} className="flex flex-col items-center h-full justify-end">
                          <span className="text-xs font-semibold text-[#123B65] tabular-nums mb-1">
                            {pt.count}
                          </span>
                          <div
                            className={`w-full max-w-[36px] rounded-t-md transition-all ${
                              isToday ? 'bg-[#16A6A1]' : 'bg-[#123B65]/80'
                            }`}
                            style={{ height: `${heightPct}%` }}
                          />
                          <span className="text-[11px] text-[#172B42]/70 mt-2 tabular-nums">
                            {pt.date.slice(5)}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Department breakdown + Firestore database status */}
                <div className="lg:col-span-5 space-y-6">
                  <div className="bg-white rounded-xl border border-[#123B65]/10 p-6">
                    <h2 className="font-display font-bold text-base text-[#123B65]">
                      Appointments by Department
                    </h2>
                    {overview.departmentBreakdown.length === 0 ? (
                      <p className="text-xs text-[#172B42]/70 mt-3">
                        No departments configured yet. Add departments under the Departments tab.
                      </p>
                    ) : (
                      <div className="mt-4 space-y-3">
                        {overview.departmentBreakdown.map((dept) => (
                          <div key={dept.id} className="flex items-center justify-between text-xs">
                            <span className="font-medium text-[#172B42]">{dept.name}</span>
                            <span className="font-mono font-semibold text-[#123B65] tabular-nums">
                              {dept.count}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="bg-white rounded-xl border border-[#123B65]/10 p-6 space-y-2.5 text-xs">
                    <h2 className="font-display font-bold text-sm text-[#123B65]">
                      Hospital Portal Storage
                    </h2>
                    <div className="flex items-center justify-between">
                      <span>Cloud Firestore Sync</span>
                      <span className="font-semibold text-[#16A6A1]">Connected</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span>Admin Dashboard Alerts</span>
                      <span className="font-semibold text-[#16A6A1]">Active</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span>Double-Booking Slot Locks</span>
                      <span className="font-semibold text-[#16A6A1]">Enforced</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Unread Notifications & Enquiries */}
              <div className="bg-white rounded-xl border border-[#123B65]/10 p-6 space-y-4">
                <div className="flex items-center justify-between gap-4">
                  <div className="flex items-center gap-2">
                    <Bell className="w-4 h-4 text-[#16A6A1]" />
                    <h2 className="font-display font-bold text-base text-[#123B65]">
                      Unread Alerts ({overview.unreadNotifications.length})
                    </h2>
                  </div>
                  {overview.unreadNotifications.length > 0 && (
                    <button
                      type="button"
                      onClick={handleMarkAllRead}
                      className="text-xs font-semibold text-[#16A6A1] hover:text-[#123B65] cursor-pointer"
                    >
                      Mark all read
                    </button>
                  )}
                </div>

                {overview.unreadNotifications.length === 0 ? (
                  <p className="text-xs text-[#172B42]/70">
                    All appointment alerts have been reviewed.
                  </p>
                ) : (
                  <div className="divide-y divide-[#123B65]/10">
                    {overview.unreadNotifications.map((n) => (
                      <div key={n.id} className="py-3 text-xs space-y-1">
                        <p className="font-semibold text-[#123B65]">{n.title}</p>
                        <p className="text-[#172B42]/80 whitespace-pre-line">{n.message}</p>
                      </div>
                    ))}
                  </div>
                )}

                {unreadEnquiries.length > 0 && (
                  <div className="pt-4 border-t border-[#123B65]/10 space-y-3">
                    <h3 className="font-display font-bold text-sm text-[#123B65]">
                      Unread Patient Contact Enquiries ({unreadEnquiries.length})
                    </h3>
                    <div className="divide-y divide-[#123B65]/10">
                      {unreadEnquiries.map((enq) => (
                        <div
                          key={enq.id}
                          className="py-3 flex items-start justify-between gap-4 text-xs"
                        >
                          <div className="space-y-1">
                            <p className="font-semibold text-[#123B65]">
                              {enq.name} &middot; {enq.mobile}
                              {enq.email ? ` · ${enq.email}` : ''}
                            </p>
                            <p className="text-[#172B42]/80 whitespace-pre-line">{enq.message}</p>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleMarkEnquiryReviewed(enq.id)}
                            className="px-2.5 py-1 rounded border border-[#123B65]/20 text-[#123B65] font-semibold hover:bg-[#F3F8FC] shrink-0 cursor-pointer"
                          >
                            Mark Reviewed
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* APPOINTMENTS TAB */}
          {activeTab === 'appointments' && (
            <div className="space-y-5">
              <div className="bg-white rounded-xl border border-[#123B65]/10 p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                <div className="relative">
                  <Search className="w-4 h-4 text-[#172B42]/50 absolute left-3 top-2.5" />
                  <input
                    type="text"
                    placeholder="Search patient, mobile, ID..."
                    value={apptSearch}
                    onChange={(e) => setApptSearch(e.target.value)}
                    className="w-full pl-9 pr-3 py-2 rounded-lg border border-[#123B65]/20 text-xs focus:outline-none focus:ring-2 focus:ring-[#16A6A1]"
                  />
                </div>
                <input
                  type="date"
                  value={apptDateFilter}
                  onChange={(e) => setApptDateFilter(e.target.value)}
                  className="px-3 py-2 rounded-lg border border-[#123B65]/20 text-xs tabular-nums"
                />
                <select
                  value={apptDeptFilter}
                  onChange={(e) => setApptDeptFilter(e.target.value)}
                  className="px-3 py-2 rounded-lg border border-[#123B65]/20 text-xs bg-white"
                >
                  <option value="">All Departments</option>
                  {departmentsList.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </select>
                <select
                  value={apptDocFilter}
                  onChange={(e) => setApptDocFilter(e.target.value)}
                  className="px-3 py-2 rounded-lg border border-[#123B65]/20 text-xs bg-white"
                >
                  <option value="">All Doctors</option>
                  {doctorsList.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.fullName}
                    </option>
                  ))}
                </select>
                <select
                  value={apptStatusFilter}
                  onChange={(e) => setApptStatusFilter(e.target.value)}
                  className="px-3 py-2 rounded-lg border border-[#123B65]/20 text-xs bg-white"
                >
                  {['All', 'Pending', 'Confirmed', 'Rescheduled', 'Completed', 'Cancelled'].map(
                    (s) => (
                      <option key={s} value={s}>
                        Status: {s}
                      </option>
                    )
                  )}
                </select>
              </div>

              <div className="bg-white rounded-xl border border-[#123B65]/10 overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-[#123B65]/10 bg-[#F3F8FC] text-[#123B65]">
                      <th className="py-3 px-4 font-semibold">Booking ID</th>
                      <th className="py-3 px-4 font-semibold">Patient</th>
                      <th className="py-3 px-4 font-semibold">Department / Doctor</th>
                      <th className="py-3 px-4 font-semibold">Date &amp; Slot (IST)</th>
                      <th className="py-3 px-4 font-semibold">Status</th>
                      <th className="py-3 px-4 font-semibold text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#123B65]/10">
                    {appointmentsList.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="py-10 text-center text-[#172B42]/65">
                          No appointments match the current filters.
                        </td>
                      </tr>
                    ) : (
                      appointmentsList.map((appt) => (
                        <tr key={appt.id} className="hover:bg-[#F3F8FC]/60">
                          <td className="py-3 px-4 font-mono font-semibold text-[#123B65] whitespace-nowrap">
                            {appt.bookingCode}
                          </td>
                          <td className="py-3 px-4">
                            <p className="font-semibold text-[#172B42]">{appt.patientName}</p>
                            <p className="text-[#172B42]/70 tabular-nums">{appt.patientMobile}</p>
                            {appt.additionalMessage && (
                              <p className="text-[11px] text-[#172B42]/65 mt-0.5 max-w-xs truncate">
                                {appt.additionalMessage}
                              </p>
                            )}
                          </td>
                          <td className="py-3 px-4">
                            <p className="font-medium text-[#123B65]">{appt.doctorName}</p>
                            <p className="text-[#172B42]/70">{appt.departmentName}</p>
                          </td>
                          <td className="py-3 px-4 tabular-nums whitespace-nowrap">
                            <p className="font-medium">{appt.appointmentDate}</p>
                            <p className="text-[#172B42]/70">{appt.appointmentSlotLabel}</p>
                          </td>
                          <td className="py-3 px-4 font-semibold whitespace-nowrap">
                            <span
                              className={
                                appt.status === 'Confirmed'
                                  ? 'text-[#16A6A1]'
                                  : appt.status === 'Pending'
                                  ? 'text-amber-700'
                                  : appt.status === 'Cancelled'
                                  ? 'text-red-700'
                                  : 'text-[#123B65]'
                              }
                            >
                              {appt.status}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-right whitespace-nowrap space-x-1.5">
                            {appt.status === 'Pending' && (
                              <button
                                type="button"
                                onClick={() => handleAppointmentStatus(appt, 'Confirmed')}
                                className="px-2.5 py-1 rounded bg-[#16A6A1] text-white font-semibold hover:bg-[#128985] cursor-pointer"
                              >
                                Confirm
                              </button>
                            )}
                            {appt.status !== 'Completed' && appt.status !== 'Cancelled' && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setRescheduleTarget(appt);
                                    setRescheduleDate(appt.appointmentDate);
                                    setRescheduleSlot(appt.appointmentSlot);
                                    setRescheduleNotes(appt.adminNotes || '');
                                  }}
                                  className="px-2.5 py-1 rounded border border-[#123B65]/25 text-[#123B65] font-semibold hover:bg-[#F3F8FC] cursor-pointer"
                                >
                                  Reschedule
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleAppointmentStatus(appt, 'Completed')}
                                  className="px-2.5 py-1 rounded bg-[#123B65] text-white font-semibold hover:bg-[#0E2F52] cursor-pointer"
                                >
                                  Complete
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleAppointmentStatus(appt, 'Cancelled')}
                                  className="px-2.5 py-1 rounded border border-red-200 text-red-700 font-semibold hover:bg-red-50 cursor-pointer"
                                >
                                  Cancel
                                </button>
                              </>
                            )}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* DOCTORS TAB (NO DOCTOR PHOTOGRAPHS ALLOWED) */}
          {activeTab === 'doctors' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <form
                onSubmit={handleSaveDoctor}
                className="lg:col-span-5 bg-white rounded-xl border border-[#123B65]/10 p-6 space-y-4"
              >
                <div className="flex items-center justify-between">
                  <h2 className="font-display font-bold text-base text-[#123B65]">
                    {editingDoctorId ? 'Edit Doctor Profile' : 'Add Confirmed Doctor'}
                  </h2>
                  {editingDoctorId && (
                    <button
                      type="button"
                      onClick={resetDoctorForm}
                      className="text-xs text-[#16A6A1] hover:underline cursor-pointer"
                    >
                      Cancel Edit
                    </button>
                  )}
                </div>

                {departmentsList.length === 0 ? (
                  <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-3">
                    Create at least one active medical department before adding doctors.
                  </p>
                ) : (
                  <>
                    <div>
                      <label className="block text-xs font-semibold text-[#172B42] mb-1">
                        Department *
                      </label>
                      <select
                        required
                        value={docDeptId}
                        onChange={(e) => setDocDeptId(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg border border-[#123B65]/20 text-sm bg-white"
                      >
                        <option value="">Select department</option>
                        {departmentsList.map((d) => (
                          <option key={d.id} value={d.id}>
                            {d.name}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-[#172B42] mb-1">
                        Doctor Full Name *
                      </label>
                      <input
                        type="text"
                        required
                        value={docName}
                        onChange={(e) => setDocName(e.target.value)}
                        placeholder="Dr. ..."
                        className="w-full px-3 py-2 rounded-lg border border-[#123B65]/20 text-sm"
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-[#172B42] mb-1">
                          Qualification *
                        </label>
                        <input
                          type="text"
                          required
                          value={docQualification}
                          onChange={(e) => setDocQualification(e.target.value)}
                          placeholder="MBBS, MD"
                          className="w-full px-3 py-2 rounded-lg border border-[#123B65]/20 text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-[#172B42] mb-1">
                          Specialization *
                        </label>
                        <input
                          type="text"
                          required
                          value={docSpec}
                          onChange={(e) => setDocSpec(e.target.value)}
                          placeholder="General Physician"
                          className="w-full px-3 py-2 rounded-lg border border-[#123B65]/20 text-sm"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-[#172B42] mb-1">
                          Experience (Years)
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={70}
                          value={docExp}
                          onChange={(e) => setDocExp(e.target.value)}
                          placeholder="Optional"
                          className="w-full px-3 py-2 rounded-lg border border-[#123B65]/20 text-sm tabular-nums"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-[#172B42] mb-1">
                          Consultation Fee
                        </label>
                        <input
                          type="text"
                          value={docFee}
                          onChange={(e) => setDocFee(e.target.value)}
                          placeholder="e.g. ₹400 (Optional)"
                          className="w-full px-3 py-2 rounded-lg border border-[#123B65]/20 text-sm"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-[#172B42] mb-1">
                          Timings Display Text
                        </label>
                        <input
                          type="text"
                          value={docTimings}
                          onChange={(e) => setDocTimings(e.target.value)}
                          placeholder="Mon–Sat, 9 AM – 1 PM"
                          className="w-full px-3 py-2 rounded-lg border border-[#123B65]/20 text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-[#172B42] mb-1">
                          Availability Status
                        </label>
                        <select
                          value={docAvailability}
                          onChange={(e) => setDocAvailability(e.target.value)}
                          className="w-full px-3 py-2 rounded-lg border border-[#123B65]/20 text-sm bg-white"
                        >
                          <option value="Available">Available</option>
                          <option value="By Appointment">By Appointment</option>
                          <option value="On Leave">On Leave</option>
                          <option value="Unavailable">Unavailable</option>
                        </select>
                      </div>
                    </div>

                    {/* Weekly Schedule Matrix */}
                    <div className="pt-2 border-t border-[#123B65]/10">
                      <p className="text-xs font-semibold text-[#123B65] mb-2">
                        Weekly Consultation Slots (Asia/Kolkata)
                      </p>
                      <div className="space-y-2">
                        {WEEKDAYS.map(({ day, label }) => {
                          const entry = docSchedules.find((s) => s.dayOfWeek === day);
                          return (
                            <div
                              key={day}
                              className="flex flex-wrap items-center gap-2 text-xs bg-[#F3F8FC] p-2 rounded-lg"
                            >
                              <label className="inline-flex items-center gap-1.5 w-14 font-semibold cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={Boolean(entry)}
                                  onChange={() => toggleDoctorScheduleDay(day)}
                                />
                                {label}
                              </label>
                              {entry ? (
                                <>
                                  <input
                                    type="time"
                                    value={entry.startTime}
                                    onChange={(e) =>
                                      updateScheduleField(day, 'startTime', e.target.value)
                                    }
                                    className="px-2 py-1 rounded border border-[#123B65]/20 bg-white tabular-nums"
                                  />
                                  <span>to</span>
                                  <input
                                    type="time"
                                    value={entry.endTime}
                                    onChange={(e) =>
                                      updateScheduleField(day, 'endTime', e.target.value)
                                    }
                                    className="px-2 py-1 rounded border border-[#123B65]/20 bg-white tabular-nums"
                                  />
                                  <select
                                    value={entry.slotDurationMinutes}
                                    onChange={(e) =>
                                      updateScheduleField(
                                        day,
                                        'slotDurationMinutes',
                                        Number(e.target.value)
                                      )
                                    }
                                    className="px-2 py-1 rounded border border-[#123B65]/20 bg-white"
                                  >
                                    <option value={15}>15m</option>
                                    <option value={20}>20m</option>
                                    <option value={30}>30m</option>
                                    <option value={45}>45m</option>
                                    <option value={60}>60m</option>
                                  </select>
                                </>
                              ) : (
                                <span className="text-[#172B42]/50">Off</span>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    <button
                      type="submit"
                      className="w-full py-2.5 px-4 rounded-lg bg-[#123B65] hover:bg-[#0E2F52] text-white text-sm font-semibold cursor-pointer"
                    >
                      {editingDoctorId ? 'Update Doctor Profile' : 'Add Doctor Profile'}
                    </button>
                  </>
                )}
              </form>

              <div className="lg:col-span-7 space-y-3">
                {doctorsList.length === 0 ? (
                  <div className="bg-white rounded-xl border border-[#123B65]/10 p-8 text-center text-sm text-[#172B42]/75">
                    No doctors added yet. Use the form to add verified doctors and consultation schedules.
                  </div>
                ) : (
                  doctorsList.map((docItem) => (
                    <div
                      key={docItem.id}
                      className="bg-white rounded-xl border border-[#123B65]/10 p-5 flex items-start justify-between gap-4"
                    >
                      <div>
                        <p className="text-xs text-[#16A6A1] font-semibold">
                          {docItem.departmentName} &middot; {docItem.availabilityStatus}
                        </p>
                        <h3 className="font-display font-bold text-base text-[#123B65] mt-0.5">
                          {docItem.fullName}
                        </h3>
                        <p className="text-xs text-[#172B42]/80 mt-0.5">
                          {docItem.qualification} &middot; {docItem.specialization}
                        </p>
                        <p className="text-xs text-[#172B42]/65 mt-1">
                          {docItem.consultationTimings ||
                            `${docItem.schedules.length} active schedule day(s)`}
                          {docItem.consultationFee ? ` · Fee: ${docItem.consultationFee}` : ''}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleEditDoctor(docItem)}
                          className="p-2 rounded-lg border border-[#123B65]/15 text-[#123B65] hover:bg-[#F3F8FC] cursor-pointer"
                          aria-label="Edit doctor"
                        >
                          <Edit3 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteDoctor(docItem.id)}
                          className="p-2 rounded-lg border border-red-200 text-red-700 hover:bg-red-50 cursor-pointer"
                          aria-label="Delete doctor"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* DEPARTMENTS TAB */}
          {activeTab === 'departments' && (
            <div className="space-y-6">
              {/* Suggested Departments Quick-Confirm Bar */}
              <div className="bg-white rounded-xl border border-[#123B65]/10 p-5">
                <h2 className="font-display font-bold text-sm text-[#123B65]">
                  Quick-Confirm Suggested Hospital Departments
                </h2>
                <p className="text-xs text-[#172B42]/70 mt-1">
                  Click any suggested department below to confirm and publish it immediately, or create a custom department.
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {SUGGESTED_DEPARTMENTS.map((preset) => {
                    const alreadyAdded = departmentsList.some(
                      (d) => d.name.toLowerCase() === preset.name.toLowerCase()
                    );
                    return (
                      <button
                        key={preset.name}
                        type="button"
                        disabled={alreadyAdded}
                        onClick={() => handleQuickAddDepartment(preset)}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                          alreadyAdded
                            ? 'bg-slate-50 border-slate-200 text-slate-400 cursor-not-allowed'
                            : 'bg-[#F3F8FC] border-[#123B65]/15 text-[#123B65] hover:border-[#16A6A1] cursor-pointer'
                        }`}
                      >
                        {alreadyAdded ? (
                          <Check className="w-3.5 h-3.5 text-[#16A6A1]" />
                        ) : (
                          <Plus className="w-3.5 h-3.5" />
                        )}
                        {preset.name}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                <form
                  onSubmit={handleSaveDepartment}
                  className="lg:col-span-5 bg-white rounded-xl border border-[#123B65]/10 p-6 space-y-4"
                >
                  <div className="flex items-center justify-between">
                    <h2 className="font-display font-bold text-base text-[#123B65]">
                      {editingDeptId ? 'Edit Department' : 'Add Medical Department'}
                    </h2>
                    {editingDeptId && (
                      <button
                        type="button"
                        onClick={resetDeptForm}
                        className="text-xs text-[#16A6A1] hover:underline cursor-pointer"
                      >
                        Cancel
                      </button>
                    )}
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#172B42] mb-1">
                      Department Name *
                    </label>
                    <input
                      type="text"
                      required
                      value={deptName}
                      onChange={(e) => setDeptName(e.target.value)}
                      placeholder="e.g. General Medicine"
                      className="w-full px-3 py-2 rounded-lg border border-[#123B65]/20 text-sm"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#172B42] mb-1">
                      Medical Icon
                    </label>
                    <div className="grid grid-cols-6 gap-2">
                      {MEDICAL_ICON_OPTIONS.map((icon) => (
                        <button
                          key={icon}
                          type="button"
                          onClick={() => setDeptIcon(icon)}
                          className={`p-2 rounded-lg border flex items-center justify-center cursor-pointer ${
                            deptIcon === icon
                              ? 'border-[#16A6A1] bg-[#F3F8FC] text-[#123B65]'
                              : 'border-[#123B65]/15 text-[#172B42]/70'
                          }`}
                          title={icon}
                        >
                          <MedicalIcon name={icon} className="w-4 h-4" />
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#172B42] mb-1">
                      Short Description
                    </label>
                    <textarea
                      rows={3}
                      value={deptDesc}
                      onChange={(e) => setDeptDesc(e.target.value)}
                      placeholder="Clinical services provided by this department"
                      className="w-full px-3 py-2 rounded-lg border border-[#123B65]/20 text-sm"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-[#172B42] mb-1">
                      Consultation Information
                    </label>
                    <input
                      type="text"
                      value={deptConsultInfo}
                      onChange={(e) => setDeptConsultInfo(e.target.value)}
                      placeholder="e.g. Outpatient consultations Mon–Sat"
                      className="w-full px-3 py-2 rounded-lg border border-[#123B65]/20 text-sm"
                    />
                  </div>

                  <label className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer">
                    <input
                      type="checkbox"
                      checked={deptActive}
                      onChange={(e) => setDeptActive(e.target.checked)}
                    />
                    Active on public website
                  </label>

                  <button
                    type="submit"
                    className="w-full py-2.5 px-4 rounded-lg bg-[#123B65] hover:bg-[#0E2F52] text-white text-sm font-semibold cursor-pointer"
                  >
                    {editingDeptId ? 'Save Department' : 'Publish Department'}
                  </button>
                </form>

                <div className="lg:col-span-7 space-y-3">
                  {departmentsList.length === 0 ? (
                    <div className="bg-white rounded-xl border border-[#123B65]/10 p-8 text-center text-sm text-[#172B42]/75">
                      No medical departments published yet.
                    </div>
                  ) : (
                    departmentsList.map((dept) => (
                      <div
                        key={dept.id}
                        className="bg-white rounded-xl border border-[#123B65]/10 p-5 flex items-start justify-between gap-4"
                      >
                        <div className="flex items-start gap-3">
                          <div className="w-10 h-10 rounded-lg bg-[#123B65]/8 text-[#123B65] flex items-center justify-center shrink-0">
                            <MedicalIcon name={dept.iconName} className="w-5 h-5" />
                          </div>
                          <div>
                            <div className="flex items-center gap-2">
                              <h3 className="font-display font-bold text-base text-[#123B65]">
                                {dept.name}
                              </h3>
                              <span
                                className={`text-xs font-semibold ${
                                  dept.isActive ? 'text-[#16A6A1]' : 'text-slate-500'
                                }`}
                              >
                                {dept.isActive ? 'Active' : 'Inactive'}
                              </span>
                            </div>
                            <p className="text-xs text-[#172B42]/75 mt-1">
                              {dept.shortDescription}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleToggleDepartmentActive(dept)}
                            className="px-2.5 py-1.5 rounded-lg border border-[#123B65]/15 text-xs font-medium text-[#123B65] hover:bg-[#F3F8FC] cursor-pointer"
                          >
                            {dept.isActive ? 'Deactivate' : 'Activate'}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingDeptId(dept.id);
                              setDeptName(dept.name);
                              setDeptIcon(dept.iconName);
                              setDeptDesc(dept.shortDescription);
                              setDeptConsultInfo(dept.consultationInfo);
                              setDeptActive(dept.isActive);
                            }}
                            className="p-2 rounded-lg border border-[#123B65]/15 text-[#123B65] hover:bg-[#F3F8FC] cursor-pointer"
                            aria-label="Edit department"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteDepartment(dept.id)}
                            className="p-2 rounded-lg border border-red-200 text-red-700 hover:bg-red-50 cursor-pointer"
                            aria-label="Delete department"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}

          {/* HOSPITAL SETTINGS TAB */}
          {activeTab === 'settings' && settingsForm && (
            <form
              onSubmit={handleSaveSettings}
              className="bg-white rounded-xl border border-[#123B65]/10 p-6 sm:p-8 space-y-6"
            >
              <h2 className="font-display font-bold text-lg text-[#123B65]">
                Hospital Contact, Hours &amp; About Us Content
              </h2>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#172B42] mb-1">
                    Hospital Name
                  </label>
                  <input
                    type="text"
                    required
                    value={settingsForm.hospitalName}
                    onChange={(e) =>
                      setSettingsForm({ ...settingsForm, hospitalName: e.target.value })
                    }
                    className="w-full px-3.5 py-2.5 rounded-lg border border-[#123B65]/20 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#172B42] mb-1">
                    Alternative / Legacy Name
                  </label>
                  <input
                    type="text"
                    value={settingsForm.alternativeName}
                    onChange={(e) =>
                      setSettingsForm({ ...settingsForm, alternativeName: e.target.value })
                    }
                    className="w-full px-3.5 py-2.5 rounded-lg border border-[#123B65]/20 text-sm"
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="block text-xs font-semibold text-[#172B42] mb-1">
                    Address
                  </label>
                  <input
                    type="text"
                    required
                    value={settingsForm.address}
                    onChange={(e) =>
                      setSettingsForm({ ...settingsForm, address: e.target.value })
                    }
                    className="w-full px-3.5 py-2.5 rounded-lg border border-[#123B65]/20 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#172B42] mb-1">
                    Hospital Reception Phone (Shown on Call Buttons)
                  </label>
                  <input
                    type="tel"
                    value={settingsForm.phone}
                    onChange={(e) =>
                      setSettingsForm({ ...settingsForm, phone: e.target.value })
                    }
                    placeholder="Enter verified hospital phone number"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-[#123B65]/20 text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#172B42] mb-1">
                    Verified WhatsApp Number
                  </label>
                  <input
                    type="tel"
                    value={settingsForm.whatsappNumber}
                    onChange={(e) =>
                      setSettingsForm({ ...settingsForm, whatsappNumber: e.target.value })
                    }
                    placeholder="e.g. 9198XXXXXXXX"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-[#123B65]/20 text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#172B42] mb-1">
                    Emergency Contact Number
                  </label>
                  <input
                    type="tel"
                    value={settingsForm.emergencyPhone}
                    onChange={(e) =>
                      setSettingsForm({ ...settingsForm, emergencyPhone: e.target.value })
                    }
                    placeholder="Verified emergency desk number"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-[#123B65]/20 text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#172B42] mb-1">
                    Operating Hours Label
                  </label>
                  <input
                    type="text"
                    value={settingsForm.operatingHours}
                    onChange={(e) =>
                      setSettingsForm({ ...settingsForm, operatingHours: e.target.value })
                    }
                    className="w-full px-3.5 py-2.5 rounded-lg border border-[#123B65]/20 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#172B42] mb-1">
                    Default Appointment Slot Duration (Minutes)
                  </label>
                  <select
                    value={settingsForm.slotDurationMinutes}
                    onChange={(e) =>
                      setSettingsForm({
                        ...settingsForm,
                        slotDurationMinutes: Number(e.target.value),
                      })
                    }
                    className="w-full px-3.5 py-2.5 rounded-lg border border-[#123B65]/20 text-sm bg-white"
                  >
                    <option value={15}>15 Minutes</option>
                    <option value={20}>20 Minutes</option>
                    <option value={30}>30 Minutes</option>
                    <option value={45}>45 Minutes</option>
                    <option value={60}>60 Minutes</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#172B42] mb-1">
                    Weekly Outpatient Holidays (24/7 Emergency stays open)
                  </label>
                  <div className="flex flex-wrap gap-2 pt-1.5">
                    {WEEKDAYS.map(({ day, label }) => (
                      <label
                        key={day}
                        className="inline-flex items-center gap-1.5 text-xs bg-[#F3F8FC] px-2.5 py-1.5 rounded-lg cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={weeklyHolidays.includes(day)}
                          onChange={() =>
                            setWeeklyHolidays((prev) =>
                              prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day]
                            )
                          }
                        />
                        {label}
                      </label>
                    ))}
                  </div>
                </div>
              </div>

              <div className="pt-4 border-t border-[#123B65]/10 space-y-4">
                <h3 className="font-display font-bold text-sm text-[#123B65]">
                  Appointment Policy &amp; Editable About Us Content
                </h3>
                {[
                  ['appointmentPolicy', 'Appointment Policy'],
                  ['aboutIntro', 'Hospital Introduction'],
                  ['aboutHistory', 'Hospital History'],
                  ['mission', 'Mission Statement'],
                  ['vision', 'Vision Statement'],
                  ['carePhilosophy', 'Patient Care Philosophy'],
                  ['medicalExpertise', 'Medical Expertise'],
                  ['infrastructure', 'Hospital Infrastructure'],
                ].map(([key, label]) => (
                  <div key={key}>
                    <label className="block text-xs font-semibold text-[#172B42] mb-1">
                      {label}
                    </label>
                    <textarea
                      rows={2}
                      value={(settingsForm as unknown as Record<string, string>)[key] || ''}
                      onChange={(e) =>
                        setSettingsForm({
                          ...settingsForm,
                          [key]: e.target.value,
                        })
                      }
                      className="w-full px-3.5 py-2 rounded-lg border border-[#123B65]/20 text-sm"
                    />
                  </div>
                ))}
              </div>

              <button
                type="submit"
                className="px-6 py-3 rounded-lg bg-[#123B65] hover:bg-[#0E2F52] text-white text-sm font-semibold cursor-pointer"
              >
                Save Hospital Settings
              </button>
            </form>
          )}

          {/* GALLERY MANAGEMENT TAB */}
          {activeTab === 'gallery' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <form
                onSubmit={handleAddGalleryItem}
                className="lg:col-span-5 bg-white rounded-xl border border-[#123B65]/10 p-6 space-y-4"
              >
                <h2 className="font-display font-bold text-base text-[#123B65]">
                  Upload Hospital Facility Photograph
                </h2>
                <p className="text-xs text-[#172B42]/70">
                  Upload exterior, reception, interior, or medical facility images only. Doctor photographs are never permitted.
                </p>

                <div>
                  <label className="block text-xs font-semibold text-[#172B42] mb-1">
                    Title *
                  </label>
                  <input
                    type="text"
                    required
                    value={galTitle}
                    onChange={(e) => setGalTitle(e.target.value)}
                    placeholder="e.g. Hospital Main Entrance"
                    className="w-full px-3 py-2 rounded-lg border border-[#123B65]/20 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#172B42] mb-1">
                    Category *
                  </label>
                  <select
                    value={galCategory}
                    onChange={(e) => setGalCategory(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-[#123B65]/20 text-sm bg-white"
                  >
                    {GALLERY_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#172B42] mb-1">
                    Upload File (PNG/JPEG/WebP · auto-optimized)
                  </label>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={handleGalleryFileChange}
                    className="w-full text-xs text-[#172B42]"
                  />
                  {galCompressing && (
                    <p className="text-xs text-[#16A6A1] mt-1">Optimizing photograph size...</p>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#172B42] mb-1">
                    Or Image URL *
                  </label>
                  <input
                    type="text"
                    required
                    value={galUrl}
                    onChange={(e) => setGalUrl(e.target.value)}
                    placeholder="https://... or uploaded image"
                    className="w-full px-3 py-2 rounded-lg border border-[#123B65]/20 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#172B42] mb-1">
                    Caption
                  </label>
                  <input
                    type="text"
                    value={galCaption}
                    onChange={(e) => setGalCaption(e.target.value)}
                    placeholder="Brief description of the hospital facility"
                    className="w-full px-3 py-2 rounded-lg border border-[#123B65]/20 text-sm"
                  />
                </div>

                <label className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer">
                  <input
                    type="checkbox"
                    checked={galHero}
                    onChange={(e) => setGalHero(e.target.checked)}
                  />
                  Set as Homepage Hero Background Image
                </label>

                <button
                  type="submit"
                  disabled={galCompressing}
                  className="w-full py-2.5 px-4 rounded-lg bg-[#123B65] hover:bg-[#0E2F52] disabled:opacity-60 text-white text-sm font-semibold cursor-pointer"
                >
                  Save to Gallery
                </button>
              </form>

              <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4">
                {galleryList.map((item) => (
                  <div
                    key={item.id}
                    className="bg-white rounded-xl border border-[#123B65]/10 overflow-hidden flex flex-col justify-between"
                  >
                    <img
                      src={item.imageUrl}
                      alt={item.title}
                      referrerPolicy="no-referrer"
                      className="h-44 w-full object-cover bg-[#F3F8FC]"
                    />
                    <div className="p-4 space-y-2">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-[#16A6A1]">{item.category}</span>
                        {item.isHero && (
                          <span className="font-semibold text-[#123B65]">Homepage Hero</span>
                        )}
                      </div>
                      <h3 className="font-display font-bold text-sm text-[#123B65]">
                        {item.title}
                      </h3>
                      <div className="flex items-center justify-between pt-2 border-t border-[#123B65]/10">
                        {!item.isHero ? (
                          <button
                            type="button"
                            onClick={() => handleSetHeroImage(item)}
                            className="text-xs font-semibold text-[#123B65] hover:text-[#16A6A1] cursor-pointer"
                          >
                            Set as Hero Image
                          </button>
                        ) : (
                          <span className="text-xs text-[#172B42]/60">Active Hero</span>
                        )}
                        <button
                          type="button"
                          onClick={() => handleDeleteGallery(item.id)}
                          className="text-xs text-red-700 hover:underline cursor-pointer"
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* TEAM / RBAC TAB */}
          {activeTab === 'team' && adminStatus.admin?.role === 'super_admin' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <form
                onSubmit={handleAddAdminTeam}
                className="lg:col-span-5 bg-white rounded-xl border border-[#123B65]/10 p-6 space-y-4"
              >
                <div className="flex items-center gap-2">
                  <UserPlus className="w-4 h-4 text-[#16A6A1]" />
                  <h2 className="font-display font-bold text-base text-[#123B65]">
                    Authorize Hospital Administrator
                  </h2>
                </div>
                <p className="text-xs text-[#172B42]/75">
                  Add a Google email address for hospital staff so they can sign in securely at /admin/login.
                </p>

                <div>
                  <label className="block text-xs font-semibold text-[#172B42] mb-1">
                    Full Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={newAdminName}
                    onChange={(e) => setNewAdminName(e.target.value)}
                    placeholder="Staff Name"
                    className="w-full px-3 py-2 rounded-lg border border-[#123B65]/20 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#172B42] mb-1">
                    Google Email Address *
                  </label>
                  <input
                    type="email"
                    required
                    value={newAdminEmail}
                    onChange={(e) => setNewAdminEmail(e.target.value)}
                    placeholder="staff@gmail.com"
                    className="w-full px-3 py-2 rounded-lg border border-[#123B65]/20 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#172B42] mb-1">
                    Role
                  </label>
                  <select
                    value={newAdminRole}
                    onChange={(e) =>
                      setNewAdminRole(e.target.value as 'admin' | 'staff' | 'super_admin')
                    }
                    className="w-full px-3 py-2 rounded-lg border border-[#123B65]/20 text-sm bg-white"
                  >
                    <option value="admin">Hospital Admin</option>
                    <option value="staff">Front Desk Staff</option>
                    <option value="super_admin">Super Admin</option>
                  </select>
                </div>

                <button
                  type="submit"
                  className="w-full py-2.5 px-4 rounded-lg bg-[#123B65] hover:bg-[#0E2F52] text-white text-sm font-semibold cursor-pointer"
                >
                  Authorize Email
                </button>
              </form>

              <div className="lg:col-span-7 space-y-4">
                <div className="bg-white rounded-xl border border-[#123B65]/10 divide-y divide-[#123B65]/10">
                  <div className="p-4 bg-[#F3F8FC] text-xs font-semibold text-[#123B65]">
                    Active Administrator Profiles ({teamList.length})
                  </div>
                  {teamList.length === 0 ? (
                    <div className="p-4 text-xs text-[#172B42]/70">
                      No active profiles listed yet.
                    </div>
                  ) : (
                    teamList.map((member) => (
                      <div
                        key={member.id}
                        className="p-4 flex items-center justify-between gap-4 text-xs"
                      >
                        <div>
                          <p className="font-semibold text-sm text-[#123B65]">{member.name}</p>
                          <p className="text-[#172B42]/75">
                            {member.email} &middot; {member.role}
                          </p>
                        </div>
                        <button
                          type="button"
                          disabled={member.uid === adminStatus.admin?.uid}
                          onClick={() => handleToggleAdminActive(member)}
                          className="px-3 py-1.5 rounded-lg border border-[#123B65]/20 font-semibold text-[#123B65] disabled:opacity-40 hover:bg-[#F3F8FC] cursor-pointer"
                        >
                          {member.isActive ? 'Active' : 'Disabled'}
                        </button>
                      </div>
                    ))
                  )}
                </div>

                {invitesList.length > 0 && (
                  <div className="bg-white rounded-xl border border-[#123B65]/10 divide-y divide-[#123B65]/10">
                    <div className="p-4 bg-[#F3F8FC] text-xs font-semibold text-[#123B65]">
                      Authorized Email Invitations ({invitesList.length})
                    </div>
                    {invitesList.map((inv) => (
                      <div
                        key={inv.inviteId}
                        className="p-4 flex items-center justify-between gap-4 text-xs"
                      >
                        <div>
                          <p className="font-semibold text-sm text-[#123B65]">{inv.name}</p>
                          <p className="text-[#172B42]/75">
                            {inv.email} &middot; {inv.role}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleToggleInviteActive(inv)}
                          className="px-3 py-1.5 rounded-lg border border-[#123B65]/20 font-semibold text-[#123B65] hover:bg-[#F3F8FC] cursor-pointer"
                        >
                          {inv.isActive ? 'Authorized' : 'Revoked'}
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </main>
      </div>

      {/* Reschedule Appointment Modal */}
      {rescheduleTarget && (
        <div
          className="fixed inset-0 z-50 bg-[#172B42]/60 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleConfirmReschedule}
            className="bg-white w-full max-w-md rounded-2xl border border-[#123B65]/15 p-6 space-y-4 shadow-xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-base text-[#123B65]">
                Reschedule {rescheduleTarget.bookingCode}
              </h3>
              <button
                type="button"
                onClick={() => setRescheduleTarget(null)}
                className="text-[#172B42]/60 hover:text-[#172B42] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-xs text-[#172B42]/75">
              Patient: <strong>{rescheduleTarget.patientName}</strong> &middot;{' '}
              {rescheduleTarget.doctorName}
            </p>
            <div>
              <label className="block text-xs font-semibold text-[#172B42] mb-1">
                New Date (IST)
              </label>
              <input
                type="date"
                required
                value={rescheduleDate}
                onChange={(e) => setRescheduleDate(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-[#123B65]/20 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#172B42] mb-1">
                New Time Slot
              </label>
              <select
                required
                value={rescheduleSlot}
                onChange={(e) => setRescheduleSlot(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-[#123B65]/20 text-sm bg-white tabular-nums"
              >
                <option value="">Select available slot</option>
                {rescheduleSlots
                  .filter((s) => s.available || s.time === rescheduleTarget.appointmentSlot)
                  .map((s) => (
                    <option key={s.time} value={s.time}>
                      {s.label}
                    </option>
                  ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#172B42] mb-1">
                Admin Note for Patient
              </label>
              <textarea
                rows={2}
                value={rescheduleNotes}
                onChange={(e) => setRescheduleNotes(e.target.value)}
                placeholder="Optional note visible when patient checks status"
                className="w-full px-3 py-2 rounded-lg border border-[#123B65]/20 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setRescheduleTarget(null)}
                className="px-4 py-2 rounded-lg border border-[#123B65]/20 text-xs font-semibold text-[#123B65] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-lg bg-[#16A6A1] hover:bg-[#128985] text-white text-xs font-semibold cursor-pointer"
              >
                Confirm Reschedule
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
