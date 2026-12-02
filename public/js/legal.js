// Terms of Use, Privacy Policy and License, readable by anyone (also from the sign-up page and the footer).
// IMPORTANT FOR THE OWNER: this text describes how the product really works today, written in plain English for Nigeria.
// It is NOT legal advice. Have a Nigerian lawyer review and approve it before launch, and set SUPPORT_EMAIL in js/fx.js.
import { icon, logo, esc } from "./ui.js";
import { SUPPORT_EMAIL } from "./fx.js";

const UPDATED = "10 October 2026";
const CO = "Faxton Rentals Inc.";
const MAIL = `<a class="rf-link" href="mailto:${esc(SUPPORT_EMAIL)}">${esc(SUPPORT_EMAIL)}</a>`;
const ul = (items) => `<ul>${items.map((i) => `<li>${i}</li>`).join("")}</ul>`;

// ============================== Terms of Use ==============================
const TERMS_SUM = [
  "Faxton Rentals is a marketplace. We connect renters with homes, owners, agencies and agents. We are not the landlord unless a listing says so.",
  "Viewings, applications and offers are requests. A tenancy only starts when you and the owner both sign an agreement.",
  "Pay only into the bank account shown in the app or agreed with the owner, and only after you’ve seen the home and its papers.",
  "Be honest and respectful. We can remove content and suspend accounts that break these terms.",
];
const TERMS = [
  [
    "About Faxton Rentals",
    `<p>Faxton Rentals (“Faxton”, “we”, “us”) is an online marketplace, available as a website and as apps for Android, iPhone, Windows and Mac. It helps people find homes to rent in Nigeria, book viewings, message and call owners and agents, make rent offers, apply to rent, and keep their tenancy papers and payment records in one place.</p><p>The service is run by ${CO} Unless a listing clearly says otherwise, we do not own, manage or rent out the homes on the platform, and we are not a party to any tenancy agreement between a renter and an owner, agency or agent.</p>`,
  ],
  [
    "Who can use it, and your account",
    `<p>You must be at least 18 and able to make a binding contract. Give us accurate details, including where you live, and keep them up to date.</p>${ul(["You can sign up as a renter, home owner, agency or agent, with an email and password or with Google.", "Agencies and agents must pass our verification checks before they can list homes. We may ask for business documents.", "You are responsible for what happens under your account. Keep your password private. You can also turn on App lock (fingerprint, face or screen lock) in Settings.", "Tell us at once if you think someone else has used your account. You can reset your password any time from Settings.", "One person, one account. We may suspend or ban accounts that break these terms or put others at risk."])}`,
  ],
  [
    "Listings and the information you see",
    `<p>Owners, agencies and agents are responsible for their listings: the photos, videos, prices, fees, availability and descriptions. We review listings before they go live, but we cannot check every detail, so please look carefully and ask questions.</p><p>Some figures on Faxton are estimates that help you plan: the “true cost of renting” (agency and legal fees are usually shown at market rates unless the agent has set them), neighbourhood ratings, commute times and flood or power notes. They are guides, not promises. The agent confirms the final figures in your agreement. Map data comes from OpenStreetMap contributors.</p>`,
  ],
  [
    "Viewings and staying safe",
    `<p>Booking a viewing sends a request to the agent. The viewing is only on once the agent confirms it. You can cancel a request that has not been confirmed, and ask to move a viewing, from your Viewings page.</p>${ul(["View homes in daylight, tell someone where you are going, and bring someone with you if you can.", "Our safety tools (sharing the details with a trusted contact, check-in and check-out, and the Emergency button) are there to help. They do not replace the police or emergency services. In an emergency in Nigeria call 112.", "If you use check-in, we may record the time and, if you allow it, your location, and show them to you, your trusted contact and the Faxton team.", "You attend viewings at your own risk. Faxton is not responsible for what happens at a property or between people who meet through the platform, to the extent the law allows."])}<p>Never pay cash, a deposit or any fee before you have seen the home and its documents.</p>`,
  ],
  [
    "Applications and offers",
    `<p>An application is a request to rent. It is not a tenancy agreement and no payment is taken when you apply. When you apply, the owner, agency or agent can see what you submit, including your contact details, employment details and the ID or proof of income you attach. Only share documents you are happy for them to see.</p><p>An offer proposes a different yearly rent. The owner can accept, counter or decline, and each side’s steps are recorded. An accepted offer sets the rent for your application, but it is still not a tenancy: that starts only when the agreement is signed by you and the owner.</p>`,
  ],
  [
    "Payments by bank transfer",
    `<p>Faxton does not run an online payment gateway today. Rent, deposits and fees are paid by <b>bank transfer</b> to the account shown on the Payments page or agreed with the owner or agent.</p>${ul(["“I’ve paid” is a message from you, not a payment. Your payment is only recorded as confirmed when the owner, agency or Faxton matches the transfer to the bank account and marks it confirmed.", "A receipt from Faxton records that confirmation. It does not replace the tenancy agreement or any receipt the owner must give you under the law.", "Only pay into the account shown in the app or agreed with the owner. Faxton will never ask you to pay into a personal account by chat, phone or social media. Report anyone who does.", "Money you pay for rent, deposits and service charges is between you and the owner. Refunds, including the return of a caution deposit, are governed by your tenancy agreement.", "We plan to add card payments. When we do, we will tell you and publish any extra terms before you use them."])}`,
  ],
  [
    "Messages, calls and what you post",
    `<p>You can message and call other users about homes on the platform. Be respectful. Do not harass, threaten, deceive or spam anyone. Calls travel directly between the people on the call; if you record a call, everyone is told and the recording stays on your device. You are responsible for following the recording laws where you live.</p><p>You keep ownership of what you post (photos, videos, descriptions, messages, documents). By posting it you let us store, show and send it as needed to run the service, and you promise you have the right to share it. We may remove content that breaks these terms or the law. You can block or report anyone from a chat or profile, and our team reviews reports.</p>`,
  ],
  [
    "What you must not do",
    ul([
      "Post false, misleading, illegal or offensive content, or a listing for a home you are not allowed to rent out.",
      "Pretend to be someone else, or claim to be verified when you are not.",
      "Take money from people for a home that does not exist or is not yours to rent.",
      "Scrape, copy or resell the service, or try to break, overload or bypass its security.",
      "Use the service to harass people, spread malware, or break the law.",
    ]),
  ],
  [
    "Fees",
    `<p>At the time of writing, Faxton does not charge renters to search, save homes, book viewings or apply. Agency, legal, service and caution fees shown on a listing are set and charged by the owner or agent, not by Faxton, unless the listing says otherwise. If we introduce fees we will tell you first.</p>`,
  ],
  [
    "Suspending or closing accounts",
    `<p>You can ask to delete your account in Settings, under Account and security. Our team reviews each request, which takes about a day, and you can cancel before it is approved. We may suspend or remove accounts, listings or content that break these terms, put people at risk, or that the law requires us to remove. Some records, such as payment confirmations, safety reports and messages needed to resolve a dispute, may be kept where we have a good reason or a legal duty to.</p>`,
  ],
  [
    "Our responsibility",
    `<p>We work hard to keep Faxton running and accurate, but the service is provided “as is”. The law does not allow us to exclude everything, and nothing here limits rights you have under Nigerian consumer law. Beyond that, and to the extent the law allows, Faxton is not responsible for: dealings between users (including rent or deposits you pay to others), the accuracy of listings, what happens at viewings, or losses from the service being unavailable. If we are found responsible for a loss, our total liability to you is limited to the amount you paid Faxton in the previous 12 months, or ₦50,000 if you paid us nothing.</p>`,
  ],
  [
    "Changes to these terms",
    `<p>We may update these terms as the product grows. We will show the date at the top and, for important changes, tell you in the app. If you keep using Faxton after a change, you accept the new terms.</p>`,
  ],
  [
    "Governing law and disputes",
    `<p>These terms are governed by the laws of the Federal Republic of Nigeria. If something goes wrong, please contact us first so we can try to put it right. If we cannot, the courts of Lagos State have jurisdiction, without taking away any right you have to go to a court where you live.</p>`,
  ],
  [
    "Contact us",
    `<p>Questions about these terms? Use “New support request” in the Help centre, or email ${MAIL}.</p>`,
  ],
];

// ============================== Privacy Policy ==============================
const PRIVACY_SUM = [
  "We collect what we need to run your account, connect you with owners and agents, keep viewings and payments safe, and help you when something goes wrong.",
  "We do not sell your personal data and we do not show advertising.",
  "Your data is kept with Google Firebase. Other users only see what a conversation, listing, application or payment needs.",
  "Under the Nigeria Data Protection Act 2023 you can download a copy of your data yourself in Settings > Account and security after confirming it’s you, or contact us to see, correct or delete it, and you can complain to the regulator.",
];
const PRIVACY = [
  [
    "Who we are",
    `<p>${CO} (“Faxton”) runs the Faxton Rentals website and apps and decides how your personal data is used (the “data controller” under the Nigeria Data Protection Act 2023, “NDPA”). You can reach us about your data at ${MAIL}.</p>`,
  ],
  [
    "What we collect",
    `<p>Only what the features need:</p>${ul(["<b>Your account:</b> name, email, phone number, photo, city and country, account type (renter, home owner, agency or agent), and your preferences (areas, budget, theme, notification and privacy choices).", "<b>Sign-in:</b> handled by Google Firebase Authentication, with email and password or Google. We never see or store your password. If you sign in with Google, we only use your Google profile picture if you choose to.", "<b>Using the service:</b> homes you save, viewings you request (with date, time, tour type, notes, and, if you use them, your trusted contact’s name and phone, check-in and check-out times and location), applications (name, phone, move-in date, occupants, employment, income range, and the ID or proof of income you attach), rent offers, and your messages and call history (not the call audio or video).", "<b>Payments:</b> the amount, date, bank reference, note and any screenshot or receipt you send when you tell us you’ve paid, and whether it was confirmed. We do not see or store your bank login or card details.", "<b>Documents:</b> files you add under My documents, stored privately in your account.", "<b>Help and safety:</b> support requests, suggestions, and reports about other users.", "<b>For agencies and agents:</b> business details used for verification, such as company name, registration number and support email.", "<b>On your device:</b> see “Cookies and what stays on your device” below."])}`,
  ],
  [
    "Why we use it, and our legal basis",
    `<p>We use your data to: run your account and the features you ask for (performance of our contract with you); keep the platform and people safe, prevent fraud, and handle reports (our legitimate interests and, where the law requires, a legal obligation); verify agencies and agents; answer your questions; and, where you choose to switch something on (like location for check-in, or sharing your phone number), because you agreed. You can withdraw that agreement at any time by switching the feature off.</p>`,
  ],
  [
    "Who can see it",
    ul([
      "<b>Owners, agencies and agents</b> see what is needed to deal with you: your name and photo, your messages, your viewing requests, and, for an application, the details and documents you submit. They see your phone number only if you give it to them or switch on sharing in Settings, Privacy.",
      "<b>Your trusted contact</b> receives only the message you choose to send them from the Viewings page.",
      "<b>The Faxton team</b> (admins and support) can see what they need to run the platform, verify accounts, review payments and reports, and help you.",
      "<b>Other users</b> see your public profile card: name, photo, short “about” line, city and whether you are verified.",
      "<b>Service providers</b> that run the product for us: Google (Firebase Authentication, Firestore database and hosting, Google sign-in), OpenStreetMap services for maps and nearby places, and relay servers that help calls connect. They process data only to provide those services.",
      "<b>The authorities</b>, if the law requires it or to protect someone’s safety.",
    ]) + `<p>We do not sell your personal data.</p>`,
  ],
  [
    "Calls, camera, microphone and location",
    `<p>We ask for these permissions only when you use a feature that needs them: the microphone and camera for calls, and location when you check in to a viewing, raise an emergency, or pin a home on a map. You can turn them off in your browser or phone settings. Calls go directly between the people on the call; our servers handle only the connection details. If you record a call, the file is saved on your own device.</p>`,
  ],
  [
    "Cookies and what stays on your device",
    `<p>We do not use advertising or tracking cookies. To work, the app keeps small items in your browser or app storage: your sign-in session (Firebase), your theme, the last homes you looked at (so pages open fast), application drafts, your trusted contact for viewings, and whether App lock is on. These stay on your device and you can clear them in your browser or app settings, which will sign you out. Video tours may load from YouTube or Vimeo, and those services may set their own cookies when you press play. Map tiles load from OpenStreetMap, which sees your IP address like any website you visit.</p>`,
  ],
  [
    "Where your data is kept, and moving it abroad",
    `<p>Your data is stored with Google Firebase. Google’s servers may be outside Nigeria. When data is transferred abroad we rely on safeguards that the NDPA allows, such as the provider’s contractual commitments and security standards. Access rules in our database mean people can only read data they are allowed to see.</p>`,
  ],
  [
    "How long we keep it",
    `<p>We keep your data while your account is open. When you ask to delete your account, our team reviews it (about a day) and then removes your profile, saved homes, messages and documents. We may keep certain records for longer when there is a good reason or a legal duty: for example, payment confirmations, reports about safety or fraud, and information needed to settle a dispute. Backups are cleared on a regular cycle.</p>`,
  ],
  [
    "Keeping it safe",
    `<p>We use encrypted connections, database access rules, verified accounts for owners, agents and agencies, and limits on who on our team can see what. No system is perfectly secure. Choose a strong password, turn on App lock, and tell us at once if you think your account was used by someone else.</p>`,
  ],
  [
    "Your rights under the NDPA",
    `<p>You can ask to: see the personal data we hold about you; have it corrected; have it deleted; limit or object to how we use it; receive it in a portable format; and withdraw your consent. You can also complain to the Nigeria Data Protection Commission (NDPC).</p>${ul(["Edit your details any time in Settings, Profile.", "Switch sharing and alerts on or off in Settings, Privacy and Notifications.", "Download a copy of your data yourself in Settings > Account and security, after confirming it’s you (the file is made on your own device); or contact us. You can also delete your account there.", `For anything else, email ${MAIL} and we will reply within 30 days.`])}`,
  ],
  [
    "Children",
    `<p>Faxton Rentals is not meant for anyone under 18, and we do not knowingly collect data from children. If you think a child has given us data, tell us and we will remove it.</p>`,
  ],
  [
    "Changes and contact",
    `<p>We will update this page if our practices change and show the date at the top. For important changes we will tell you in the app. Questions? Email ${MAIL} or use “New support request” in the Help centre.</p>`,
  ],
];

// ============================== License ==============================
const LICENSE_SUM = [
  "The Faxton Rentals name, logo, design and software belong to " + CO,
  "You may use the service for yourself. You may not copy or resell it.",
  "You keep what you post. You let us show it so the service works.",
  "Faxton is built with open-source software. Their licences are listed below.",
];
const LICENSE = [
  [
    "Copyright",
    `<p>© 2026 ${CO} All rights reserved. The Faxton Rentals name, logo, design, text and software are owned by ${CO} or used with permission.</p>`,
  ],
  [
    "Your licence to use the service",
    `<p>We give you a personal, non-exclusive, non-transferable, revocable licence to use the Faxton Rentals website and apps to find homes, book viewings, talk to owners and agents, apply and manage your tenancy. You may not copy, sell, rent out, reverse engineer, scrape or build a competing service from it.</p>`,
  ],
  [
    "Content you add",
    `<p>You keep ownership of the photos, videos, descriptions, messages and documents you add. By posting them you give us a licence to store, display and send them as needed to run the service (for example, showing a listing to renters, or sending an application to an owner). You promise you have the right to share them. This licence ends when you delete the content or your account, except where copies are needed for the reasons in the Privacy Policy.</p>`,
  ],
  [
    "Open-source software and fonts",
    ul([
      "Firebase JavaScript SDK (Apache License 2.0)",
      "Leaflet (BSD 2-Clause)",
      "Capacitor (MIT) and Electron (MIT) for the mobile and desktop apps",
      "Inter and Inter Tight fonts (SIL Open Font License 1.1)",
    ]) + `<p>Each is used under its own licence, which you can read at the project’s website.</p>`,
  ],
  [
    "Maps",
    `<p>Map data © OpenStreetMap contributors, available under the Open Database Licence (ODbL).</p>`,
  ],
  [
    "Trademarks",
    `<p>Other names and logos, including Google, Apple, Windows, Android, YouTube and Vimeo, belong to their owners and are used only to describe where the app runs or where content comes from.</p>`,
  ],
  ["Contact", `<p>For licensing or copyright questions, email ${MAIL}.</p>`],
];

const DOCS = {
  terms: [
    "Terms of Use",
    TERMS,
    TERMS_SUM,
    "The rules for using Faxton Rentals, in plain English.",
  ],
  privacy: [
    "Privacy Policy",
    PRIVACY,
    PRIVACY_SUM,
    "What we collect, why, who sees it, and your rights.",
  ],
  license: ["License", LICENSE, LICENSE_SUM, "Who owns what, and the open-source we build on."],
};
const slug = (s) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

export function legalPage(ctx, which) {
  const [title, secs, sum, lead] = DOCS[which] || DOCS.terms;
  const tabs = [
    ["terms", "Terms of Use"],
    ["privacy", "Privacy Policy"],
    ["license", "License"],
  ];
  const html = `<main class="rf-lg"><header class="rf-lg-head"><div class="rf-lg-in">${logo()}<div class="rf-lg-btns"><button type="button" class="btn sm" id="lgBack">${icon("left", 16)} Back</button><button type="button" class="btn sm" id="lgPrint">${icon("doc", 16)} Print</button></div></div></header>
    <div class="rf-lg-in rf-lg-body"><nav class="rf-seg rf-lg-tabs" aria-label="Legal pages">${tabs.map(([k, l]) => `<a class="${k === which ? "on" : ""}" href="#/${k}" ${k === which ? 'aria-current="page"' : ""}>${l}</a>`).join("")}</nav>
    <div class="rf-lg-grid"><aside class="rf-lg-toc" aria-label="On this page"><b>On this page</b><ol>${secs.map(([h], i) => `<li><a href="#/${which}" data-jump="${slug(h)}">${esc(h)}</a></li>`).join("")}</ol></aside>
    <article class="rf-lg-doc"><span class="rf-eyebrow">Legal</span><h1 class="rf-h1">${title}</h1><p class="rf-sub">${lead} Last updated ${UPDATED}.</p>
      <div class="rf-lg-sum"><b>The short version</b>${ul(sum)}</div>
      ${secs.map(([h, t], i) => `<section id="lg-${slug(h)}"><h2><span>${i + 1}</span>${esc(h)}</h2>${t}</section>`).join("")}
      <div class="rf-lg-end"><p>Still have a question? Email ${MAIL} or open the <a class="rf-link" href="#/help">Help centre</a>.</p></div></article></div></div></main>`;
  return {
    full: true,
    title,
    html,
    mount(root) {
      root.querySelector("#lgBack").onclick = () =>
        history.length > 1 ? history.back() : ctx.go("#/");
      root.querySelector("#lgPrint").onclick = () => window.print();
      root.querySelectorAll("[data-jump]").forEach(
        (a) =>
          (a.onclick = (e) => {
            e.preventDefault();
            root
              .querySelector("#lg-" + a.dataset.jump)
              ?.scrollIntoView({ behavior: "smooth", block: "start" });
          })
      );
    },
  };
}
