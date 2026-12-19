import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { Link, NavLink, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { ArrowRight, CalendarDays, ClipboardList, Clock3, HeartPulse, Home, Languages, LogOut, MapPin, Menu, MessageCircle, Mic, Pill, Search, ShieldCheck, Stethoscope, UserRound, X } from 'lucide-react'
import { MapContainer, Marker, Popup, TileLayer, useMap } from 'react-leaflet'
import L from 'leaflet'
import markerIconUrl from 'leaflet/dist/images/marker-icon.png'
import markerShadowUrl from 'leaflet/dist/images/marker-shadow.png'
import 'leaflet/dist/leaflet.css'
import type { Appointment, DoctorProfile, UserProfile, UserRole } from './types'

const languageNames = { en: 'English', hi: 'हिन्दी', te: 'తెలుగు' } as const
const localeFor = (language: string) => language === 'hi' ? 'hi-IN' : language === 'te' ? 'te-IN' : 'en-IN'
const mapMarkerIcon = new L.Icon({ iconUrl: markerIconUrl, shadowUrl: markerShadowUrl, iconSize: [25, 41], iconAnchor: [12, 41], popupAnchor: [1, -34] })

type User = { uid: string }
const db = {}

// Browser-only demo store. No Firebase calls or authentication.
type Ref = { path: string; id?: string; filters?: Filter[] }
type Filter = { field: string; op: string; value: any }
type Row = Record<string, any>
const storageKey = 'gramhealth-fictional-demo-v1'
const seed: Record<string, Record<string, Row>> = {
  doctors: {'demo-doctor': {displayName:'Demo Doctor', specialty:'General Practice', qualification:'Sample profile', verified:true, isOnline:true, location:{latitude:17.385,longitude:78.4867}, locationUpdatedAt:Date.now()}},
  medicines: {sample:{name:'Sample medicine A',quantity:20,dispensaryName:'Demo Care Centre',category:'General',updatedAt:Date.now()}},
  dispensaries: {sample:{name:'Demo Care Centre',village:'Sample village',district:'Sample district',services:'Demonstration only'}},
  healthRecords: {sample:{ownerUid:'demo-patient',ownerName:'Demo Patient',title:'Sample health note',description:'Fictional record',sharedWith:['demo-doctor'],createdAt:Date.now()}},
  appointments: {}, users: {}, healthWorkers: {}
}
let store: typeof seed = structuredClone(seed)
try { const saved = localStorage.getItem(storageKey); if (saved) store = JSON.parse(saved) } catch { /* use memory */ }
const listeners = new Set<() => void>()
function persist() { try { localStorage.setItem(storageKey, JSON.stringify(store)) } catch { /* memory fallback */ }; listeners.forEach(fn => fn()) }
function collection(_db: unknown, ...parts: string[]): Ref { return {path:parts.join('/')} }
function doc(_db: unknown, path: string, id: string): Ref { return {path,id} }
function where(field: string, op: string, value: any): Filter { return {field,op,value} }
function query(ref: Ref, ...filters: Filter[]): Ref { return {...ref,filters} }
function serverTimestamp() { return Date.now() }
const Timestamp = {fromDate: (d: Date) => d.getTime()}
function hydrate(row: Row): Row { return Object.fromEntries(Object.entries(row).map(([k,v]) => [k, (k.endsWith('At') && typeof v === 'number') ? {toDate:()=>new Date(k === 'locationUpdatedAt' ? Date.now() : v)} : v])) }
function snapshot(ref: Ref): any {
 const rows = store[ref.path] || {}
 const make = (id: string, row?: Row) => ({id,exists:()=>!!row,data:()=>hydrate(row || {})})
 if (ref.id !== undefined) return make(ref.id,rows[ref.id])
 const docs = Object.entries(rows).filter(([,r]) => (ref.filters || []).every(f => f.op === 'array-contains' ? Array.isArray(r[f.field]) && r[f.field].includes(f.value) : r[f.field] === f.value)).map(([id,r])=>make(id,r))
 return {docs,size:docs.length,empty:!docs.length}
}
function onSnapshot(ref: Ref, cb: (s: {docs: {id:string;data:()=>Row}[];size:number;exists:()=>boolean;data:()=>Row})=>void, _error?: ()=>void) { const run=()=>cb(snapshot(ref)); listeners.add(run); run(); return ()=>{listeners.delete(run)} }
async function getDoc(ref: Ref) { return snapshot(ref) as {exists:()=>boolean;data:()=>Row} }
async function getDocs(ref: Ref) { return snapshot(ref) as {docs:{id:string;data:()=>Row}[];size:number;empty:boolean} }
async function setDoc(ref: Ref, data: Row, options?: {merge:boolean}) { const rows=store[ref.path] ||= {}; const id=ref.id!; rows[id]={...(options?.merge ? rows[id] : {}),...data}; persist() }
async function updateDoc(ref: Ref,data: Row) { await setDoc(ref,data,{merge:true}) }
