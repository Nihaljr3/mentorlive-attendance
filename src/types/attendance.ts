export type UserRole = 'employee' | 'admin';

export type AdminSection =
  | 'overview'
  | 'employees'
  | 'reports'
  | 'leaves'
  | 'settings';

export type AttendanceStatus =
  | 'Present'
  | 'Late'
  | 'Absent'
  | 'Leave'
  | 'Incomplete';

export type AccountStatus = 'Active' | 'Inactive' | 'On Leave';

export type Department =
  | 'Engineering'
  | 'Product Design'
  | 'People Operations'
  | 'Sales & Growth'
  | 'Finance'
  | 'Customer Success';

export interface Employee {
  id: string;
  name: string;
  email: string;
  role: string;
  department: Department;
  accountStatus: AccountStatus;
  shift: string;
  location: 'mentorLive Office';
  joinedDate: string;
  avatarColor: string;
}

export interface TodayAttendanceRecord {
  id: string;
  employeeId: string;
  employeeName: string;
  role: string;
  department: Department;
  checkIn: string | null;
  checkOut: string | null;
  workingHours: string;
  status: AttendanceStatus;
  location: 'mentorLive Office';
  avatarColor: string;
}

export interface EmployeeHistoryRecord {
  id: string;
  employeeId: string;
  date: string;
  dayLabel: string;
  checkIn: string | null;
  checkOut: string | null;
  workingHours: string;
  status: AttendanceStatus;
  notes: string;
}

export interface AttendanceAuditEntry {
  id: string;
  timestampIst: string;
  adminName: string;
  adminEmail: string;
  employeeId: string;
  employeeName: string;
  previousStatus: AttendanceStatus;
  newStatus: AttendanceStatus;
  previousCheckIn: string | null;
  newCheckIn: string | null;
  previousCheckOut: string | null;
  newCheckOut: string | null;
  reason: string;
}

export type LeaveStatus = 'Pending' | 'Approved' | 'Declined';

export type LeaveType =
  | 'Annual Leave'
  | 'Sick Leave'
  | 'Casual Leave'
  | 'Emergency Leave';

export interface LeaveRequest {
  id: string;
  employeeId: string;
  employeeName: string;
  department: Department;
  leaveType: LeaveType;
  startDate: string;
  endDate: string;
  days: number;
  reason: string;
  status: LeaveStatus;
  submittedAt: string;
  avatarColor: string;
}

export interface AttendanceSettings {
  officeName: string;
  officeLocation: string;
  timezone: string;
  officeOpen: string;
  officeClose: string;
  lunchStart: string;
  lunchEnd: string;
  netWorkingHoursTarget: number;
  lateCutoff: string;
  workingDays: string[];
  weeklyHoliday: string;
  dailySummaryTimeIst: string;
  dailySummaryRecipient: string;
  enableOfficeIpVerification: boolean;
  allowedOfficeIp: string;
  autoRemindMissedCheckOut: boolean;
  emailNotifications: boolean;
}

export interface ToastItem {
  id: string;
  title: string;
  description?: string;
  variant?: 'success' | 'info' | 'warning';
}
