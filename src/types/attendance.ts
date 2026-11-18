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
  | 'Incomplete'
  | 'Half Day';

export type AttendanceDbStatus = 'present' | 'late' | 'incomplete' | 'half_day' | 'leave';

export type RegularizationType = 'late_check_in' | 'early_departure';

export type RegularizationStatus = 'pending' | 'approved' | 'rejected';

export interface RegularizationRequest {
  id: string;
  attendance_id: string;
  user_id: string;
  regularization_type: RegularizationType;
  reason: string;
  proposed_checkout_at: string | null;
  status: RegularizationStatus;
  reviewed_by: string | null;
  reviewed_at: string | null;
  review_note: string | null;
  created_at: string;
  updated_at: string;
  employee_name?: string;
  employee_code?: string;
  reviewer_name?: string;
}

export interface AttendanceRecordRow {
  id: string;
  user_id: string;
  attendance_date: string;
  check_in_at: string | null;
  check_out_at: string | null;
  status: AttendanceDbStatus;
  check_in_ip: string | null;
  check_out_ip: string | null;
  created_at: string;
  updated_at: string;
}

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
  attendanceDate?: string;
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

export type LeaveStatus =
  | 'Pending'
  | 'Approved'
  | 'Rejected'
  | 'Cancelled'
  | 'Declined';

export type LeaveDbStatus = 'pending' | 'approved' | 'rejected' | 'cancelled';

export type LeaveType =
  | 'Casual Leave'
  | 'Sick Leave'
  | 'Annual Leave'
  | 'Emergency Leave'
  | 'Unpaid Leave'
  | 'Unspecified';

export interface LeaveRequest {
  id: string;
  userId?: string;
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
  reviewedBy?: string | null;
  reviewedAt?: string | null;
  adminComment?: string | null;
  documentUrl?: string | null;
  avatarColor: string;
}

export interface CompanyHoliday {
  id: string;
  holiday_date: string;
  holiday_name: string;
}

export interface SubmitLeavePayload {
  leave_type: LeaveType;
  start_date: string;
  end_date: string;
  reason: string;
  working_days: number;
  document_url?: string | null;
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
  // Policy 2.0 configuration
  policyEffectiveDate: string; // 'YYYY-MM-DD' - attendance strictly prior to this date uses legacy rules
  earliestCheckIn: string;
  normalCheckInDeadline: string;
  requiredElapsedHours: number;
  lunchDurationMinutes: number;
  halfDayPolicy: 'deduct_half_day' | 'flag_only';
}

export interface ToastItem {
  id: string;
  title: string;
  description?: string;
  variant?: 'success' | 'info' | 'warning';
}
