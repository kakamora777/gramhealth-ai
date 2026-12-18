import { onSchedule } from 'firebase-functions/v2/scheduler'
import { initializeApp } from 'firebase-admin/app'
import { getFirestore, Timestamp } from 'firebase-admin/firestore'
import { getMessaging } from 'firebase-admin/messaging'

initializeApp()
const db = getFirestore('default')

// Runs every five minutes. Appointment reminders are stored in Firestore and
// sent as browser push notifications when the user has enabled notifications.
export const sendAppointmentReminders = onSchedule('every 5 minutes', async () => {
  const now = Date.now()
  const upperBound = Timestamp.fromMillis(now + 24 * 60 * 60 * 1000)
  const lowerBound = Timestamp.fromMillis(now)
  const appointments = await db.collection('appointments')
    .where('status', '==', 'confirmed')
    .where('startsAt', '>', lowerBound)
    .where('startsAt', '<=', upperBound)
    .get()

  for (const appointmentDoc of appointments.docs) {
    const appointment = appointmentDoc.data()
    const startMillis = appointment.startsAt.toMillis()
    const minutesRemaining = Math.floor((startMillis - now) / 60000)
    const dueReminder = [24 * 60, 6 * 60, 60].find((minutes) =>
      minutesRemaining <= minutes && minutesRemaining > minutes - 6
    )
    if (!dueReminder) continue

    const sent: number[] = appointment.remindersSent || []
    if (sent.includes(dueReminder)) continue
    const recipients = [appointment.patientId, appointment.doctorId].filter(Boolean)
    for (const uid of recipients) {
      const notification = {
        title: 'Upcoming GramHealth appointment',
        body: `Your appointment with ${uid === appointment.patientId ? appointment.doctorName : appointment.patientName} is in ${dueReminder >= 60 ? `${dueReminder / 60} hour(s)` : `${dueReminder} minutes`}.`,
        appointmentId: appointmentDoc.id,
        minutesBefore: dueReminder,
        read: false,
        createdAt: Timestamp.now(),
      }
      await db.collection('notifications').doc(uid).collection('items').add(notification)
      const tokens = await db.collection('users').doc(uid).collection('fcmTokens').get()
      if (!tokens.empty) {
        const tokenValues = tokens.docs.map((d) => d.id)
        try {
          await getMessaging().sendEachForMulticast({
            tokens: tokenValues,
            notification: { title: notification.title, body: notification.body },
            data: { appointmentId: appointmentDoc.id, url: '/' },
          })
        } catch (error) {
          console.error('FCM delivery failed for user', uid, error)
        }
      }
    }
    await appointmentDoc.ref.update({ remindersSent: [...sent, dueReminder] })
  }
})
