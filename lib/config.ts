export const CONFIG = {
  APP_NAME: 'Together Solutions',
  TIMEZONE: 'Asia/Kolkata',
  WORK_START: '09:00',
  WORK_END: '17:30',
  LATE_THRESHOLD: '09:30',
  // Office geofence — override via env vars for different offices
  OFFICE_LAT: parseFloat(process.env.NEXT_PUBLIC_OFFICE_LAT ?? '22.563074'),
  OFFICE_LNG: parseFloat(process.env.NEXT_PUBLIC_OFFICE_LNG ?? '88.414467'),
  OFFICE_RADIUS: parseInt(process.env.NEXT_PUBLIC_OFFICE_RADIUS ?? '40', 10), // metres; 0 = disable
  PAID_LEAVE_TYPES: ['Annual Leave', 'Paid Leave'] as const,
  ROLES: ['Admin', 'Assistant', 'Employee', 'Intern'] as const,
}

export type Role = typeof CONFIG.ROLES[number]
