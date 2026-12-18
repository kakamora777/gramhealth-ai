import { RecaptchaVerifier, signInWithPhoneNumber, signOut, type ConfirmationResult } from 'firebase/auth'
import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore'
import { auth, db } from './firebase'
import type { UserRole, UserProfile } from '../types'

let verifier: RecaptchaVerifier | null = null
let confirmation: ConfirmationResult | null = null

export function clearRecaptcha() {
  verifier?.clear()
  verifier = null
  confirmation = null
}

export async function sendPhoneOtp(phone: string) {
  if (!auth || !db) throw new Error('Firebase is not configured. Add your Firebase web app settings to frontend/.env.')
  if (!verifier) verifier = new RecaptchaVerifier(auth, 'recaptcha-container', { size: 'normal' })
  confirmation = await signInWithPhoneNumber(auth, phone, verifier)
}

export async function verifyPhoneOtp(code: string, mode: 'login' | 'register', registration?: { displayName: string; role: Exclude<UserRole, 'admin'>; preferredLanguage: 'en' | 'hi' | 'te'; specialty?: string; qualification?: string; registrationNumber?: string }) {
  if (!auth || !confirmation || !db) throw new Error('Request a new OTP first.')
  const result = await confirmation.confirm(code)
  const userRef = doc(db, 'users', result.user.uid)
  const existing = await getDoc(userRef)
  if (mode === 'login' && !existing.exists()) {
    await signOut(auth)
    clearRecaptcha()
    throw new Error('No GramHealth account exists for this number. Please register first.')
  }
  if (mode === 'register') {
    if (existing.exists()) { await signOut(auth); throw new Error('An account already exists for this mobile number. Please log in.') }
    if (!registration) throw new Error('Registration details are missing.')
    const profile: UserProfile = {
      uid: result.user.uid,
      phoneNumber: result.user.phoneNumber || '',
      displayName: registration.displayName.trim(),
      role: registration.role,
      status: registration.role === 'patient' ? 'active' : 'pending',
      preferredLanguage: registration.preferredLanguage,
      professionalInfo: registration.role === 'patient' ? null : { qualification: registration.qualification || '', registrationNumber: registration.registrationNumber || '' },
      createdAt: serverTimestamp(),
    }
    await setDoc(userRef, profile)
    if (registration.role === 'doctor') {
      await setDoc(doc(db, 'doctors', result.user.uid), {
        uid: result.user.uid, displayName: registration.displayName.trim(), specialty: registration.specialty || 'General Practice', qualification: registration.qualification || '',
        verified: false, isOnline: false, createdAt: serverTimestamp(),
      })
    }
    if (registration.role === 'healthWorker') {
      await setDoc(doc(db, 'healthWorkers', result.user.uid), {
        uid: result.user.uid, displayName: registration.displayName.trim(), verified: false, createdAt: serverTimestamp(),
      })
    }
  }
  clearRecaptcha()
  return result.user
}
