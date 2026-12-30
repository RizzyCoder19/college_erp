export type StudentStatus = "Active" | "On Leave" | "Graduated" | "Pending Verification";
export type FeeStatus = "Not configured" | "Paid" | "Partial" | "Pending";

export interface EnrolmentHistoryItem {
  id: string;
  academicYearCode: string;
  programmeCode: string;
  programmeName: string;
  semesterNumber: number;
  divisionName: string;
  status: string;
  enrolledAt: string;
  isCurrent: boolean;
  hasHierarchyAnomaly?: boolean;
  anomalyMessage?: string;
}

export interface StudentRecord {
  photoUrl?: string | null;
  photoStatus?: "VERIFIED" | "NONE";
  id: string;
  prn: string; // Permanent Registration Number
  rollNumber?: string; // Institutional Roll Number
  fullName: string;
  email: string;
  phone: string;
  programmeId: string;
  programmeName: string;
  department: string;
  semester: number;
  semesterId?: string;
  yearGroup: "FY" | "SY" | "TY";
  division: string;
  divisionId?: string;
  admissionDate: string;
  enrollmentStatus: StudentStatus;
  feeStatus: FeeStatus;
  attendanceRate: number; // e.g. 88.5%
  gpa?: number; // e.g. 8.4 / 10
  mentorFaculty: string;
  guardianName: string;
  guardianRelationship: string;
  guardianPhone: string;
  dateOfBirth?: string;
  bloodGroup?: string;
  isFictionalSample: boolean;
  enrolmentHistory?: EnrolmentHistoryItem[];
  hasAnomaly?: boolean;
}

export interface StudentFilterState {
  searchQuery: string;
  programme: string;
  semester: string;
  status: string;
  feeStatus: string;
}
