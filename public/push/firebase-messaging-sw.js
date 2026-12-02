// Firebase Cloud Messaging worker for Faxton Rentals web/PWA.
importScripts("https://www.gstatic.com/firebasejs/10.14.1/firebase-app-compat.js");
importScripts("https://www.gstatic.com/firebasejs/10.14.1/firebase-messaging-compat.js");

firebase.initializeApp({
  apiKey: "AIzaSyCsF-Ww6ZJOKl9gkyy20kUI00NM6m3MNX4",
  authDomain: "faxton-rentals-staging.firebaseapp.com",
  projectId: "faxton-rentals-staging",
  storageBucket: "faxton-rentals-staging.firebasestorage.app",
  messagingSenderId: "287549889482",
  appId: "1:287549889482:web:b6bfdcc9a588fe63b40d33",
});

const messaging = firebase.messaging();
messaging.onBackgroundMessage((payload) => {
  const title = payload.notification?.title || "Faxton Rentals";
  const options = {
    body: payload.notification?.body || "You have a new notification.",
    icon: "/assets/mark.svg",
    badge: "/icons/icon-192.png",
    tag: "faxton-update",
    data: { url: payload.data?.url || "/app/#/notifications" },
  };
  return self.registration.showNotification(title, options);
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = new URL(event.notification.data?.url || "/app/", self.location.origin).href;
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(async (clients) => {
      const existing = clients.find((client) => client.url.startsWith(self.location.origin));
      if (existing) {
        await existing.focus();
        if ("navigate" in existing) await existing.navigate(target);
      } else {
        await self.clients.openWindow(target);
      }
    })
  );
});
