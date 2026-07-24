export type Role = 'Admin' | 'Assistant' | 'Employee' | 'Intern'
export type UserStatus = 'active' | 'inactive' | 'deleted'
export type AttendanceStatus = 'Present' | 'Present-Late' | 'Present (Site)' | 'On Leave' | 'Absent' | 'Half Day (Site)'
export type VerificationMethod = 'gps' | 'site' | 'manual' | 'auto'
export type LeaveType = 'Annual Leave' | 'Paid Leave' | 'Unpaid Leave' | 'Sick Leave' | 'Personal Leave'
export type LeaveStatus = 'pending' | 'approved' | 'rejected'
export type TaskStatus = 'todo' | 'inprogress' | 'review' | 'done'
export type TaskPriority = 'low' | 'medium' | 'high' | 'critical'

export interface Profile {
  id: string
  email: string
  name: string
  role: Role
  department: string
  phone: string
  status: UserStatus
  leave_balance: number
  join_date: string
  created_at: string
  updated_at: string
}

export interface Attendance {
  id: string
  user_id: string
  date: string
  check_in: string | null
  check_out: string | null
  duration_mins: number | null
  status: AttendanceStatus
  verification_method: VerificationMethod
  location: { lat: number; lng: number; distanceMeters?: number } | null
  created_at: string
  profiles?: Profile
}

export interface AttendanceOverride {
  id: string
  attendance_id: string | null
  user_id: string
  overridden_by: string
  new_status: AttendanceStatus
  check_in: string | null
  check_out: string | null
  reason: string | null
  created_at: string
}

export interface LeaveRequest {
  id: string
  user_id: string
  type: LeaveType
  start_date: string
  end_date: string
  days: number
  reason: string | null
  status: LeaveStatus
  approved_by: string | null
  notes: string | null
  created_at: string
  updated_at: string
  profiles?: Profile
  approver?: Profile
}

export interface Task {
  id: string
  title: string
  description: string | null
  priority: TaskPriority
  status: TaskStatus
  assignee_ids: string[]
  created_by: string
  due_date: string | null
  progress: number
  tags: string[]
  parent_task_id: string | null
  is_recurring: boolean
  recur_pattern: string | null
  created_at: string
  updated_at: string
  assignees?: Profile[]
  creator?: Profile
}

export interface TaskComment {
  id: string
  task_id: string
  user_id: string
  content: string
  created_at: string
  profiles?: Profile
}

export interface Notification {
  id: string
  user_id: string
  type: string
  title: string
  message: string
  is_read: boolean
  link: string
  created_at: string
}

export interface Schedule {
  id: string
  created_by: string
  title: string
  type: string
  date: string
  end_date: string | null
  start_time: string | null
  end_time: string | null
  assignee_ids: string[]
  location: string | null
  notes: string | null
  created_at: string
  creator?: Profile
  assignees?: Profile[]
}

export interface DashboardStats {
  totalStaff: number
  activeToday: number
  lateToday: number
  onLeaveToday: number
  absentToday: number
  pendingLeaves: number
  taskStats: { todo: number; inprogress: number; review: number; done: number }
  myLeaveBalance?: number
  myTodayAttendance?: Attendance | null
}
