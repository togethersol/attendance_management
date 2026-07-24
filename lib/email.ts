import { Resend } from 'resend'

const resend = new Resend(process.env.RESEND_API_KEY)
const FROM = 'Together Solutions <notifications@togethersolutions.in>'

export async function sendEmail(to: string, subject: string, html: string) {
  if (!process.env.RESEND_API_KEY) return // skip in dev if not configured
  await resend.emails.send({ from: FROM, to, subject, html })
}

export function leaveRequestEmail(approverName: string, applicantName: string, type: string, days: number, dates: string) {
  return `<p>Hi ${approverName},</p>
<p><strong>${applicantName}</strong> has requested <strong>${days} day(s)</strong> of <strong>${type}</strong> (${dates}).</p>
<p>Please log in to approve or reject this request.</p>`
}

export function leaveStatusEmail(name: string, type: string, dates: string, status: 'approved' | 'rejected', by: string, notes?: string) {
  const action = status === 'approved' ? 'approved ✓' : 'rejected ✗'
  return `<p>Hi ${name},</p>
<p>Your <strong>${type}</strong> (${dates}) has been <strong>${action}</strong> by ${by}.</p>
${notes ? `<p>Notes: ${notes}</p>` : ''}
<p>Log in to view your leave balance.</p>`
}

export function welcomeEmail(name: string, email: string, tempPassword: string, appUrl: string) {
  return `<p>Hi ${name},</p>
<p>Your Together Solutions account has been created.</p>
<p><strong>Email:</strong> ${email}<br/><strong>Temp Password:</strong> ${tempPassword}</p>
<p><a href="${appUrl}">Login here</a> and change your password immediately.</p>`
}
