// Service worker for push notifications in the web app (iPhone home-screen app, desktop and Android browsers).
// Firebase shows each notification while the app is closed; tapping one opens the app on that shift.
// The Firebase config arrives in the registration URL (?config=...), set by lib/push.ts.

// Registered before Firebase's own handler so this one decides where a tap goes.
self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const payload = event.notification.data && event.notification.data.FCM_MSG
  const data = (payload && payload.data) || {}
  const url = new URL('/', self.location.origin)
  if (data.shiftId) url.searchParams.set('shift', data.shiftId)

  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((windows) => {
      const open = windows.find((w) => new URL(w.url).origin === self.location.origin)
      if (open) {
        open.postMessage({ type: 'push-tapped', data })
        return open.focus()
      }
      return self.clients.openWindow(url.href)
    }),
  )
})

importScripts('https://www.gstatic.com/firebasejs/12.16.0/firebase-app-compat.js')
importScripts('https://www.gstatic.com/firebasejs/12.16.0/firebase-messaging-compat.js')

const config = JSON.parse(new URL(self.location.href).searchParams.get('config') || '{}')
firebase.initializeApp(config)
firebase.messaging()
