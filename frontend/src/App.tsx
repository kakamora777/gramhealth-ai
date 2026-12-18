import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { Link, NavLink, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { addDoc, collection, doc, getDoc, getDocs, onSnapshot, query, serverTimestamp, setDoc, Timestamp, updateDoc, where } from 'firebase/firestore'
import { onAuthStateChanged, signOut, type User } from 'firebase/auth'
import { Activity, ArrowRight, Bell, CalendarDays, CheckCircle2, ClipboardList, Clock3, HeartPulse, Home, Languages, LogOut, MapPin, Menu, MessageCircle, Mic, Pill, Search, ShieldCheck, Stethoscope, UserRound, Video, X } from 'lucide-react'
import { MapContainer, Marker, Popup, TileLayer, useMap } from 'react-leaflet'
import L from 'leaflet'
import markerIconUrl from 'leaflet/dist/images/marker-icon.png'
import markerShadowUrl from 'leaflet/dist/images/marker-shadow.png'
import 'leaflet/dist/leaflet.css'
import { enablePushNotifications } from './lib/notifications'
import { auth, db, firebaseConfigured } from './lib/firebase'
import { clearRecaptcha, sendPhoneOtp, verifyPhoneOtp } from './lib/auth'
import type { Appointment, DoctorProfile, UserProfile, UserRole } from './types'

const languageNames = { en: 'English', hi: 'हिन्दी', te: 'తెలుగు' } as const
const localeFor = (language: string) => language === 'hi' ? 'hi-IN' : language === 'te' ? 'te-IN' : 'en-IN'
const mapMarkerIcon = new L.Icon({ iconUrl: markerIconUrl, shadowUrl: markerShadowUrl, iconSize: [25, 41], iconAnchor: [12, 41], popupAnchor: [1, -34] })

export default function App() {
  const [user, setUser] = useState<User | null>(null)
  const [profile, setProfile] = useState<UserProfile | null>(null)
  const [loading, setLoading] = useState(true)
  const [profileError, setProfileError] = useState('')

  useEffect(() => {
    const store = db
    if (!auth || !store) { setLoading(false); return }
    return onAuthStateChanged(auth, async current => {
      setUser(current)
      setProfile(null)
      setProfileError('')
      if (!current) { setLoading(false); return }
      try {
        const snap = await getDoc(doc(store, 'users', current.uid))
        if (snap.exists()) setProfile(snap.data() as UserProfile)
        else setProfileError('Your account profile is missing. Contact the GramHealth administrator.')
      } catch { setProfileError('Unable to load your profile. Check your connection and Firestore rules.') }
      setLoading(false)
    })
  }, [])

  const logout = async () => { if (auth && db && user && profile?.role === 'doctor') { try { await updateDoc(doc(db, 'doctors', user.uid), { isOnline: false, location: null, locationUpdatedAt: serverTimestamp() }) } catch { /* continue signing out even if the network is unavailable */ } }; if (auth) await signOut(auth) }
  if (loading) return <div className="loading-screen">Loading GramHealth…</div>
  if (!firebaseConfigured) return <AuthScreen configured={false} />
  if (!user || !profile) return <AuthScreen configured onProfileReady={() => undefined} error={profileError} />
  if (profile.status === 'suspended') return <div className="login-wrap"><div className="login-card"><h2>Account suspended</h2><p>Please contact the GramHealth administrator.</p><button className="btn btn-primary full" onClick={logout}>Sign out</button></div></div>
  return <Workspace user={user} profile={profile} onLogout={logout} />
}

function AuthScreen({ configured, error = '' }: { configured: boolean; onProfileReady?: () => void; error?: string }) {
  const [mode, setMode] = useState<'login' | 'register'>('login')
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('+91')
  const [role, setRole] = useState<Exclude<UserRole, 'admin'>>('patient')
  const [language, setLanguage] = useState<'en' | 'hi' | 'te'>('en')
  const [specialty, setSpecialty] = useState('General Practice')
  const [qualification, setQualification] = useState('')
  const [registrationNumber, setRegistrationNumber] = useState('')
  const [otp, setOtp] = useState('')
  const [sent, setSent] = useState(false)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState(error)
  const send = async (e: FormEvent) => {
    e.preventDefault(); setMessage('')
    if (!/^\+[1-9]\d{7,14}$/.test(phone.replace(/[\s-]/g, ''))) { setMessage('Enter your mobile number with country code, for example +919876543210.'); return }
    if (mode === 'register' && !name.trim()) { setMessage('Enter your full name.'); return }
    setBusy(true)
    try { await sendPhoneOtp(phone.replace(/[\s-]/g, '')); setSent(true); setMessage('OTP sent. Check your phone and enter the 6-digit code.') }
    catch (e: any) { setMessage(e?.message || 'Could not send OTP. Check Firebase Phone Authentication and authorised domains.') }
    finally { setBusy(false) }
  }
  const verify = async (e: FormEvent) => {
    e.preventDefault(); setBusy(true); setMessage('')
    try {
      await verifyPhoneOtp(otp, mode, mode === 'register' ? { displayName: name, role, preferredLanguage: language, specialty, qualification, registrationNumber } : undefined)
      window.location.reload()
    } catch (e: any) { setMessage(e?.message || 'OTP verification failed. Try again.') }
    finally { setBusy(false) }
  }
  return <div className="auth-page">
    <header className="auth-nav"><Link to="/" className="brand"><span className="brand-icon"><HeartPulse/></span>GramHealth <b>AI</b></Link><span>Rural healthcare, connected.</span></header>
    <div className="auth-layout"><section className="auth-intro"><div className="eyebrow">CARE THAT STARTS WITH A CONNECTION</div><h1>Healthcare access,<br/><em>made simpler.</em></h1><p>Book consultations, find verified care providers and keep your health information in one secure place.</p><div className="auth-points"><span><ShieldCheck/> Private patient accounts</span><span><Languages/> English · हिन्दी · తెలుగు</span><span><MapPin/> Find available doctors nearby</span></div></section>
    <section className="login-card auth-card"><div className="brand"><span className="brand-icon"><HeartPulse/></span>GramHealth <b>AI</b></div>
      {!configured ? <><h2>Connect Firebase to continue</h2><p>Copy <code>frontend/.env.example</code> to <code>frontend/.env</code>, add your Firebase web app settings, then restart Vite.</p></> : <>
      <div className="auth-tabs"><button className={mode === 'login' ? 'selected' : ''} onClick={() => {setMode('login');setSent(false);setMessage('')}}>Sign in</button><button className={mode === 'register' ? 'selected' : ''} onClick={() => {setMode('register');setSent(false);setMessage('')}}>Create account</button></div>
      {!sent ? <form onSubmit={send} className="auth-form">
        {mode === 'register' && <><label>Full name</label><input value={name} onChange={e => setName(e.target.value)} placeholder="Your full name" required/><label>Register as</label><select value={role} onChange={e => setRole(e.target.value as any)}><option value="patient">Patient</option><option value="doctor">Doctor</option><option value="healthWorker">Health worker</option></select>{role === 'doctor' && <><label>Medical specialty</label><input value={specialty} onChange={e => setSpecialty(e.target.value)} placeholder="e.g. General Medicine, Pediatrics" required/><label>Qualification</label><input value={qualification} onChange={e => setQualification(e.target.value)} placeholder="MBBS, MD, etc." required/><label>Medical registration number</label><input value={registrationNumber} onChange={e => setRegistrationNumber(e.target.value)} placeholder="Council registration number" required/></>}{role === 'healthWorker' && <><label>Health worker ID / organisation (optional)</label><input value={registrationNumber} onChange={e => setRegistrationNumber(e.target.value)} placeholder="Enter your ID or organisation"/></>}<label>Preferred language</label><select value={language} onChange={e => setLanguage(e.target.value as 'en' | 'hi' | 'te')}><option value="en">English</option><option value="hi">Hindi</option><option value="te">Telugu</option></select></>}
        <label>Mobile number</label><input value={phone} onChange={e => setPhone(e.target.value)} placeholder="+919876543210" inputMode="tel" required/><button className="btn btn-primary full" disabled={busy}>{busy ? 'Please wait…' : 'Send OTP'} <ArrowRight size={16}/></button>
      </form> : <form onSubmit={verify} className="auth-form"><p>Enter the verification code sent to <b>{phone}</b>.</p><label>6-digit OTP</label><input value={otp} onChange={e => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))} inputMode="numeric" autoComplete="one-time-code" placeholder="000000" required/><button className="btn btn-primary full" disabled={busy || otp.length !== 6}>{busy ? 'Verifying…' : 'Verify and continue'}</button><button type="button" className="text-link" onClick={() => {clearRecaptcha();setSent(false);setOtp('')}}>Change number / resend OTP</button></form>}
      <div id="recaptcha-container" className="recaptcha-box" />
      {message && <div className="form-message">{message}</div>}
      <p className="auth-small">Doctors and health workers are placed in a pending-verification state until an administrator approves their credentials. Patients can access their own records only.</p>
      </>}
    </section></div>
    <footer className="auth-footer">GramHealth AI · Secure access for connected rural care</footer>
  </div>
}

function Workspace({ user, profile, onLogout }: { user: User; profile: UserProfile; onLogout: () => void }) {
  const [mobile, setMobile] = useState(false)
  const [noticeCount, setNoticeCount] = useState(0)
  const location = useLocation()
  const patientLinks = [['Overview', '/dashboard', Home], ['AI health assistant', '/assistant', MessageCircle], ['Find doctors', '/doctors', Stethoscope], ['Appointments', '/appointments', CalendarDays], ['Nearby care map', '/map', MapPin], ['Medicine availability', '/medicines', Pill], ['Digital dispensaries', '/dispensaries', Home], ['My health records', '/records', ClipboardList]] as const
  const doctorLinks = [['Overview', '/dashboard', Home], ['Appointment queue', '/appointments', CalendarDays], ['Patient records shared with me', '/records', ClipboardList], ['My profile & availability', '/profile', UserRound]] as const
  const healthWorkerLinks = [['Overview', '/dashboard', Home], ['Medicine inventory', '/medicines', Pill], ['Digital dispensaries', '/dispensaries', Home], ['My profile', '/profile', UserRound]] as const
  const links = profile.role === 'patient' ? patientLinks : profile.role === 'admin' ? [['Overview', '/dashboard', Home], ['Verification requests', '/admin', ShieldCheck]] as const : profile.role === 'doctor' ? doctorLinks : healthWorkerLinks
  useEffect(() => {
    if (!db) return
    return onSnapshot(collection(db, 'notifications', user.uid, 'items'), snap => setNoticeCount(snap.docs.filter(d => !d.data().read).length))
  }, [user.uid])
  const title = profile.role === 'patient' ? 'Patient workspace' : profile.role === 'doctor' ? 'Doctor workspace' : profile.role === 'healthWorker' ? 'Health worker workspace' : 'Administrator workspace'
  return <div className="app"><aside className={`sidebar ${mobile ? 'show' : ''}`}><div className="brand"><span className="brand-icon"><HeartPulse/></span><span>GramHealth <b>AI</b></span><button className="mobile-close" onClick={() => setMobile(false)}><X/></button></div><div className="side-label">{title.toUpperCase()}</div>
    {links.map(([label, path, Icon]) => <NavLink key={path} onClick={() => setMobile(false)} className={({isActive}) => `side-link ${isActive ? 'active' : ''}`} to={path}><Icon size={18}/>{label}</NavLink>)}
    <div className="side-bottom"><div className="role-chip"><span className="avatar">{profile.displayName.slice(0,1).toUpperCase()}</span><div><b>{profile.displayName}</b><small>{profile.role === 'healthWorker' ? 'Health worker' : profile.role}</small></div></div><button className="side-link logout" onClick={onLogout}><LogOut size={18}/> Sign out</button></div>
  </aside><main className="main with-sidebar"><header className="topbar"><button className="mobile-menu" onClick={() => setMobile(true)}><Menu/></button><div className="crumb">{title} <span>/</span> {location.pathname.split('/')[1] || 'Overview'}</div><div className="top-actions"><span className="account-status">{profile.status === 'pending' ? 'Verification pending' : 'Secure account'}</span><button className="notification-count" title="Enable appointment reminders" onClick={async () => { try { await enablePushNotifications(user.uid); alert('Appointment notifications enabled on this device.') } catch (e: any) { alert(e?.message || 'Could not enable notifications.') } }}><Bell size={17}/> {noticeCount} · Enable reminders</button><span className="avatar">{profile.displayName.slice(0,1).toUpperCase()}</span></div></header>
    {profile.status === 'pending' && <div className="pending-banner"><ShieldCheck size={18}/> Your professional account is awaiting administrator verification. You can complete your profile, but appointment and clinical actions remain disabled until approval.</div>}
    <Routes><Route path="/dashboard" element={<Dashboard user={user} profile={profile}/>}/><Route path="/assistant" element={profile.role === 'patient' ? <Assistant user={user} preferredLanguage={profile.preferredLanguage || 'en'}/> : <Navigate to="/dashboard"/>}/><Route path="/doctors" element={profile.role === 'patient' ? <Doctors/> : <Navigate to="/dashboard"/>}/><Route path="/appointments" element={profile.role === 'patient' || profile.role === 'doctor' ? <Appointments user={user} profile={profile}/> : <Navigate to="/dashboard"/>}/><Route path="/map" element={profile.role === 'patient' ? <DoctorMap/> : <Navigate to="/dashboard"/>}/><Route path="/medicines" element={<Medicines profile={profile}/>}/><Route path="/dispensaries" element={<Dispensaries profile={profile}/>}/><Route path="/records" element={profile.role === 'patient' || profile.role === 'doctor' ? <Records user={user} profile={profile}/> : <Navigate to="/dashboard"/>}/><Route path="/profile" element={profile.role === 'doctor' || profile.role === 'healthWorker' ? <ProfessionalProfile user={user} profile={profile}/> : <Navigate to="/dashboard"/>}/><Route path="/admin" element={profile.role === 'admin' ? <AdminPanel/> : <Navigate to="/dashboard"/>}/><Route path="*" element={<Navigate to="/dashboard" replace/>}/></Routes>
  </main></div>
}

function Page({ title, sub, children, action }: any) { return <div className="page"><div className="page-heading"><div><div className="eyebrow">GRAMHEALTH AI / WORKSPACE</div><h1>{title}</h1><p>{sub}</p></div>{action}</div>{children}</div> }
function Empty({ title, text }: { title: string; text: string }) { return <div className="empty-state"><div className="empty-icon"><ClipboardList/></div><b>{title}</b><p>{text}</p></div> }
function Dashboard({ user, profile }: { user: User; profile: UserProfile }) {
  const [appointments, setAppointments] = useState<Appointment[]>([])
  const [medCount, setMedCount] = useState<number | null>(null)
  const [recordCount, setRecordCount] = useState<number | null>(null)
  const [onlineDoctors, setOnlineDoctors] = useState<number | null>(null)
  const [dispensaryCount, setDispensaryCount] = useState<number | null>(null)
  const [systemStats, setSystemStats] = useState<Record<string, number> | null>(null)
  useEffect(() => {
    if (!db || profile.role === 'healthWorker') return
    const field = profile.role === 'patient' ? 'patientId' : 'doctorId'
    const q = profile.role === 'admin' ? query(collection(db, 'appointments')) : query(collection(db, 'appointments'), where(field, '==', user.uid))
    return onSnapshot(q, snap => setAppointments(snap.docs.map(d => ({ id: d.id, ...d.data(), startsAt: d.data().startsAt?.toDate?.() ?? new Date() } as Appointment))), () => setAppointments([]))
  }, [user.uid, profile.role])
  useEffect(() => { if (!db) return; const a = onSnapshot(collection(db, 'medicines'), s => setMedCount(s.docs.filter(d => (d.data().quantity ?? 0) > 0).length)); const b = onSnapshot(collection(db, 'dispensaries'), s => setDispensaryCount(s.size)); return () => { a(); b() } }, [])
  useEffect(() => {
    if (!db) return
    const store = db
    if (profile.role === 'patient' || profile.role === 'doctor') {
      const recordsQuery = profile.role === 'patient' ? query(collection(store, 'healthRecords'), where('ownerUid', '==', user.uid)) : query(collection(store, 'healthRecords'), where('sharedWith', 'array-contains', user.uid))
      const unsubRecords = onSnapshot(recordsQuery, s => setRecordCount(s.size))
      if (profile.role === 'patient') {
        const doctorsQuery = query(collection(store, 'doctors'), where('verified', '==', true), where('isOnline', '==', true))
        const unsubDoctors = onSnapshot(doctorsQuery, s => setOnlineDoctors(s.size))
        return () => { unsubRecords(); unsubDoctors() }
      }
      return () => unsubRecords()
    }
    if (profile.role === 'admin') {
      Promise.all(['users','doctors','healthWorkers','appointments','dispensaries','medicines'].map(name => getDocs(collection(store, name))))
        .then(([users, doctors, workers, appointmentsSnap, dispensaries, medicines]) => setSystemStats({ patients: users.docs.filter(d => d.data().role === 'patient').length, doctors: doctors.docs.filter(d => d.data().verified === true).length, healthWorkers: workers.size, appointments: appointmentsSnap.size, dispensaries: dispensaries.size, medicineItems: medicines.size }))
        .catch(() => setSystemStats(null))
    }
  }, [profile.role, user.uid])
  const next = appointments.filter(a => a.status === 'confirmed' || a.status === 'requested').sort((a,b) => a.startsAt.getTime()-b.startsAt.getTime()).slice(0, 3)
  const patient = profile.role === 'patient'
  return <Page title={`Welcome, ${profile.displayName.split(' ')[0]}`} sub={patient ? 'Your healthcare information and upcoming care.' : 'Your professional workspace and care activity.'}>
    {profile.role === 'admin' && systemStats ? <div className="metrics admin-metrics"><Metric label="Patients" value={systemStats.patients.toString()} icon={<UserRound/>}/><Metric label="Verified doctors" value={systemStats.doctors.toString()} icon={<Stethoscope/>}/><Metric label="Health workers" value={systemStats.healthWorkers.toString()} icon={<UsersIcon/>}/><Metric label="Appointments" value={systemStats.appointments.toString()} icon={<CalendarDays/>}/><Metric label="Dispensaries" value={systemStats.dispensaries.toString()} icon={<Home/>}/><Metric label="Medicine items" value={systemStats.medicineItems.toString()} icon={<Pill/>}/></div> : <div className="metrics"><Metric label={profile.role === 'healthWorker' ? 'Available medicine items' : 'My appointments'} value={profile.role === 'healthWorker' ? (medCount === null ? '—' : medCount.toString()) : appointments.length.toString()} icon={profile.role === 'healthWorker' ? <Pill/> : <CalendarDays/>}/><Metric label={patient ? 'My health records' : profile.role === 'doctor' ? 'Shared records' : 'Registered dispensaries'} value={patient || profile.role === 'doctor' ? (recordCount === null ? '—' : recordCount.toString()) : (dispensaryCount === null ? '—' : dispensaryCount.toString())} icon={profile.role === 'healthWorker' ? <Home/> : <ClipboardList/>}/><Metric label={patient ? 'Doctors online' : 'Account status'} value={patient ? (onlineDoctors === null ? '—' : onlineDoctors.toString()) : profile.status === 'active' ? 'Active' : 'Pending'} icon={<ShieldCheck/>}/></div>}
    <div className="dashboard-grid"><section className="panel"><div className="panel-heading"><div><h3>Upcoming appointments</h3><p>Live information from your account</p></div><Link to="/appointments" className="text-link">View all <ArrowRight size={14}/></Link></div>{next.length ? next.map(a => <AppointmentCard key={a.id} appointment={a} patient={patient}/>) : <Empty title="No appointments yet" text={patient ? 'When you book a doctor, your appointment will appear here.' : 'New patient requests will appear in your appointment queue.'}/>}</section>
    <section className="panel"><h3>Quick access</h3>{patient ? <><QuickLink to="/doctors" icon={<Stethoscope/>} title="Find a doctor" desc="Search verified doctors"/><QuickLink to="/assistant" icon={<MessageCircle/>} title="Talk to the AI assistant" desc="Voice or text in three languages"/><QuickLink to="/map" icon={<MapPin/>} title="Nearby doctors" desc="See doctors who are online"/><QuickLink to="/records" icon={<ClipboardList/>} title="My health records" desc="Your private documents"/></> : <><QuickLink to="/appointments" icon={<CalendarDays/>} title="Manage appointments" desc="Review and respond to requests"/><QuickLink to="/profile" icon={<MapPin/>} title="Set availability" desc="Share your live location when online"/><QuickLink to="/records" icon={<ClipboardList/>} title="Shared patient records" desc="Only records shared with you"/><QuickLink to="/medicines" icon={<Pill/>} title="Medicine inventory" desc="Check local stock levels"/></>}</section></div>
  </Page>
}
function UsersIcon() { return <UserRound/> }
function Metric({ label, value, icon }: any) { return <div className="metric"><div className="metric-top"><span>{label}</span><i>{icon}</i></div><strong>{value}</strong><small>Live account data</small></div> }
function QuickLink({ to, icon, title, desc }: any) { return <Link className="quick-item" to={to}><span>{icon}</span><div><b>{title}</b><small>{desc}</small></div><ArrowRight size={16}/></Link> }
function AppointmentCard({ appointment, patient }: { appointment: Appointment; patient: boolean }) { return <div className="appointment-row"><span className="doctor-avatar"><Stethoscope/></span><div className="appointment-info"><b>{patient ? appointment.doctorName : appointment.patientName}</b><small>{appointment.specialty || 'Consultation'}</small></div><span className="appointment-time"><Clock3 size={14}/>{appointment.startsAt.toLocaleString()}</span><span className="status">{appointment.status}</span></div> }

function Doctors() {
  const [doctors, setDoctors] = useState<DoctorProfile[]>([])
  const [search, setSearch] = useState('')
  useEffect(() => { if (!db) return; return onSnapshot(query(collection(db, 'doctors'), where('verified', '==', true)), snap => setDoctors(snap.docs.map(d => ({ ...d.data(), uid: d.id } as DoctorProfile)))) }, [])
  const filtered = doctors.filter(d => `${d.displayName} ${d.specialty}`.toLowerCase().includes(search.toLowerCase()))
  return <Page title="Find a doctor" sub="Search verified healthcare professionals registered with GramHealth."><div className="searchbar"><Search size={18}/><input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search by doctor or specialization…"/></div><div className="doctor-grid">{filtered.map(d => <div className="panel doctor-card" key={d.uid}><div className="doctor-avatar big"><Stethoscope/></div><span className="soft-tag">Verified provider</span><h3>{d.displayName}</h3><p>{d.specialty || 'General practice'}{d.experienceYears ? ` · ${d.experienceYears} years` : ''}</p><div className="doctor-meta"><span>{d.isOnline ? '● Online' : 'Offline'}</span><span>{d.qualification || 'Profile details available'}</span></div><Link className="btn btn-primary full" to="/appointments">Request appointment <ArrowRight size={16}/></Link></div>)}</div>{!filtered.length && <Empty title="No verified doctors found" text="Try another specialty or check again later as more providers join."/>}</Page>
}

function Appointments({ user, profile }: { user: User; profile: UserProfile }) {
  const [items, setItems] = useState<Appointment[]>([])
  const [doctors, setDoctors] = useState<DoctorProfile[]>([])
  const [doctorId, setDoctorId] = useState('')
  const [date, setDate] = useState('')
  const [reason, setReason] = useState('')
  const [message, setMessage] = useState('')
  const patient = profile.role === 'patient'
  useEffect(() => {
    if (!db) return
    const q = query(collection(db, 'appointments'), where(patient ? 'patientId' : 'doctorId', '==', user.uid))
    return onSnapshot(q, snap => setItems(snap.docs.map(d => ({ id: d.id, ...d.data(), startsAt: d.data().startsAt?.toDate?.() ?? new Date() } as Appointment)).sort((a,b) => a.startsAt.getTime()-b.startsAt.getTime())))
  }, [user.uid, patient])
  useEffect(() => { if (!db || !patient) return; return onSnapshot(query(collection(db, 'doctors'), where('verified', '==', true)), s => setDoctors(s.docs.map(d => ({ ...d.data(), uid: d.id } as DoctorProfile)))) }, [patient])
  const book = async (e: FormEvent) => {
    e.preventDefault(); setMessage('')
    const selected = doctors.find(d => d.uid === doctorId)
    if (!selected || !date || !db) return
    const startsAt = new Date(date)
    if (startsAt <= new Date()) { setMessage('Choose a future date and time.'); return }
    try {
      await addDoc(collection(db, 'appointments'), { patientId: user.uid, patientName: profile.displayName, doctorId, doctorName: selected.displayName, specialty: selected.specialty || '', startsAt: Timestamp.fromDate(startsAt), status: 'requested', reason: reason.trim(), createdAt: serverTimestamp() })
      setMessage('Appointment request sent. The doctor will confirm or suggest another time.'); setReason(''); setDate('')
    } catch (e: any) { setMessage(e?.message || 'Could not create appointment. Check your account permissions.') }
  }
  const changeStatus = async (id: string, status: 'confirmed' | 'cancelled' | 'completed') => { if (!db) return; try { await updateDoc(doc(db, 'appointments', id), { status, updatedAt: serverTimestamp() }); setMessage(status === 'cancelled' ? 'Appointment cancelled. The patient can use the AI assistant for general guidance and request another appointment.' : `Appointment ${status}.`) } catch (e: any) { setMessage(e?.message || 'Could not update appointment.') } }
  return <Page title={patient ? 'My appointments' : 'Appointment queue'} sub={patient ? 'Book a verified doctor and track every request.' : 'Review patient requests and manage your consultation schedule.'}>
    {patient && <form className="panel form-panel appointment-form" onSubmit={book}><h3>Request an appointment</h3><label>Choose a verified doctor</label><select value={doctorId} onChange={e => setDoctorId(e.target.value)} required><option value="">Select doctor</option>{doctors.map(d => <option key={d.uid} value={d.uid}>{d.displayName} — {d.specialty}</option>)}</select><label>Preferred date and time</label><input type="datetime-local" value={date} onChange={e => setDate(e.target.value)} required/><label>What would you like the doctor to know? (optional)</label><textarea value={reason} onChange={e => setReason(e.target.value)} rows={3} placeholder="Briefly describe your reason for consultation"/><button className="btn btn-primary" disabled={!doctors.length}>Send appointment request <ArrowRight size={16}/></button>{message && <div className="success-msg">{message}</div>}</form>}
    {!patient && message && <div className="success-msg">{message}</div>}
    <div className="panel table-panel"><h3>{patient ? 'Appointment history' : 'Patient requests'}</h3>{items.length ? items.map(a => <div className="appointment-row" key={a.id}><span className="doctor-avatar"><CalendarDays/></span><div className="appointment-info"><b>{patient ? a.doctorName : a.patientName}</b><small>{a.reason || a.specialty || 'Consultation'}</small></div><span className="appointment-time">{a.startsAt.toLocaleString()}</span><span className="status">{a.status}</span>{!patient && profile.status === 'active' && a.status === 'requested' && <div className="inline-actions"><button onClick={() => changeStatus(a.id, 'confirmed')}>Confirm</button><button onClick={() => changeStatus(a.id, 'cancelled')}>Cancel</button></div>}{patient && (a.status === 'requested' || a.status === 'confirmed') && <button className="text-link" onClick={() => changeStatus(a.id, 'cancelled')}>Cancel</button>}{patient && a.status === 'cancelled' && <Link to="/assistant" state={{ prefill: 'My doctor appointment was cancelled. Please explain safe next steps and help me arrange another consultation.' }} className="text-link">Ask the assistant</Link>}</div>) : <Empty title="Nothing here yet" text={patient ? 'Your appointment requests and confirmations will appear here.' : 'New appointment requests from patients will appear here.'}/>}</div>
  </Page>
}

function ProfessionalProfile({ user, profile }: { user: User; profile: UserProfile }) {
  const [specialty, setSpecialty] = useState('General Practice')
  const [qualification, setQualification] = useState('')
  const [experience, setExperience] = useState('')
  const [online, setOnline] = useState(false)
  const [message, setMessage] = useState('')
  useEffect(() => { if (!db || profile.role !== 'doctor') return; return onSnapshot(doc(db, 'doctors', user.uid), s => { if (s.exists()) { const d = s.data(); setSpecialty(d.specialty || 'General Practice'); setQualification(d.qualification || ''); setExperience(String(d.experienceYears || '')); setOnline(Boolean(d.isOnline)) } }) }, [user.uid, profile.role])
  useEffect(() => {
    const store = db
    if (!store || profile.role !== 'doctor' || !online || profile.status !== 'active' || !navigator.geolocation) return
    let lastSent = 0
    const watchId = navigator.geolocation.watchPosition(async position => {
      if (Date.now() - lastSent < 30000) return
      lastSent = Date.now()
      try { await updateDoc(doc(store, 'doctors', user.uid), { location: { latitude: position.coords.latitude, longitude: position.coords.longitude }, locationUpdatedAt: serverTimestamp() }) }
      catch { setMessage('Live location update failed. Check your internet connection.') }
    }, () => setMessage('Location access stopped. Your last shared location may remain visible until you go offline.'), { enableHighAccuracy: true, maximumAge: 30000, timeout: 15000 })
    return () => navigator.geolocation.clearWatch(watchId)
  }, [user.uid, profile.role, profile.status, online])
  const save = async (e: FormEvent) => { e.preventDefault(); if (!db) return; try { if (profile.role === 'doctor') await setDoc(doc(db, 'doctors', user.uid), { uid: user.uid, displayName: profile.displayName, specialty, qualification, experienceYears: Number(experience) || 0, updatedAt: serverTimestamp() }, { merge: true }); else await setDoc(doc(db, 'healthWorkers', user.uid), { uid: user.uid, displayName: profile.displayName, updatedAt: serverTimestamp() }, { merge: true }); setMessage('Profile saved.') } catch (e: any) { setMessage(e?.message || 'Could not save profile.') } }
  const toggleOnline = async () => {
    const store = db
    if (!store || profile.role !== 'doctor') return
    if (!online) {
      if (!navigator.geolocation) { setMessage('Location is not supported by this browser.'); return }
      navigator.geolocation.getCurrentPosition(async pos => {
        try { await setDoc(doc(store, 'doctors', user.uid), { uid: user.uid, displayName: profile.displayName, specialty, isOnline: true, location: { latitude: pos.coords.latitude, longitude: pos.coords.longitude }, locationUpdatedAt: serverTimestamp() }, { merge: true }); setOnline(true); setMessage('Location sharing enabled. Patients can see your location only while you are online and verified.') }
        catch (e: any) { setMessage(e?.message || 'Could not update location.') }
      }, () => setMessage('Location permission denied. Enable location access to appear on the map.'))
    } else { await updateDoc(doc(store, 'doctors', user.uid), { isOnline: false, location: null, locationUpdatedAt: serverTimestamp() }); setOnline(false); setMessage('You are now offline and your live location is no longer shared.') }
  }
  return <Page title="Professional profile" sub="Maintain your provider information and control location visibility."><div className="two-col"><form className="panel form-panel" onSubmit={save}><h3>Profile details</h3><label>Name</label><input value={profile.displayName} disabled/><label>Professional role</label><input value={profile.role === 'doctor' ? 'Doctor' : 'Health worker'} disabled/>{profile.role === 'doctor' && <><label>Specialty</label><input value={specialty} onChange={e => setSpecialty(e.target.value)} required/><label>Qualification / registration details</label><input value={qualification} onChange={e => setQualification(e.target.value)} placeholder="Enter verified qualification details"/><label>Years of experience</label><input type="number" min="0" value={experience} onChange={e => setExperience(e.target.value)}/></>}<button className="btn btn-primary">Save profile</button>{message && <p className="form-message">{message}</p>}</form><div className="panel"><h3>Availability and location</h3><p className="muted">Your GramHealth account UID: <code>{user.uid}</code>. Share this with a patient only when they want to grant you access to a health record.</p><p className="muted">Only verified doctors can appear in patient search. Live location is optional and is shared only while you are online.</p>{profile.role === 'doctor' ? <><div className="info-line"><MapPin/><span>Browser location permission is required to share your current position.</span></div><button className="btn btn-primary" disabled={profile.status !== 'active'} onClick={toggleOnline}>{online ? 'Go offline and stop sharing' : 'Go online and share location'}</button>{profile.status !== 'active' && <p className="muted">Your account must be approved before enabling doctor availability.</p>}</> : <p className="muted">Health worker accounts can update their profile. Ask your administrator to associate your account with a dispensary.</p>}</div></div></Page>
}

function MapRecenter({ center }: { center: [number, number] }) { const map = useMap(); useEffect(() => { map.setView(center, 12) }, [center, map]); return null }

function distanceKm(a: [number, number], b: [number, number]) { const radians = (value: number) => value * Math.PI / 180; const dLat = radians(b[0] - a[0]); const dLon = radians(b[1] - a[1]); const lat1 = radians(a[0]); const lat2 = radians(b[0]); const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2; return 6371 * 2 * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h)); }

function DoctorMap() {
  const [doctors, setDoctors] = useState<DoctorProfile[]>([])
  const [center, setCenter] = useState<[number, number]>([17.385, 78.4867])
  const [hasLocation, setHasLocation] = useState(false)
  const [specialty, setSpecialty] = useState('')
  useEffect(() => { if (!db) return; return onSnapshot(query(collection(db, 'doctors'), where('verified', '==', true), where('isOnline', '==', true)), snap => setDoctors(snap.docs.map(d => ({ ...d.data(), uid: d.id } as DoctorProfile)).filter(d => d.location?.latitude != null && d.location?.longitude != null && d.locationUpdatedAt?.toDate && Date.now() - d.locationUpdatedAt.toDate().getTime() < 120000))) }, [])
  const locate = () => navigator.geolocation?.getCurrentPosition(p => { setCenter([p.coords.latitude, p.coords.longitude]); setHasLocation(true) }, () => alert('Allow location access to centre the map near you.'))
  const visible = doctors.filter(d => (!specialty || d.specialty?.toLowerCase().includes(specialty.toLowerCase())) && (!hasLocation || distanceKm(center, [d.location!.latitude, d.location!.longitude]) <= 50)).sort((a,b) => hasLocation ? distanceKm(center, [a.location!.latitude, a.location!.longitude]) - distanceKm(center, [b.location!.latitude, b.location!.longitude]) : 0)
  return <Page title="Doctors near you" sub="Live locations of verified doctors who have chosen to appear online."><div className="map-toolbar"><input value={specialty} onChange={e => setSpecialty(e.target.value)} placeholder="Filter by specialty (e.g. pediatrics)"/><button className="btn btn-outline" onClick={locate}><MapPin size={16}/> Use my location</button></div><div className="live-map"><MapContainer center={center} zoom={hasLocation ? 12 : 6} scrollWheelZoom><MapRecenter center={center}/><TileLayer attribution='&copy; OpenStreetMap contributors' url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"/>{visible.map(d => <Marker key={d.uid} icon={mapMarkerIcon} position={[d.location!.latitude, d.location!.longitude]}><Popup><b>{d.displayName}</b><br/>{d.specialty}<br/>{hasLocation ? `${distanceKm(center, [d.location!.latitude, d.location!.longitude]).toFixed(1)} km away · ` : ''}Online and verified</Popup></Marker>)}{hasLocation && <Marker icon={mapMarkerIcon} position={center}><Popup>Your approximate current location</Popup></Marker>}</MapContainer></div><p className="muted">{visible.length} verified doctor(s) currently sharing location{hasLocation ? ' within 50 km of your current position' : ''}. Doctors who are offline or have not enabled location sharing are not shown.</p>{!visible.length && <Empty title="No doctors sharing location right now" text="Try again later or browse the verified doctor directory."/>}</Page>
}

function Medicines({ profile }: { profile: UserProfile }) {
  const [rows, setRows] = useState<any[]>([])
  const [search, setSearch] = useState('')
  const [name, setName] = useState('')
  const [quantity, setQuantity] = useState('')
  const [location, setLocation] = useState('')
  const [message, setMessage] = useState('')
  useEffect(() => { if (!db) return; return onSnapshot(collection(db, 'medicines'), s => setRows(s.docs.map(d => ({ id: d.id, ...d.data() })))) }, [])
  const filtered = rows.filter(m => `${m.name} ${m.dispensaryName || ''} ${m.category || ''}`.toLowerCase().includes(search.toLowerCase()))
  const addStock = async (e: FormEvent) => { e.preventDefault(); if (!db) return; try { const existing = await getDocs(query(collection(db, 'medicines'), where('name', '==', name.trim()), where('dispensaryName', '==', location.trim()))); if (existing.empty) await addDoc(collection(db, 'medicines'), { name: name.trim(), quantity: Number(quantity), dispensaryName: location.trim(), category: 'General', updatedBy: profile.uid, updatedAt: serverTimestamp() }); else await updateDoc(doc(db, 'medicines', existing.docs[0].id), { quantity: Number(quantity), updatedBy: profile.uid, updatedAt: serverTimestamp() }); setName('');setQuantity('');setLocation('');setMessage('Inventory saved.'); } catch (e: any) { setMessage(e?.message || 'Could not save inventory. Check health-worker permissions.') } }
  return <Page title="Medicine availability" sub="Current stock reported by participating dispensaries. Confirm stock with the centre before travelling."><div className="searchbar"><Search size={18}/><input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search medicine or dispensary…"/></div>{(profile.role === 'healthWorker' || profile.role === 'admin') && profile.status === 'active' && <form className="panel form-panel stock-form" onSubmit={addStock}><h3>Update medicine stock</h3><div className="form-row"><input value={name} onChange={e => setName(e.target.value)} placeholder="Medicine name" required/><input type="number" min="0" value={quantity} onChange={e => setQuantity(e.target.value)} placeholder="Quantity" required/><input value={location} onChange={e => setLocation(e.target.value)} placeholder="Dispensary name" required/></div><button className="btn btn-primary">Add / update stock</button>{message && <p className="form-message">{message}</p>}</form>}<div className="panel table-panel"><div className="table-scroll"><table><thead><tr><th>Medicine</th><th>Dispensary</th><th>Quantity</th><th>Availability</th><th>Last updated</th></tr></thead><tbody>{filtered.map(m => <tr key={m.id}><td><b>{m.name}</b></td><td>{m.dispensaryName || 'Not specified'}</td><td>{m.quantity ?? 0}</td><td><span className={(m.quantity ?? 0) > 0 ? 'status' : 'low-stock'}>{(m.quantity ?? 0) > 0 ? 'Reported in stock' : 'Out of stock'}</span></td><td>{m.updatedAt?.toDate?.().toLocaleString?.() || '—'}</td></tr>)}</tbody></table></div>{!filtered.length && <Empty title="No medicine stock recorded" text="No matching inventory is available yet. Participating health workers can add verified stock information."/>}</div></Page>
}

function Dispensaries({ profile }: { profile: UserProfile }) {
  const [items, setItems] = useState<any[]>([])
  const [search, setSearch] = useState('')
  const [name, setName] = useState('')
  const [village, setVillage] = useState('')
  const [district, setDistrict] = useState('')
  const [services, setServices] = useState('')
  const [message, setMessage] = useState('')
  useEffect(() => { if (!db) return; return onSnapshot(collection(db, 'dispensaries'), s => setItems(s.docs.map(d => ({ id: d.id, ...d.data() })))) }, [])
  const filtered = items.filter(d => `${d.name} ${d.village} ${d.district} ${d.services}`.toLowerCase().includes(search.toLowerCase()))
  const create = async (e: FormEvent) => { e.preventDefault(); if (!db) return; try { await addDoc(collection(db, 'dispensaries'), { name: name.trim(), village: village.trim(), district: district.trim(), services: services.trim(), createdBy: profile.uid, createdAt: serverTimestamp() }); setName('');setVillage('');setDistrict('');setServices('');setMessage('Dispensary information saved.'); } catch (e: any) { setMessage(e?.message || 'Could not save dispensary. Check health-worker verification.') } }
  return <Page title="Digital dispensaries" sub="Find participating rural healthcare centres and the services they report."><div className="searchbar"><Search size={18}/><input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search by centre, village or district…"/></div>{(profile.role === 'healthWorker' || profile.role === 'admin') && profile.status === 'active' && <form className="panel form-panel stock-form" onSubmit={create}><h3>Register a dispensary</h3><div className="form-row"><input value={name} onChange={e => setName(e.target.value)} placeholder="Centre name" required/><input value={village} onChange={e => setVillage(e.target.value)} placeholder="Village" required/><input value={district} onChange={e => setDistrict(e.target.value)} placeholder="District" required/></div><input value={services} onChange={e => setServices(e.target.value)} placeholder="Services offered (e.g. teleconsultation, screening)"/><button className="btn btn-primary">Save dispensary</button>{message && <p className="form-message">{message}</p>}</form>}<div className="disp-grid">{filtered.map(d => <div className="panel disp-card" key={d.id}><div className="disp-icon"><Home/></div><span className="soft-tag">Registered centre</span><h3>{d.name}</h3><p><MapPin size={14}/> {d.village}, {d.district}</p><p>{d.services || 'Services not listed'}</p></div>)}</div>{!filtered.length && <Empty title="No dispensaries registered yet" text="As participating centres register, their verified details will appear here. No sample locations are displayed."/>}</Page>
}

function Records({ user, profile }: { user: User; profile: UserProfile }) {
  const [records, setRecords] = useState<any[]>([])
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [doctorUid, setDoctorUid] = useState('')
  const [message, setMessage] = useState('')
  const patient = profile.role === 'patient'
  useEffect(() => { if (!db) return; const q = patient ? query(collection(db, 'healthRecords'), where('ownerUid', '==', user.uid)) : query(collection(db, 'healthRecords'), where('sharedWith', 'array-contains', user.uid)); return onSnapshot(q, s => setRecords(s.docs.map(d => ({ id: d.id, ...d.data() })))) }, [user.uid, patient])
  const save = async (e: FormEvent) => { e.preventDefault(); if (!db) return; try { await addDoc(collection(db, 'healthRecords'), { ownerUid: user.uid, ownerName: profile.displayName, title: title.trim(), description: description.trim(), sharedWith: [], createdAt: serverTimestamp() }); setTitle('');setDescription('');setMessage('Record saved privately to your account.') } catch (e: any) { setMessage(e?.message || 'Could not save record.') } }
  const share = async (recordId: string) => { if (!db || !doctorUid.trim()) { setMessage('Enter the verified doctor account UID first.'); return }; try { const doctor = await getDoc(doc(db, 'doctors', doctorUid.trim())); if (!doctor.exists() || doctor.data().verified !== true) { setMessage('That doctor account was not found or is not verified.'); return }; const record = records.find(r => r.id === recordId); const existing = Array.isArray(record?.sharedWith) ? record.sharedWith as string[] : []; const next = existing.includes(doctorUid.trim()) ? existing.filter(id => id !== doctorUid.trim()) : [...existing, doctorUid.trim()]; await updateDoc(doc(db, 'healthRecords', recordId), { sharedWith: next, updatedAt: serverTimestamp() }); setMessage(next.includes(doctorUid.trim()) ? 'Record shared with the verified doctor.' : 'Doctor access removed.'); } catch (e: any) { setMessage(e?.message || 'Could not update sharing permissions.') } }
  return <Page title={patient ? 'My health records' : 'Patient records shared with me'} sub={patient ? 'Your records are private. Share them with a doctor only when you choose.' : 'Only records that a patient has explicitly shared with your account appear here.'}>{patient && <form className="panel form-panel" onSubmit={save}><h3>Add a health note</h3><label>Title</label><input value={title} onChange={e => setTitle(e.target.value)} placeholder="e.g. Previous consultation" required/><label>Details</label><textarea value={description} onChange={e => setDescription(e.target.value)} rows={3} placeholder="Add your own notes. Avoid uploading sensitive documents until secure file storage is configured."/><button className="btn btn-primary">Save private note</button>{message && <p className="form-message">{message}</p>}</form>}{patient && <div className="panel form-panel"><h3>Share a record with your doctor</h3><p className="muted">Ask your doctor for their GramHealth account UID. Only the selected doctor can then read the record.</p><input value={doctorUid} onChange={e => setDoctorUid(e.target.value)} placeholder="Doctor account UID"/><p className="form-message">Select Share on a record below after entering the UID.</p></div>}<div className="panel table-panel"><h3>{patient ? 'Your saved records' : 'Shared records'}</h3>{records.length ? records.map(r => <div className="record-row" key={r.id}><span className="record-icon"><ClipboardList/></span><div><b>{r.title}</b><small>{r.description}</small><small>{r.createdAt?.toDate?.().toLocaleString?.() || 'Recently added'}</small></div>{!patient && <span className="soft-tag">Patient shared</span>}{patient && <button className="text-link" onClick={() => void share(r.id)}>{Array.isArray(r.sharedWith) && r.sharedWith.includes(doctorUid.trim()) ? 'Remove doctor access' : 'Share with doctor'}</button>}</div>) : <Empty title="No records available" text={patient ? 'Your private notes and records will appear here.' : 'Patients have not shared records with your account yet.'}/>}</div></Page>
}

function Assistant({ user, preferredLanguage }: { user: User; preferredLanguage: 'en' | 'hi' | 'te' }) {
  const routeLocation = useLocation()
  const [language, setLanguage] = useState<'en' | 'hi' | 'te'>(preferredLanguage)
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  const [listening, setListening] = useState(false)
  const [messages, setMessages] = useState<{ role: 'user' | 'assistant'; content: string }[]>([])
  const [error, setError] = useState('')
  useEffect(() => { const prefill = (routeLocation.state as any)?.prefill; if (prefill) setInput(prefill) }, [routeLocation.key])
  const changeLanguage = async (value: 'en' | 'hi' | 'te') => { setLanguage(value); if (db) { try { await updateDoc(doc(db, 'users', user.uid), { preferredLanguage: value, updatedAt: serverTimestamp() }) } catch { setError('Language changed for this session, but could not save your preference.') } } }
  const send = async (value = input) => {
    if (!value.trim() || busy) return
    const updated = [...messages, { role: 'user' as const, content: value.trim() }]
    setMessages(updated); setInput(''); setBusy(true); setError('')
    try {
      const idToken = await user.getIdToken()
      const response = await fetch(`${import.meta.env.VITE_API_URL || 'http://localhost:8000'}/api/assistant`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${idToken}` }, body: JSON.stringify({ message: value.trim(), language, history: updated.slice(-8) }) })
      if (!response.ok) throw new Error('The assistant service is unavailable. Check that the backend and AI API key are configured.')
      const data = await response.json()
      setMessages(prev => [...prev, { role: 'assistant', content: data.reply }]); if ('speechSynthesis' in window) { window.speechSynthesis.cancel(); const utterance = new SpeechSynthesisUtterance(data.reply); utterance.lang = localeFor(language); window.speechSynthesis.speak(utterance) }
    } catch (e: any) { setError(e?.message || 'Unable to contact the assistant.'); }
    finally { setBusy(false) }
  }
  const speak = (text: string) => { if (!('speechSynthesis' in window)) { setError('Text-to-speech is not supported in this browser.'); return }; window.speechSynthesis.cancel(); const utterance = new SpeechSynthesisUtterance(text); utterance.lang = localeFor(language); window.speechSynthesis.speak(utterance) }
  const voice = () => {
    const Recognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition
    if (!Recognition) { setError('Speech recognition is not supported in this browser. Use Chrome or type your message.'); return }
    const recognition = new Recognition(); recognition.lang = localeFor(language); recognition.interimResults = false; recognition.maxAlternatives = 1
    recognition.onresult = (event: any) => { const transcript = event.results[0][0].transcript; setInput(transcript); setListening(false); void send(transcript) }
    recognition.onerror = () => { setListening(false); setError('Could not recognise speech. Check microphone permission and try again.') }
    recognition.onend = () => setListening(false)
    setListening(true); recognition.start()
  }
  return <Page title="AI health assistant" sub="Ask in English, Hindi or Telugu by typing or speaking. The assistant provides general information, not a medical diagnosis."><div className="assistant-layout"><div className="panel chat-panel"><div className="chat-head"><div className="assistant-icon"><MessageCircle/></div><div><b>GramHealth Assistant</b><small><span className="live-dot"/> AI support · Not a doctor</small></div><select value={language} onChange={e => void changeLanguage(e.target.value as 'en' | 'hi' | 'te')}>{Object.entries(languageNames).map(([k,v]) => <option key={k} value={k}>{v}</option>)}</select></div>
    <div className="chat-messages">{messages.length === 0 && <div className="assistant-welcome"><b>Namaste! How can I help?</b><p>Tell me what you need help with. I can explain general precautions, help you prepare for a consultation or help you find care. I cannot diagnose, prescribe or replace a doctor.</p></div>}{messages.map((m,i) => <div className={`bubble ${m.role === 'user' ? 'you' : 'ai'}`} key={i}>{m.content}{m.role === 'assistant' && <button className="speak-btn" onClick={() => speak(m.content)}>🔊 Listen</button>}</div>)}{busy && <div className="bubble ai">Thinking…</div>}</div>
    <div className="suggestions">{(language === 'te' ? ['డాక్టర్‌ను కనుగొనండి','జాగ్రత్తలు ఏమిటి?','నా అపాయింట్‌మెంట్ రద్దయింది. ఇప్పుడు ఏమి చేయాలి?'] : language === 'hi' ? ['मेरे पास डॉक्टर खोजें','मुझे क्या सावधानियाँ रखनी चाहिए?','मेरी अपॉइंटमेंट रद्द हो गई है, अब क्या करूँ?'] : ['Find a doctor near me','What precautions should I take?','My appointment was cancelled. What should I do?']).map(s => <button key={s} onClick={() => void send(s)}>{s}</button>)}</div>
    <div className="chat-input"><button className={`mic-btn ${listening ? 'listening' : ''}`} onClick={voice} title="Speak"><Mic size={19}/></button><input value={input} onChange={e => setInput(e.target.value)} onKeyDown={e => e.key === 'Enter' && void send()} placeholder={language === 'te' ? 'మీ సందేశాన్ని టైప్ చేయండి లేదా మాట్లాడండి…' : language === 'hi' ? 'अपना संदेश लिखें या बोलें…' : 'Type or speak your message…'}/><button className="send-btn" disabled={busy} onClick={() => void send()}>Send <ArrowRight size={15}/></button></div>{error && <div className="form-message">{error}</div>}<small className="disclaimer">Your message is processed by the configured AI provider and is not saved to your GramHealth Firestore account. Avoid sharing Aadhaar, passwords, OTPs or identifying details. For severe breathing difficulty, chest pain, unconsciousness, stroke symptoms or another emergency, seek immediate medical help. In India, call 112.</small>
  </div><aside className="panel assistant-side"><h3>How the assistant helps</h3><QuickLink to="/doctors" icon={<Stethoscope/>} title="Find verified doctors" desc="Browse available professionals"/><QuickLink to="/appointments" icon={<CalendarDays/>} title="Appointments" desc="Book or reschedule a consultation"/><div className="notice compact"><Languages size={18}/>Selected response language: {languageNames[language]}</div><p className="muted">If an appointment is cancelled, the assistant can provide general information and help you arrange another consultation. It cannot replace the cancelled doctor's assessment.</p></aside></div></Page>
}

function AdminPanel() {
  const [pending, setPending] = useState<any[]>([])
  const [message, setMessage] = useState('')
  useEffect(() => { if (!db) return; return onSnapshot(query(collection(db, 'users'), where('status', '==', 'pending')), s => setPending(s.docs.map(d => ({ uid: d.id, ...d.data() })))) }, [])
  const approve = async (u: any) => { if (!db) return; try { await updateDoc(doc(db, 'users', u.uid), { status: 'active' }); if (u.role === 'doctor') await updateDoc(doc(db, 'doctors', u.uid), { verified: true }); if (u.role === 'healthWorker') await updateDoc(doc(db, 'healthWorkers', u.uid), { verified: true }); setMessage(`${u.displayName} approved.`) } catch (e: any) { setMessage(e?.message || 'Approval failed. Ensure your account has admin permissions.') } }
  return <Page title="Provider verification" sub="Review doctor and health worker registrations before enabling professional features."><div className="panel table-panel">{pending.length ? pending.map(u => <div className="appointment-row" key={u.uid}><span className="doctor-avatar"><UserRound/></span><div className="appointment-info"><b>{u.displayName}</b><small>{u.role} · {u.phoneNumber}{u.professionalInfo?.qualification ? ` · ${u.professionalInfo.qualification}` : ''}{u.professionalInfo?.registrationNumber ? ` · Reg: ${u.professionalInfo.registrationNumber}` : ''}</small></div><button className="btn btn-primary" onClick={() => approve(u)}>Approve</button></div>) : <Empty title="No pending requests" text="New doctor and health worker registrations will appear here."/>}</div>{message && <p className="form-message">{message}</p>}</Page>
}
