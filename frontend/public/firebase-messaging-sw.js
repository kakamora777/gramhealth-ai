/* Replace these placeholders with the same Firebase web-app values from frontend/.env.
   This file is required only for background browser push notifications. */
importScripts('https://www.gstatic.com/firebasejs/11.1.0/firebase-app-compat.js')
importScripts('https://www.gstatic.com/firebasejs/11.1.0/firebase-messaging-compat.js')
firebase.initializeApp({
  apiKey: 'YOUR_FIREBASE_API_KEY',
  authDomain: 'YOUR_PROJECT_ID.firebaseapp.com',
  projectId: 'YOUR_PROJECT_ID',
  storageBucket: 'YOUR_PROJECT_ID.firebasestorage.app',
  messagingSenderId: 'YOUR_MESSAGING_SENDER_ID',
  appId: 'YOUR_FIREBASE_APP_ID',
})
const messaging = firebase.messaging()
messaging.onBackgroundMessage(payload => {
  const title = payload.notification?.title || 'GramHealth reminder'
  const options = { body: payload.notification?.body || 'You have an upcoming healthcare appointment.', icon: '/favicon.svg', data: payload.data || {} }
  self.registration.showNotification(title, options)
})
self.addEventListener('notificationclick', event => {
  event.notification.close()
  event.waitUntil(clients.openWindow('/'))
})
