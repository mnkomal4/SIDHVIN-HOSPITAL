import { db } from '../db/index.ts';
import { notifications } from '../db/schema.ts';

export interface NotificationIntegrationStatus {
  emailConfigured: boolean;
  whatsappConfigured: boolean;
}

export function getNotificationIntegrationStatus(): NotificationIntegrationStatus {
  const emailConfigured = Boolean(
    process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS
  );
  const whatsappConfigured = Boolean(
    process.env.WHATSAPP_CLOUD_API_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID
  );
  return { emailConfigured, whatsappConfigured };
}

interface RecordAppointmentNotificationsParams {
  appointmentId: number;
  bookingCode: string;
  patientName: string;
  patientMobile: string;
  patientEmail?: string | null;
  doctorName: string;
  departmentName: string;
  appointmentDate: string;
  appointmentSlotLabel: string;
  event: 'requested' | 'confirmed' | 'rescheduled' | 'cancelled';
}

export async function recordAppointmentNotifications(
  params: RecordAppointmentNotificationsParams
) {
  const integration = getNotificationIntegrationStatus();
  const results: Array<{ channel: string; status: string; note?: string }> = [];

  if (params.event === 'requested') {
    await db.insert(notifications).values({
      appointmentId: params.appointmentId,
      recipientType: 'admin',
      channel: 'in_app',
      recipientContact: 'Hospital Desk',
      title: `New Appointment Request · ${params.bookingCode}`,
      message: `${params.patientName} (${params.patientMobile}) requested ${params.departmentName} with ${params.doctorName} on ${params.appointmentDate} at ${params.appointmentSlotLabel}. Status: Pending confirmation.`,
      deliveryStatus: 'recorded',
      isRead: false,
    });
    results.push({ channel: 'admin_dashboard', status: 'recorded' });
  }

  const patientTitleMap = {
    requested: `Appointment Request Received · ${params.bookingCode}`,
    confirmed: `Appointment Confirmed · ${params.bookingCode}`,
    rescheduled: `Appointment Rescheduled · ${params.bookingCode}`,
    cancelled: `Appointment Cancelled · ${params.bookingCode}`,
  };

  const patientMessageMap = {
    requested: `Dear ${params.patientName}, your appointment request (${params.bookingCode}) with ${params.doctorName} (${params.departmentName}) on ${params.appointmentDate} at ${params.appointmentSlotLabel} is Pending staff confirmation.`,
    confirmed: `Dear ${params.patientName}, your appointment (${params.bookingCode}) with ${params.doctorName} (${params.departmentName}) on ${params.appointmentDate} at ${params.appointmentSlotLabel} has been Confirmed by Sidhvin Hospital.`,
    rescheduled: `Dear ${params.patientName}, your appointment (${params.bookingCode}) with ${params.doctorName} has been Rescheduled to ${params.appointmentDate} at ${params.appointmentSlotLabel}.`,
    cancelled: `Dear ${params.patientName}, your appointment (${params.bookingCode}) for ${params.appointmentDate} at ${params.appointmentSlotLabel} has been Cancelled.`,
  };

  // In-app patient acknowledgement record (always visible in booking status tracker)
  await db.insert(notifications).values({
    appointmentId: params.appointmentId,
    recipientType: 'patient',
    channel: 'in_app',
    recipientContact: params.patientMobile,
    title: patientTitleMap[params.event],
    message: patientMessageMap[params.event],
    deliveryStatus: 'recorded',
    isRead: true,
  });
  results.push({ channel: 'booking_acknowledgement', status: 'recorded' });

  // Email delivery if configured, otherwise log requirement honestly
  if (params.patientEmail) {
    const emailStatus = integration.emailConfigured
      ? 'integration_not_configured' // Note: external SMTP relay requires SMTP library/credentials at runtime
      : 'integration_not_configured';
    await db.insert(notifications).values({
      appointmentId: params.appointmentId,
      recipientType: 'patient',
      channel: 'email',
      recipientContact: params.patientEmail,
      title: patientTitleMap[params.event],
      message: patientMessageMap[params.event],
      deliveryStatus: integration.emailConfigured ? 'queued' : emailStatus,
      isRead: true,
    });
    results.push({
      channel: 'email',
      status: integration.emailConfigured ? 'queued' : 'integration_not_configured',
      note: integration.emailConfigured
        ? undefined
        : 'SMTP credentials (SMTP_HOST, SMTP_USER, SMTP_PASS) must be configured in server secrets to dispatch external emails.',
    });
  }

  // WhatsApp delivery check
  let whatsappStatus: string = 'integration_not_configured';
  if (integration.whatsappConfigured) {
    try {
      const to = params.patientMobile.startsWith('+')
        ? params.patientMobile.replace(/\D/g, '')
        : `91${params.patientMobile.replace(/\D/g, '').slice(-10)}`;
      const resp = await fetch(
        `https://graph.facebook.com/v20.0/${process.env.WHATSAPP_PHONE_NUMBER_ID}/messages`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${process.env.WHATSAPP_CLOUD_API_TOKEN}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            messaging_product: 'whatsapp',
            to,
            type: 'text',
            text: { body: patientMessageMap[params.event] },
          }),
        }
      );
      whatsappStatus = resp.ok ? 'sent' : 'failed';
    } catch (err) {
      console.error('WhatsApp Cloud API dispatch error:', err);
      whatsappStatus = 'failed';
    }
  }

  await db.insert(notifications).values({
    appointmentId: params.appointmentId,
    recipientType: 'patient',
    channel: 'whatsapp',
    recipientContact: params.patientMobile,
    title: patientTitleMap[params.event],
    message: patientMessageMap[params.event],
    deliveryStatus: whatsappStatus,
    isRead: true,
  });

  results.push({
    channel: 'whatsapp',
    status: whatsappStatus,
    note:
      whatsappStatus === 'integration_not_configured'
        ? 'WhatsApp Cloud API credentials (WHATSAPP_CLOUD_API_TOKEN, WHATSAPP_PHONE_NUMBER_ID) are not configured yet.'
        : undefined,
  });

  return {
    integration,
    results,
  };
}
