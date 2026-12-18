import { doc, serverTimestamp, setDoc } from 'firebase/firestore'
import { getToken } from 'firebase/messaging'
import { db, getBrowserMessaging } from './firebase'

export async function enablePushNotifications(uid: string) {
  if (!db) throw new Error('Firebase is not configured.')
  if (!('Notification' in window)) throw new Error('This browser does not support notifications.')
  const permission = await Notification.requestPermission()
  if (permission !== 'granted') throw new Error('Notification permission was not granted.')
  const messaging = await getBrowserMessaging()
  if (!messaging) throw new Error('Firebase messaging is not supported in this browser.')
  const vapidKey = import.meta.env.VITE_FIREBASE_VAPID_KEY
  if (!vapidKey) throw new Error('Add VITE_FIREBASE_VAPID_KEY from Firebase Console > Cloud Messaging > Web Push certificates.')
  const registration = await navigator.serviceWorker.register('/firebase-messaging-sw.js')
  const token = await getToken(messaging, { vapidKey, serviceWorkerRegistration: registration })
  if (!token) throw new Error('Could not create a notification token.')
  await setDoc(doc(db, 'users', uid, 'fcmTokens', token), { token, updatedAt: serverTimestamp() })
  return true
}
