import type {
  AttendanceAuditEntry,
  AttendanceSettings,
  AttendanceStatus,
  Department,
  Employee,
  EmployeeHistoryRecord,
  LeaveRequest,
  TodayAttendanceRecord,
} from '../types/attendance';
import {
  calculateNetWorkingMinutes,
  formatIstShortDate,
  formatMinutesLabel,
  getRecentWorkingDays,
  getUpcomingWorkingDays,
  isSundayInIst,
} from '../utils/attendanceUtils';

export const DEPARTMENTS: Department[] = [
  'Engineering',
  'Product Design',
  'People Operations',
  'Sales & Growth',
  'Finance',
  'Customer Success',
];

export const OFFICE_CONFIG = {
  appName: 'mentorLive Attendance',
  officeName: 'mentorLive',
  locationLabel: 'mentorLive Office',
  timezone: 'Asia/Kolkata (IST)',
  workingDaysLabel: 'Monday – Saturday',
  weeklyHoliday: 'Sunday',
  officeTimeLabel: '10:00 AM – 4:00 PM',
  officeTimeShort: '10 AM–4 PM',
  lunchBreakLabel: '1:00 PM – 2:00 PM',
  lunchBreakShort: '1 PM–2 PM',
  netHoursLabel: '5 hours',
  lateCutoffLabel: '10:15 AM',
  dailySummaryTimeLabel: '4:00 PM IST',
  dailySummaryRecipient: 'nihal.mentorlive@gmail.com',
  supportedTeamRange: '10–30 employees',
} as const;

// Single administrator account (Sample Demo Metadata — no hardcoded passwords)
export const SINGLE_ADMIN = {
  id: 'ML-ADMIN',
  name: 'Nihal',
  email: 'nihal.mentorlive@gmail.com',
  role: 'Office Administrator',
  department: 'People Operations' as Department,
  avatarColor: 'bg-navy-900',
};

// Demo employee roster: 14 total employees (11 Active, 2 On Leave, 1 Inactive => 13 scheduled Mon-Sat)
export const INITIAL_EMPLOYEES: Employee[] = [
  {
    id: 'ML-1001',
    name: 'Aarav Sharma',
    email: 'aarav.sharma@mentorlive.demo',
    role: 'Frontend Developer',
    department: 'Engineering',
    accountStatus: 'Active',
    shift: '10:00 AM – 04:00 PM IST',
    location: 'mentorLive Office',
    joinedDate: '2024-03-14',
    avatarColor: 'bg-violet-600',
  },
  {
    id: 'ML-1002',
    name: 'Ananya Verma',
    email: 'ananya.verma@mentorlive.demo',
    role: 'Product Designer',
    department: 'Product Design',
    accountStatus: 'Active',
    shift: '10:00 AM – 04:00 PM IST',
    location: 'mentorLive Office',
    joinedDate: '2023-08-22',
    avatarColor: 'bg-navy-700',
  },
  {
    id: 'ML-1003',
    name: 'Rohan Kulkarni',
    email: 'rohan.kulkarni@mentorlive.demo',
    role: 'Backend Engineer',
    department: 'Engineering',
    accountStatus: 'Active',
    shift: '10:00 AM – 04:00 PM IST',
    location: 'mentorLive Office',
    joinedDate: '2022-11-01',
    avatarColor: 'bg-indigo-600',
  },
  {
    id: 'ML-1004',
    name: 'Meera Krishnan',
    email: 'meera.krishnan@mentorlive.demo',
    role: 'Account Executive',
    department: 'Sales & Growth',
    accountStatus: 'Active',
    shift: '10:00 AM – 04:00 PM IST',
    location: 'mentorLive Office',
    joinedDate: '2024-01-10',
    avatarColor: 'bg-purple-600',
  },
  {
    id: 'ML-1005',
    name: 'Kabir Mehta',
    email: 'kabir.mehta@mentorlive.demo',
    role: 'Finance Associate',
    department: 'Finance',
    accountStatus: 'On Leave',
    shift: '10:00 AM – 04:00 PM IST',
    location: 'mentorLive Office',
    joinedDate: '2023-05-19',
    avatarColor: 'bg-navy-800',
  },
  {
    id: 'ML-1006',
    name: 'Sneha Reddy',
    email: 'sneha.reddy@mentorlive.demo',
    role: 'Customer Success Lead',
    department: 'Customer Success',
    accountStatus: 'Active',
    shift: '10:00 AM – 04:00 PM IST',
    location: 'mentorLive Office',
    joinedDate: '2024-06-03',
    avatarColor: 'bg-violet-700',
  },
  {
    id: 'ML-1007',
    name: 'Vikramaditya Rao',
    email: 'vikram.rao@mentorlive.demo',
    role: 'QA Engineer',
    department: 'Engineering',
    accountStatus: 'Active',
    shift: '10:00 AM – 04:00 PM IST',
    location: 'mentorLive Office',
    joinedDate: '2025-01-20',
    avatarColor: 'bg-slate-700',
  },
  {
    id: 'ML-1008',
    name: 'Divya Menon',
    email: 'divya.menon@mentorlive.demo',
    role: 'HR Coordinator',
    department: 'People Operations',
    accountStatus: 'Active',
    shift: '10:00 AM – 04:00 PM IST',
    location: 'mentorLive Office',
    joinedDate: '2024-09-12',
    avatarColor: 'bg-fuchsia-700',
  },
  {
    id: 'ML-1009',
    name: 'Siddharth Joshi',
    email: 'siddharth.joshi@mentorlive.demo',
    role: 'UI/UX Researcher',
    department: 'Product Design',
    accountStatus: 'Inactive',
    shift: '10:00 AM – 04:00 PM IST',
    location: 'mentorLive Office',
    joinedDate: '2023-02-11',
    avatarColor: 'bg-navy-600',
  },
  {
    id: 'ML-1010',
    name: 'Nandini Bose',
    email: 'nandini.bose@mentorlive.demo',
    role: 'Growth Specialist',
    department: 'Sales & Growth',
    accountStatus: 'Active',
    shift: '10:00 AM – 04:00 PM IST',
    location: 'mentorLive Office',
    joinedDate: '2024-07-29',
    avatarColor: 'bg-violet-500',
  },
  {
    id: 'ML-1011',
    name: 'Arjun Malhotra',
    email: 'arjun.malhotra@mentorlive.demo',
    role: 'DevOps Engineer',
    department: 'Engineering',
    accountStatus: 'Active',
    shift: '10:00 AM – 04:00 PM IST',
    location: 'mentorLive Office',
    joinedDate: '2025-04-07',
    avatarColor: 'bg-indigo-700',
  },
  {
    id: 'ML-1012',
    name: 'Ishita Chatterjee',
    email: 'ishita.chatterjee@mentorlive.demo',
    role: 'Accounts Analyst',
    department: 'Finance',
    accountStatus: 'Active',
    shift: '10:00 AM – 04:00 PM IST',
    location: 'mentorLive Office',
    joinedDate: '2024-11-18',
    avatarColor: 'bg-navy-900',
  },
  {
    id: 'ML-1013',
    name: 'Pranav Nair',
    email: 'pranav.nair@mentorlive.demo',
    role: 'Support Engineer',
    department: 'Customer Success',
    accountStatus: 'Active',
    shift: '10:00 AM – 04:00 PM IST',
    location: 'mentorLive Office',
    joinedDate: '2025-06-09',
    avatarColor: 'bg-violet-800',
  },
  {
    id: 'ML-1014',
    name: 'Kavya Iyer',
    email: 'kavya.iyer@mentorlive.demo',
    role: 'Visual Designer',
    department: 'Product Design',
    accountStatus: 'On Leave',
    shift: '10:00 AM – 04:00 PM IST',
    location: 'mentorLive Office',
    joinedDate: '2025-02-04',
    avatarColor: 'bg-purple-700',
  },
];

function buildSampleLogRow(
  id: string,
  emp: Employee,
  checkIn: string | null,
  checkOut: string | null,
  status: AttendanceStatus
): TodayAttendanceRecord {
  let workingHours = '00h 00m';
  if (checkIn && checkOut) {
    workingHours = formatMinutesLabel(calculateNetWorkingMinutes(checkIn, checkOut));
  } else if (checkIn && !checkOut) {
    workingHours = 'Pending Check-Out';
  }

  return {
    id,
    employeeId: emp.id,
    employeeName: emp.name,
    role: emp.role,
    department: emp.department,
    checkIn,
    checkOut,
    workingHours,
    status,
    location: 'mentorLive Office',
    avatarColor: emp.avatarColor,
  };
}

/**
 * Generates sample today attendance records strictly matching scheduled employees
 * (all Active and On Leave employees; Inactive excluded). Returns [] on Sunday.
 * All timestamps are strictly within 10:00 AM - 04:00 PM IST.
 */
export function createInitialTodayAttendance(
  referenceDate: Date = new Date()
): TodayAttendanceRecord[] {
  if (isSundayInIst(referenceDate)) {
    return [];
  }

  const sampleByEmpId: Record<
    string,
    { checkIn: string | null; checkOut: string | null; status: AttendanceStatus }
  > = {
    'ML-1001': { checkIn: null, checkOut: null, status: 'Absent' },
    'ML-1002': { checkIn: '10:02 AM', checkOut: '04:00 PM', status: 'Present' },
    'ML-1003': { checkIn: '10:26 AM', checkOut: '04:00 PM', status: 'Late' },
    'ML-1004': { checkIn: '10:04 AM', checkOut: null, status: 'Incomplete' },
    'ML-1005': { checkIn: null, checkOut: null, status: 'Leave' },
    'ML-1006': { checkIn: '10:09 AM', checkOut: '03:58 PM', status: 'Present' },
    'ML-1007': { checkIn: '10:34 AM', checkOut: '04:00 PM', status: 'Late' },
    'ML-1008': { checkIn: '10:00 AM', checkOut: '03:55 PM', status: 'Present' },
    'ML-1010': { checkIn: '10:11 AM', checkOut: null, status: 'Incomplete' },
    'ML-1011': { checkIn: '10:03 AM', checkOut: '04:00 PM', status: 'Present' },
    'ML-1012': { checkIn: null, checkOut: null, status: 'Absent' },
    'ML-1013': { checkIn: '10:07 AM', checkOut: '03:56 PM', status: 'Present' },
    'ML-1014': { checkIn: null, checkOut: null, status: 'Leave' },
  };

  return INITIAL_EMPLOYEES.filter((emp) => emp.accountStatus !== 'Inactive').map(
    (emp, idx) => {
      const sample = sampleByEmpId[emp.id] ?? {
        checkIn: null,
        checkOut: null,
        status: emp.accountStatus === 'On Leave' ? 'Leave' : 'Absent',
      };
      return buildSampleLogRow(
        `ATT-${String(idx + 1).padStart(2, '0')}`,
        emp,
        sample.checkIn,
        sample.checkOut,
        sample.status
      );
    }
  );
}

function buildSampleHistoryRow(
  id: string,
  employeeId: string,
  date: string,
  dayLabel: string,
  checkIn: string | null,
  checkOut: string | null,
  status: AttendanceStatus,
  notes: string
): EmployeeHistoryRecord {
  let workingHours = '00h 00m';
  if (checkIn && checkOut) {
    workingHours = formatMinutesLabel(calculateNetWorkingMinutes(checkIn, checkOut));
  } else if (checkIn && !checkOut) {
    workingHours = 'Pending Check-Out';
  }

  return {
    id,
    employeeId,
    date,
    dayLabel,
    checkIn,
    checkOut,
    workingHours,
    status,
    notes,
  };
}

/**
 * Generates dynamic sample recent attendance history relative to the browser's
 * current IST date (Monday–Saturday working days, skipping Sundays).
 */
export function createInitialEmployeeHistory(
  referenceDate: Date = new Date()
): EmployeeHistoryRecord[] {
  const days = getRecentWorkingDays(referenceDate, 7);

  const aaravSamples: Array<{
    checkIn: string | null;
    checkOut: string | null;
    status: AttendanceStatus;
    notes: string;
  }> = [
    {
      checkIn: '10:02 AM',
      checkOut: '04:00 PM',
      status: 'Present',
      notes: 'Sample Data · Checked in before 10:15 AM (1 PM–2 PM lunch excluded)',
    },
    {
      checkIn: '10:24 AM',
      checkOut: '04:00 PM',
      status: 'Late',
      notes: 'Sample Data · Checked in at/after 10:15 AM',
    },
    {
      checkIn: '10:05 AM',
      checkOut: '03:58 PM',
      status: 'Present',
      notes: 'Sample Data · mentorLive Office (1 PM–2 PM lunch excluded)',
    },
    {
      checkIn: '10:08 AM',
      checkOut: null,
      status: 'Incomplete',
      notes: 'Sample Data · Missing check-out classified as Incomplete',
    },
    {
      checkIn: '10:01 AM',
      checkOut: '04:00 PM',
      status: 'Present',
      notes: 'Sample Data · mentorLive Office (1 PM–2 PM lunch excluded)',
    },
    {
      checkIn: null,
      checkOut: null,
      status: 'Leave',
      notes: 'Sample Data · Approved Casual Leave',
    },
    {
      checkIn: '10:10 AM',
      checkOut: '03:56 PM',
      status: 'Present',
      notes: 'Sample Data · mentorLive Office (1 PM–2 PM lunch excluded)',
    },
  ];

  const rows: EmployeeHistoryRecord[] = days.map((day, idx) => {
    const sample = aaravSamples[idx % aaravSamples.length];
    return buildSampleHistoryRow(
      `HIS-1001-${idx + 1}`,
      'ML-1001',
      day.shortDate,
      day.weekdayLong,
      sample.checkIn,
      sample.checkOut,
      sample.status,
      sample.notes
    );
  });

  // Sample isolated history for ML-1002 so testing another demo ID shows distinct personal records
  if (days.length >= 3) {
    rows.push(
      buildSampleHistoryRow(
        'HIS-1002-1',
        'ML-1002',
        days[0].shortDate,
        days[0].weekdayLong,
        '10:04 AM',
        '04:00 PM',
        'Present',
        'Sample Data · mentorLive Office (1 PM–2 PM lunch excluded)'
      ),
      buildSampleHistoryRow(
        'HIS-1002-2',
        'ML-1002',
        days[1].shortDate,
        days[1].weekdayLong,
        '10:19 AM',
        '03:58 PM',
        'Late',
        'Sample Data · Checked in at/after 10:15 AM'
      ),
      buildSampleHistoryRow(
        'HIS-1002-3',
        'ML-1002',
        days[2].shortDate,
        days[2].weekdayLong,
        '10:01 AM',
        '04:00 PM',
        'Present',
        'Sample Data · mentorLive Office (1 PM–2 PM lunch excluded)'
      )
    );
  }

  return rows;
}

export function createInitialLeaveRequests(
  referenceDate: Date = new Date()
): LeaveRequest[] {
  const todayLabel = formatIstShortDate(referenceDate);
  const pastDays = getRecentWorkingDays(referenceDate, 5);
  const upcomingDays = getUpcomingWorkingDays(referenceDate, 5);
  const startActive = isSundayInIst(referenceDate)
    ? (upcomingDays[0]?.shortDate ?? todayLabel)
    : todayLabel;

  return [
    {
      id: 'LV-201',
      employeeId: 'ML-1005',
      employeeName: 'Kabir Mehta',
      department: 'Finance',
      leaveType: 'Annual Leave',
      startDate: startActive,
      endDate: upcomingDays[1]?.shortDate ?? startActive,
      days: 3,
      reason: 'Sample Data · Family function out of town',
      status: 'Approved',
      submittedAt: pastDays[3]?.shortDate ?? todayLabel,
      avatarColor: 'bg-navy-800',
    },
    {
      id: 'LV-202',
      employeeId: 'ML-1014',
      employeeName: 'Kavya Iyer',
      department: 'Product Design',
      leaveType: 'Sick Leave',
      startDate: startActive,
      endDate: startActive,
      days: 1,
      reason: 'Sample Data · Fever and medical rest',
      status: 'Approved',
      submittedAt: pastDays[0]?.shortDate ?? todayLabel,
      avatarColor: 'bg-purple-700',
    },
    {
      id: 'LV-203',
      employeeId: 'ML-1003',
      employeeName: 'Rohan Kulkarni',
      department: 'Engineering',
      leaveType: 'Casual Leave',
      startDate: upcomingDays[3]?.shortDate ?? startActive,
      endDate: upcomingDays[3]?.shortDate ?? startActive,
      days: 1,
      reason: 'Sample Data · Personal family appointment',
      status: 'Pending',
      submittedAt: pastDays[0]?.shortDate ?? todayLabel,
      avatarColor: 'bg-indigo-600',
    },
    {
      id: 'LV-204',
      employeeId: 'ML-1008',
      employeeName: 'Divya Menon',
      department: 'People Operations',
      leaveType: 'Sick Leave',
      startDate: upcomingDays[1]?.shortDate ?? startActive,
      endDate: upcomingDays[1]?.shortDate ?? startActive,
      days: 1,
      reason: 'Sample Data · Dental procedure & recovery',
      status: 'Pending',
      submittedAt: pastDays[0]?.shortDate ?? todayLabel,
      avatarColor: 'bg-fuchsia-700',
    },
    {
      id: 'LV-205',
      employeeId: 'ML-1010',
      employeeName: 'Nandini Bose',
      department: 'Sales & Growth',
      leaveType: 'Emergency Leave',
      startDate: pastDays[4]?.shortDate ?? todayLabel,
      endDate: pastDays[4]?.shortDate ?? todayLabel,
      days: 1,
      reason: 'Sample Data · Urgent home repair',
      status: 'Declined',
      submittedAt: pastDays[4]?.shortDate ?? todayLabel,
      avatarColor: 'bg-violet-500',
    },
  ];
}

export function createInitialAuditHistory(
  referenceDate: Date = new Date()
): AttendanceAuditEntry[] {
  const fallbackLabel = formatIstShortDate(referenceDate);
  const pastDays = getRecentWorkingDays(referenceDate, 2);

  return [
    {
      id: 'AUD-101',
      timestampIst: `${pastDays[0]?.shortDate ?? fallbackLabel} · 11:20 AM IST`,
      adminName: 'Nihal',
      adminEmail: 'nihal.mentorlive@gmail.com',
      employeeId: 'ML-1005',
      employeeName: 'Kabir Mehta',
      previousStatus: 'Absent',
      newStatus: 'Leave',
      previousCheckIn: null,
      newCheckIn: null,
      previousCheckOut: null,
      newCheckOut: null,
      reason: 'Sample Demo Audit: Approved Annual Leave (LV-201) verified in Leave Management.',
    },
    {
      id: 'AUD-102',
      timestampIst: `${pastDays[1]?.shortDate ?? fallbackLabel} · 03:55 PM IST`,
      adminName: 'Nihal',
      adminEmail: 'nihal.mentorlive@gmail.com',
      employeeId: 'ML-1011',
      employeeName: 'Arjun Malhotra',
      previousStatus: 'Incomplete',
      newStatus: 'Present',
      previousCheckIn: '10:03 AM',
      newCheckIn: '10:03 AM',
      previousCheckOut: null,
      newCheckOut: '04:00 PM',
      reason: 'Sample Demo Audit: Confirmed exit at 4:00 PM closing; missed desktop check-out.',
    },
  ];
}

export function createWeeklyAttendanceTrend(referenceDate: Date = new Date()) {
  const pastDays = getRecentWorkingDays(referenceDate, 5).reverse();
  const sampleCounts = [
    { present: 8, late: 2, absent: 1, leave: 2, incomplete: 0 },
    { present: 7, late: 2, absent: 1, leave: 2, incomplete: 1 },
    { present: 9, late: 1, absent: 1, leave: 2, incomplete: 0 },
    { present: 6, late: 3, absent: 2, leave: 2, incomplete: 0 },
    { present: 8, late: 2, absent: 1, leave: 2, incomplete: 0 },
  ];

  return pastDays.map((day, index) => ({
    day: day.compactLabel,
    ...sampleCounts[index % sampleCounts.length],
  }));
}

export const DEFAULT_SETTINGS: AttendanceSettings = {
  officeName: 'mentorLive',
  officeLocation: 'mentorLive Office',
  timezone: 'Asia/Kolkata (IST)',
  officeOpen: '10:00',
  officeClose: '16:00',
  lunchStart: '13:00',
  lunchEnd: '14:00',
  netWorkingHoursTarget: 6,
  lateCutoff: '10:15',
  workingDays: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
  weeklyHoliday: 'Sunday',
  dailySummaryTimeIst: '16:00',
  dailySummaryRecipient: 'nihal.mentorlive@gmail.com',
  enableOfficeIpVerification: false,
  allowedOfficeIp: '',
  autoRemindMissedCheckOut: true,
  emailNotifications: true,
  policyEffectiveDate: '2026-11-14',
  earliestCheckIn: '08:30',
  normalCheckInDeadline: '10:00',
  requiredElapsedHours: 7,
  lunchDurationMinutes: 60,
  halfDayPolicy: 'deduct_half_day',
};
