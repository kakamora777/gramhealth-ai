export type UserRole = 'patient' | 'doctor' | 'healthWorker' | 'admin'
export type UserProfile = {
  uid: string
  phoneNumber: string
  displayName: string
  role: UserRole
  status: 'active' | 'pending' | 'suspended'
  createdAt?: unknown
  preferredLanguage?: 'en' | 'hi' | 'te'
  professionalInfo?: { qualification?: string; registrationNumber?: string } | null
}
export type DoctorProfile = {
  uid: string
  displayName: string
  specialty: string
  qualification?: string
  experienceYears?: number
  verified: boolean
  isOnline: boolean
  location?: { latitude: number; longitude: number }
  updatedAt?: unknown
  locationUpdatedAt?: { toDate: () => Date }
}
export type Appointment = {
  id: string
  patientId: string
  patientName: string
  doctorId: string
  doctorName: string
  specialty?: string
  startsAt: Date
  status: 'requested' | 'confirmed' | 'cancelled' | 'completed'
  reason?: string
  createdAt?: unknown
}
