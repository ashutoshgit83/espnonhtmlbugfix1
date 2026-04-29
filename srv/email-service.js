const nodemailer = require('nodemailer');
const cds = require('@sap/cds');

// ─── Configuration via environment variables ───
// Set these in .env or system environment:
//   SMTP_HOST=smtp.office365.com
//   SMTP_PORT=587
//   SMTP_USER=your-outlook-email@bosch.com
//   SMTP_PASSWORD=your-password
//   SMTP_FROM=your-outlook-email@bosch.com
//   REMINDER_INTERVAL_HOURS=24  (default: runs every 24 hours)

const SMTP_HOST = process.env.SMTP_HOST || 'smtp.office365.com';
const SMTP_PORT = parseInt(process.env.SMTP_PORT) || 587;
const SMTP_USER = process.env.SMTP_USER || '';
const SMTP_PASSWORD = process.env.SMTP_PASSWORD || '';
const SMTP_FROM = process.env.SMTP_FROM || SMTP_USER;
const INTERVAL_HOURS = parseInt(process.env.REMINDER_INTERVAL_HOURS) || 24;

let _transporter = null;

function getTransporter() {
  if (!SMTP_USER || !SMTP_PASSWORD) {
    console.warn('[EMAIL] SMTP credentials not configured. Set SMTP_USER and SMTP_PASSWORD environment variables.');
    return null;
  }
  if (!_transporter) {
    _transporter = nodemailer.createTransport({
      host: SMTP_HOST,
      port: SMTP_PORT,
      secure: false, // STARTTLS
      auth: { user: SMTP_USER, pass: SMTP_PASSWORD },
      tls: { ciphers: 'SSLv3', rejectUnauthorized: false }
    });
    console.log('[EMAIL] SMTP transporter created:', SMTP_HOST + ':' + SMTP_PORT);
  }
  return _transporter;
}

/**
 * Check for unbooked records and send reminder emails to chapter leads.
 */
async function sendBookingReminders() {
  console.log('[EMAIL] Running booking reminder check at', new Date().toISOString());

  try {
    const db = cds.db || await cds.connect.to('db');

    // Fetch all active cost bookings where PLW Cost Booking Status is NOT "Booked"
    const bookings = await db.run(
      SELECT.from('esp.costbooking.CostBookings')
        .columns('employeeName', 'chapterLead', 'departmentGroup', 'srnId', 'srnStatus', 'plwCostBookingStatus')
        .where({ plwCostBookingStatus: { '!=': 'Booked' } })
    );

    if (!bookings.length) {
      console.log('[EMAIL] All records are Booked. No reminders needed.');
      return { sent: 0, message: 'No unbooked records found' };
    }

    // Fetch chapter lead emails
    const leads = await db.run(
      SELECT.from('esp.costbooking.ChapterLeads').columns('code', 'name', 'email')
    );
    const leadMap = {};
    leads.forEach(l => { leadMap[l.code] = l; });

    // Group unbooked records by chapter lead
    const grouped = {};
    bookings.forEach(b => {
      const lead = b.chapterLead || 'Unknown';
      if (!grouped[lead]) grouped[lead] = [];
      grouped[lead].push(b);
    });

    const transporter = getTransporter();
    if (!transporter) {
      console.warn('[EMAIL] Cannot send emails - SMTP not configured.');
      return { sent: 0, message: 'SMTP not configured' };
    }

    let sent = 0;
    for (const [leadName, records] of Object.entries(grouped)) {
      const leadInfo = leadMap[leadName];
      if (!leadInfo || !leadInfo.email) {
        console.warn('[EMAIL] No email for chapter lead:', leadName);
        continue;
      }

      // Build email body
      let body = `Dear ${leadInfo.name},\n\n`;
      body += `This is an automated reminder that ${records.length} cost booking(s) under your chapter are not yet in "Booked" status:\n\n`;
      body += `${'─'.repeat(50)}\n`;

      records.forEach((r, i) => {
        body += `${i + 1}. Employee: ${r.employeeName || 'N/A'}\n`;
        body += `   Department: ${r.departmentGroup || 'N/A'}\n`;
        body += `   SRN ID: ${r.srnId || 'N/A'}\n`;
        body += `   SRN Status: ${r.srnStatus || 'N/A'}\n`;
        body += `   Booking Status: ${r.plwCostBookingStatus || 'N/A'}\n`;
        body += `${'─'.repeat(50)}\n`;
      });

      body += `\nPlease take the necessary action to complete the booking process.\n\n`;
      body += `Regards,\nESP Cost Booking System`;

      try {
        await transporter.sendMail({
          from: SMTP_FROM,
          to: leadInfo.email,
          subject: `Reminder: ${records.length} Cost Booking(s) Not Yet Booked - Action Required`,
          text: body
        });
        console.log(`[EMAIL] ✅ Sent reminder to ${leadInfo.name} (${leadInfo.email}) - ${records.length} records`);
        sent++;
      } catch (err) {
        console.error(`[EMAIL] ❌ Failed to send to ${leadInfo.name} (${leadInfo.email}):`, err.message);
      }
    }

    console.log(`[EMAIL] Reminder run complete: ${sent} email(s) sent`);
    return { sent, message: `${sent} reminder email(s) sent` };

  } catch (err) {
    console.error('[EMAIL] Error in reminder job:', err.message);
    return { sent: 0, message: 'Error: ' + err.message };
  }
}

/**
 * Start the background scheduler.
 */
function startScheduler() {
  const intervalMs = INTERVAL_HOURS * 60 * 60 * 1000;
  console.log(`[EMAIL] Reminder scheduler started - runs every ${INTERVAL_HOURS} hour(s)`);

  // Run once after 30 seconds (initial check on startup)
  setTimeout(() => {
    sendBookingReminders();
  }, 30000);

  // Then run on schedule
  setInterval(() => {
    sendBookingReminders();
  }, intervalMs);
}

module.exports = { sendBookingReminders, startScheduler };
