import { createSign } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { mkdir, readFile, readdir, unlink, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
const ROOT = join(dirname(fileURLToPath(import.meta.url)), ".."),
  PUBLIC = join(ROOT, "public"),
  SITE = "https://faxtonrentals.com",
  PROJECT = "faxton-rentals";
const esc = (v) =>
  String(v ?? "").replace(
    /[&<>"]/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]
  );
const plain = (v) =>
  String(v ?? "")
    .replace(/<[^>]*>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
const brief = (v, n = 155) => {
  const s = plain(v);
  return s.length > n ? s.slice(0, n - 1).replace(/\s+\S*$/, "") + "…" : s;
};
const slug = (v) =>
  plain(v)
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 55)
    .replace(/-$/, "");
const urlSlug = (l) =>
  (slug([l.title, l.area, l.city].filter(Boolean).join(" ")) || "rental-home") +
  "-" +
  (slug(l.id) || "home");
const safeImage = (v) => {
  const s = String(v || "").trim();
  return /^https:\/\//i.test(s) || (s.startsWith("/") && !s.startsWith("//")) ? s : "";
};
const cash = (n) => "₦" + Number(n || 0).toLocaleString("en-NG", { maximumFractionDigits: 0 });
const location = (l) =>
  [l.area, l.city, l.state].filter((v, i, a) => v && a.indexOf(v) === i).join(", ") || "Nigeria";
const facts = (l) =>
  [
    l.beds == null ? "" : l.beds === 0 ? "Studio" : l.beds + " bedroom" + (l.beds === 1 ? "" : "s"),
    l.baths ? l.baths + " bathroom" + (l.baths === 1 ? "" : "s") : "",
    l.sqm ? l.sqm + " m²" : "",
  ].filter(Boolean);
async function token() {
  const file = process.env.GOOGLE_APPLICATION_CREDENTIALS;
  if (!file || !existsSync(file)) {
    if (process.env.REQUIRE_PUBLIC_LISTINGS === "1")
      throw new Error("Missing GOOGLE_APPLICATION_CREDENTIALS.");
    console.warn("No service account; generating the public directory without live property data.");
    return null;
  }
  const sa = JSON.parse(readFileSync(file, "utf8"));
  if (!sa.client_email || !sa.private_key)
    throw new Error("Invalid Firebase service-account JSON.");
  if (sa.project_id && sa.project_id !== PROJECT)
    throw new Error("Service-account project mismatch.");
  const now = Math.floor(Date.now() / 1000),
    enc = (o) => Buffer.from(JSON.stringify(o)).toString("base64url"),
    unsigned =
      enc({ alg: "RS256", typ: "JWT" }) +
      "." +
      enc({
        iss: sa.client_email,
        scope: "https://www.googleapis.com/auth/datastore",
        aud: "https://oauth2.googleapis.com/token",
        iat: now,
        exp: now + 3600,
      });
  const signer = createSign("RSA-SHA256");
  signer.update(unsigned);
  signer.end();
  const assertion = unsigned + "." + signer.sign(sa.private_key).toString("base64url");
  const r = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion,
    }),
  });
  if (!r.ok)
    throw new Error(
      "Google token request failed: " + r.status + " " + (await r.text()).slice(0, 250)
    );
  return (await r.json()).access_token;
}
function decode(v) {
  if (!v || typeof v !== "object") return null;
  if ("stringValue" in v) return v.stringValue;
  if ("integerValue" in v) return Number(v.integerValue);
  if ("doubleValue" in v) return Number(v.doubleValue);
  if ("booleanValue" in v) return !!v.booleanValue;
  if ("timestampValue" in v) return v.timestampValue;
  if ("nullValue" in v) return null;
  if ("arrayValue" in v) return (v.arrayValue.values || []).map(decode);
  if ("mapValue" in v)
    return Object.fromEntries(
      Object.entries(v.mapValue.fields || {}).map(([k, x]) => [k, decode(x)])
    );
  return null;
}
async function listings() {
  const access = await token();
  if (!access) return [];
  const endpoint =
    "https://firestore.googleapis.com/v1/projects/" +
    PROJECT +
    "/databases/(default)/documents:runQuery";
  const r = await fetch(endpoint, {
    method: "POST",
    headers: { authorization: "Bearer " + access, "content-type": "application/json" },
    body: JSON.stringify({
      structuredQuery: {
        from: [{ collectionId: "listings" }],
        where: {
          fieldFilter: {
            field: { fieldPath: "status" },
            op: "EQUAL",
            value: { stringValue: "active" },
          },
        },
        limit: 500,
      },
    }),
  });
  if (!r.ok)
    throw new Error(
      "Reading active public listings failed: " + r.status + " " + (await r.text()).slice(0, 300)
    );
  const rows = await r.json(),
    out = new Map();
  for (const row of rows) {
    if (!row.document?.name) continue;
    const raw = Object.fromEntries(
      Object.entries(row.document.fields || {}).map(([k, v]) => [k, decode(v)])
    );
    const l = {
      id: row.document.name.split("/").pop(),
      title: plain(raw.title || "Rental home"),
      type: plain(raw.type || "Rental property"),
      area: plain(raw.area || ""),
      city: plain(raw.city || ""),
      state: plain(raw.state || ""),
      price: Number(raw.price || 0),
      beds: raw.beds == null ? null : Number(raw.beds),
      baths: raw.baths == null ? null : Number(raw.baths),
      sqm: raw.sqm == null ? null : Number(raw.sqm),
      desc: plain(raw.desc || raw.description || ""),
      thumb: safeImage(raw.thumb),
      images: Array.isArray(raw.images)
        ? raw.images.map(safeImage).filter(Boolean).slice(0, 8)
        : [],
      amenities: Array.isArray(raw.amenities)
        ? raw.amenities.map(plain).filter(Boolean).slice(0, 20)
        : [],
      available: raw.available !== false,
      demo: raw.demo === true,
      updatedAt: raw.updatedAt || raw.createdAt || "",
    };
    if (l.id && l.title && l.available && !l.demo) out.set(l.id, l);
  }
  return [...out.values()].sort((a, b) => a.title.localeCompare(b.title));
}
function org() {
  return {
    "@type": "Organization",
    "@id": SITE + "/#organization",
    name: "Faxton Rentals",
    url: SITE + "/",
    logo: { "@type": "ImageObject", url: SITE + "/icons/icon-512.png", width: 512, height: 512 },
    description:
      "A property rental platform helping people discover homes and connect with property owners and agents across Nigeria.",
  };
}
function header() {
  return '<a class="skip" href="#main">Skip to content</a><header class="site-head"><div class="nav-wrap"><a class="brand" href="/" aria-label="Faxton Rentals home"><img src="/assets/mark.svg" alt="" width="42" height="38"><span>Faxton <b>Rentals</b></span></a><nav class="main-nav" aria-label="Main navigation"><a href="/properties">Find homes</a><a href="/features">Features</a><a href="/how-it-works">How it works</a><a href="/agents">For agents</a><a href="/property-owners">For owners</a><a href="/about">About</a></nav><div class="nav-actions"><a class="nav-login" href="/app/#/signup">Open the web app</a><a class="btn btn-small" href="/app/#/signup">Get started ↗</a></div><a class="mobile-cta" href="/app/#/signup">Open the web app</a><a class="mobile-download" href="/app/#/signup">Sign up</a></div></header>';
}
function footer() {
  return '<footer class="marketing-foot"><div class="foot-main"><a class="brand brand-light" href="/"><img src="/assets/mark.svg" alt="" width="42" height="38"><span>Faxton <b>Rentals</b></span></a><p>Better Homes. Brighter Futures.</p><nav aria-label="Footer navigation"><a href="/about">About</a><a href="/features">Features</a><a href="/how-it-works">How it works</a><a href="/properties">Find homes</a><a href="/property-owners">Property owners</a><a href="/agents">Agents</a><a href="/safety">Safety</a><a href="/guides/renting-a-home-in-nigeria">Rental guides</a><a href="/contact">Contact</a><a href="/app/#/privacy">Privacy</a><a href="/app/#/terms">Terms</a></nav></div><div class="foot-bottom"><span>© Faxton Rentals</span><span>Built for the Nigerian rental journey.</span></div></footer>';
}
function page(title, description, path, body, extra = null, image = "/img/og-image.jpg") {
  const canonical = SITE + (path === "/" ? "/" : path),
    graph = [
      org(),
      {
        "@type": "WebPage",
        "@id": canonical + "#webpage",
        name: title,
        description,
        url: canonical,
        inLanguage: "en-NG",
        isPartOf: { "@id": SITE + "/#website" },
        publisher: { "@id": SITE + "/#organization" },
      },
    ];
  if (extra) graph.push(extra);
  const schema = JSON.stringify({ "@context": "https://schema.org", "@graph": graph }).replace(
    /</g,
    "\\u003c"
  );
  return (
    '<!doctype html><html lang="en-NG"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' +
    esc(title) +
    '</title><meta name="description" content="' +
    esc(description) +
    '"><meta name="robots" content="index,follow,max-image-preview:large"><link rel="canonical" href="' +
    esc(canonical) +
    '"><meta name="theme-color" content="#073b2d"><meta property="og:type" content="website"><meta property="og:site_name" content="Faxton Rentals"><meta property="og:locale" content="en_NG"><meta property="og:title" content="' +
    esc(title) +
    '"><meta property="og:description" content="' +
    esc(description) +
    '"><meta property="og:url" content="' +
    esc(canonical) +
    '"><meta property="og:image" content="' +
    esc(SITE + image) +
    '"><meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="' +
    esc(title) +
    '"><meta name="twitter:description" content="' +
    esc(description) +
    '"><meta name="twitter:image" content="' +
    esc(SITE + image) +
    '"><link rel="icon" type="image/png" sizes="512x512" href="/icons/icon-512.png"><link rel="icon" type="image/png" sizes="48x48" href="/icons/favicon-48.png"><link rel="apple-touch-icon" href="/icons/apple-touch-icon.png"><link rel="stylesheet" href="/css/fonts.css"><link rel="stylesheet" href="/css/marketing.css?v=2026-10-30.06"><script type="module" src="/js/marketing.js?v=2026-10-30.06"></script><script type="application/ld+json">' +
    schema +
    "</script></head><body>" +
    header() +
    '<main id="main">' +
    body +
    "</main>" +
    footer() +
    "</body></html>"
  );
}
const pages = [
  [
    "/features",
    "Features | Faxton Rentals",
    "Explore Faxton Rentals features including messaging, real-time calling, home services, Smart Home Match and property-viewing safety support.",
    "Discover homes, connect with property representatives and organise the steps around your next move in one place.",
    "",
  ],
  [
    "/about",
    "About Faxton Rentals",
    "Learn about Faxton Rentals and our approach to making home discovery and rental communication clearer across Nigeria.",
    "Faxton Rentals brings the important parts of a home search together, helping people explore homes and connect with the people responsible for them.",
    "<h2>One place for the rental journey</h2><p>Searching for a home can involve separate conversations, property details and viewing arrangements. Faxton Rentals is designed to bring those steps closer together in one digital experience.</p><h2>For renters</h2><p>Explore published rental listings, review photos and key details, compare available information and contact property owners or agents. Use the platform to arrange viewings and keep track of rental enquiries.</p><h2>For property professionals</h2><p>Property owners, agents and agencies can create and manage listings, respond to enquiries and coordinate viewings. Some account and listing features depend on account type and verification status.</p><h2>Our approach</h2><p>We want people to have clearer information and more organised communication when finding a home. Always inspect a property and confirm the terms before paying.</p>",
  ],
  [
    "/how-it-works",
    "How Faxton Rentals works",
    "See how to explore rental properties, compare details, connect with owners and agents, and arrange a viewing.",
    "A clearer rental search starts with useful property information and an easy way to speak with the people responsible for a home.",
    "<h2>1. Explore available homes</h2><p>Browse published rental listings and open a property to review its photos, location, asking price, room details and stated amenities.</p><h2>2. Compare the details</h2><p>Review the rent period, stated fees, property condition, utilities, access and rental terms. Ask for a written breakdown where charges are unclear.</p><h2>3. Contact the representative</h2><p>Use Faxton Rentals messaging and calling features to ask questions and speak with the owner or agent associated with a listing.</p><h2>4. Arrange a viewing</h2><p>Coordinate a viewing where available. Confirm the appointment and location with the representative and let someone you trust know your plans.</p><h2>5. Decide on your next step</h2><p>Review the rental agreement, verify the authority to let, confirm all charges and obtain appropriate documentation before transferring money.</p>",
  ],
  [
    "/find-homes",
    "Find rental homes with Faxton Rentals",
    "Explore rental home listings across Nigeria and review available property information before arranging a viewing.",
    "Start with the location, budget and property features that matter to everyday life. Compare published details before contacting a representative.",
    '<h2>Search with your priorities in mind</h2><p>Think about your preferred neighbourhood, commute, access to transport, work or school, number of rooms and the rental budget you can manage.</p><h2>Compare more than the asking price</h2><p>Check the stated rent period, condition, amenities and additional charges. Ask for a written breakdown where fees are unclear.</p><h2>Confirm before you commit</h2><p>Arrange a viewing, inspect the property, verify the person you are dealing with and read the rental terms carefully. A listing is a starting point for your checks, not a substitute for them.</p><p>Browse the <a href="/properties">current published property listings</a> or open the <a href="/app/#/search">Faxton Rentals home search</a>.</p>',
  ],
  [
    "/property-owners",
    "For property owners | Faxton Rentals",
    "Discover how property owners can manage rental listings, communicate with prospective tenants and coordinate viewings with Faxton Rentals.",
    "Bring your rental listing and prospective-tenant conversations into one organised place.",
    '<h2>Create a property listing</h2><p>Property owners can create an account, add property information and submit a listing through Faxton Rentals. Include clear photos, accurate location, rent period, room details, amenities and a truthful description.</p><h2>Respond to enquiries</h2><p>Use messaging and calling tools to answer questions from people interested in your property.</p><h2>Coordinate viewings</h2><p>Keep viewing arrangements organised and make sure visitors have the correct address, appointment time and instructions.</p><h2>Publish accurate information</h2><p>Keep availability, pricing and property details up to date. Only advertise properties you own or are authorised to let.</p><p><a href="/app/#/signup">Create a Faxton Rentals account</a> to get started.</p>',
  ],
  [
    "/agents",
    "For agents and agencies | Faxton Rentals",
    "Learn how property agents and agencies can manage rental listings, respond to enquiries and coordinate viewings with Faxton Rentals.",
    "A connected workspace for property professionals who want to present listings clearly and manage conversations with prospective renters.",
    '<h2>Present properties clearly</h2><p>Add accurate descriptions, current photos, pricing, location details and features renters need to compare homes. Update listings when availability or terms change.</p><h2>Build confidence through accurate profiles</h2><p>Faxton Rentals supports an agent and agency verification process. Verification status is shown where applicable; renters should still confirm a representative’s identity and authority to let.</p><h2>Manage enquiries and viewings</h2><p>Use messaging and calling features to respond to questions and coordinate appointments.</p><h2>Get started</h2><p>Create an account using the agent or agency option and complete the requested profile information. Some features depend on verification.</p><p><a href="/app/#/signup">Join Faxton Rentals</a> as an agent or agency.</p>',
  ],
  [
    "/safety",
    "Safer property searches and viewings",
    "Practical guidance for checking rental listings, confirming representatives and arranging property viewings more safely.",
    "A good rental decision takes more than attractive photos. Confirm the people, property and terms before you commit.",
    "<h2>Before arranging a viewing</h2><ul><li>Ask for the full property location and confirm the appointment.</li><li>Check the representative’s identity and authority to show or let the property.</li><li>Tell someone you trust where you are going and when you expect to return.</li><li>Be cautious if pressured to pay before seeing the home or checking documents.</li></ul><h2>During the viewing</h2><ul><li>Inspect rooms, fixtures, water supply, electricity, locks, drainage and general condition.</li><li>Ask about service charges, utilities, repairs, shared facilities and restrictions.</li><li>Do not hand over original identity documents or money simply to secure a viewing.</li></ul><h2>Before paying or signing</h2><ul><li>Confirm ownership or the representative’s authority to let.</li><li>Read the rental agreement and get charges and payment terms in writing.</li><li>Use traceable payment methods and obtain receipts.</li></ul><p>Platform tools can support communication, but they do not replace independent checks or inspection.</p>",
  ],
  [
    "/contact",
    "Contact Faxton Rentals",
    "Find out how to reach the Faxton Rentals team for help with your account, listings or rental journey.",
    "Need help using Faxton Rentals? Start a support conversation through your account so the team can understand the issue and respond in context.",
    '<h2>Account and app support</h2><p>Open Faxton Rentals and use the Help or Support area to send a message about account access, profile details, property listings, enquiries or viewings.</p><h2>Property questions</h2><p>For questions about a particular home, use the listing’s message or call options to contact the property representative. Confirm property details and rental terms before making a decision.</p><h2>Open Faxton Rentals</h2><p><a href="/app/#/help">Go to Faxton Rentals support</a> or <a href="/app/#/login">sign in to your account</a>.</p>',
  ],
  [
    "/guides/renting-a-home-in-nigeria",
    "A practical guide to renting a home in Nigeria",
    "A practical checklist for comparing rental homes, understanding costs, checking documents and preparing before renting in Nigeria.",
    "Preparation can make it easier to compare homes, ask the right questions and avoid rushing into a rental decision.",
    '<h2>Start with a realistic budget</h2><p>Set a total budget rather than looking at rent alone. Ask for the rent period and a written breakdown of agency, legal, caution, service and other charges before committing.</p><h2>Choose a location that works for your routine</h2><p>Consider your commute, transport options, access to work or school, nearby services, road conditions and the environment at different times of day.</p><h2>Inspect the property</h2><p>Visit the home and check ceilings, plumbing, electrical fittings, water supply, ventilation, drainage, doors, windows and general condition.</p><h2>Confirm the representative and documents</h2><p>Ask for evidence that the owner or representative is authorised to let the property. Check the names on the agreement and the person receiving payment.</p><h2>Read the agreement and keep records</h2><p>Check the rent period, renewal terms, notice requirements, repair responsibilities, service charges and caution-deposit conditions. Keep copies of the agreement and receipts.</p><p>Explore <a href="/properties">published homes on Faxton Rentals</a> to start your search.</p>',
  ],
  [
    "/guides/property-viewing-checklist",
    "What to check when viewing a rental property",
    "Use this rental viewing checklist to inspect condition, utilities, location, documents and costs before deciding on a home.",
    "A property viewing is your opportunity to check whether the home matches its description and what you need from a place to live.",
    "<h2>Inside the property</h2><ul><li>Look for leaks, damp, cracks or damage to ceilings and walls.</li><li>Check taps, toilets, showers, drainage and water pressure.</li><li>Test lights, sockets and switches where safe.</li><li>Check doors, windows, locks, ventilation and natural light.</li><li>Ask which fixtures and appliances are included.</li></ul><h2>Outside and around the building</h2><ul><li>Check access roads, parking, drainage and shared spaces.</li><li>Ask about water, power, waste collection and recurring services.</li><li>Consider noise, nearby activity and your travel routes.</li></ul><h2>Ask the representative</h2><ul><li>What is the full move-in cost and what does each charge cover?</li><li>What is the rent period and when is payment due?</li><li>Who is responsible for repairs and service charges?</li><li>What documents will be provided and who is authorised to sign?</li></ul><h2>After the viewing</h2><p>Write down repairs or conditions that need to be agreed in writing. Do not transfer money until the property, representative and terms have been checked.</p>",
  ],
  [
    "/guides/renting-in-lagos",
    "Planning a rental search in Lagos",
    "Plan a Lagos rental search by comparing neighbourhoods, travel routes, property requirements and total rental costs.",
    "Lagos neighbourhoods have different travel patterns, services and housing options. Choose an area that works for everyday life, not just the listing photos.",
    '<h2>Map your daily routine</h2><p>List the places you travel to regularly and consider how you will get there at different times of day. A home that appears close on a map may still involve a difficult commute.</p><h2>Compare areas against your priorities</h2><p>Consider access to public transport, main roads, work, school, healthcare, shops and recreation. Make a shortlist of areas that meet your essential needs.</p><h2>Compare the total cost</h2><p>Ask for the rent period and every additional charge. Consider transport, utilities, service fees, maintenance and moving costs.</p><h2>View more than one option</h2><p>Inspect shortlisted properties and ask about water, power, drainage, access, security and repairs.</p><h2>Keep decisions grounded in current information</h2><p>Availability and prices change. Confirm details with the representative and make sure written terms match what you discussed. Browse <a href="/properties">published homes on Faxton Rentals</a>.</p>',
  ],
];
function featurePage() {
  const platforms = [
    ["Website", "<span class='feature-platform-icon'>↗</span>", "Use in your browser", "Open"],
    [
      "Android",
      "<img src='/img/os-android.webp' alt='' width='40' height='40'>",
      "Get the Android app",
      "Get app",
    ],
    [
      "iOS",
      "<img src='/img/os-apple.webp' alt='' width='40' height='40'>",
      "Get the iPhone app",
      "Install",
    ],
    [
      "Windows",
      "<img src='/img/os-windows.webp' alt='' width='40' height='40'>",
      "Use on desktop",
      "Download",
    ],
    ["macOS", "<span class='feature-platform-icon'>⌘</span>", "Use on MacBook", "Download"],
    ["Linux", "<span class='feature-platform-icon'>🐧</span>", "Use on desktop", "Download"],
  ]
    .map(
      ([name, mark, sub, action]) =>
        "<a class='feature-platform' href='/app/#/download'><span>" +
        mark +
        "</span><b>" +
        name +
        "</b><small>" +
        sub +
        "</small><em>" +
        action +
        " ↗</em></a>"
    )
    .join("");
  const body =
    "<div class='breadcrumbs'><a href='/'>Home</a> / <b>Features</b></div>" +
    "<section class='features-intro'><p class='eyebrow'>THE FAXTON EXPERIENCE</p><h1>Everything you need for a more connected rental journey.</h1><p>Discover homes, connect with property representatives and organise the steps around your next move in one place.</p></section>" +
    "<section class='features-showcase' aria-labelledby='featureMessaging'>" +
    "<div class='feature-copy'><p class='feature-kicker'>MESSAGING</p><h2 id='featureMessaging'>Chat, connect, and get things done.</h2><p>Message landlords, property owners, service providers and other users directly within the app. Share documents, images and updates — all in one place.</p><ul class='feature-checks'><li>Direct chat with landlords and agents</li><li>Share files, images and documents</li><li>Get instant notifications</li></ul></div>" +
    "<div class='feature-device-column'><div class='feature-phone' aria-label='Example Faxton Rentals conversation'><div class='feature-phone-screen'><div class='feature-phone-status'><span>9:41</span><span>● ● ▰</span></div><div class='feature-phone-head'><span class='feature-avatar'>DO</span><span class='feature-person'>Daniel Okafor<small>Property Agent</small></span><span class='feature-chat-actions'>◖ ◫</span></div><div class='feature-thread' id='featureThread'><p class='feature-date'>Today · 10:08 AM</p><div class='feature-msg'>Hi, is the apartment still available?<small>10:08 AM</small></div><div class='feature-msg out'>Yes, it is. Would you like to arrange a viewing?<small>10:10 AM ✓✓</small></div><div class='feature-msg'>Could you share the floor plan?<small>10:11 AM</small></div><div class='feature-file'><strong>PDF</strong><span>Property photos.pdf<small>2.4 MB · Document</small></span></div></div><div class='feature-composer'><span>Message Daniel...</span><b>↑</b></div></div></div><p class='feature-demo-note'>Interactive preview · try sending a sample message</p><form class='feature-demo-form' id='featureDemoForm'><label class='sr-only' for='featureDemoInput'>Type a sample message</label><input id='featureDemoInput' maxlength='140' placeholder='Write a sample message…' autocomplete='off'><button type='submit'>Send</button></form></div>" +
    "<aside class='feature-side-preview' aria-label='Message and document preview'><p class='feature-side-title'>Keep the conversation moving</p><p class='feature-side-caption'>A quick look at how updates can appear in a chat.</p><div class='feature-chat-bubble out'>The apartment is still available. Would Saturday work for you?</div><div class='feature-chat-bubble'>We can be there by 2pm today. Thank you!</div><div class='feature-chat-file'><strong>↧</strong><span>Property Photos.pdf<small>2.4 MB · Shared document</small></span></div></aside>" +
    "</section>" +
    "<section class='feature-platforms' aria-labelledby='featurePlatforms'><div class='feature-platform-head'><h2 id='featurePlatforms'>Faxton Rentals, on your device.</h2><a href='/app/#/download'>View all download options ↗</a></div><div class='feature-platform-grid'>" +
    platforms +
    "</div></section>" +
    "<section class='features-more'><div class='features-more-head'><p class='feature-kicker'>MORE WAYS TO MAKE MOVING EASIER</p><h2>Support for every step of your rental journey.</h2><p>Useful tools that help renters and property professionals stay connected before and after a viewing.</p></div><div class='features-more-grid'>" +
    "<article class='features-more-card'><span>◖</span><h3>Real-time calling</h3><p>Speak with property owners and agents directly when a conversation needs a call.</p></article>" +
    "<article class='features-more-card'><span>⌂</span><h3>Home services</h3><p>Find service support for property needs such as plumbing and other maintenance requests.</p></article>" +
    "<article class='features-more-card'><span>✦</span><h3>Smart Home Match</h3><p>Explore homes using the preferences and details that matter most to your search.</p></article>" +
    "<article class='features-more-card'><span>✓</span><h3>Viewing safety support</h3><p>Explore the option to request an escort for a property visit where this service is available.</p></article>" +
    "</div></section><script defer src='/js/features-preview.js'></script>";
  return page(
    "Features | Faxton Rentals",
    "Explore Faxton Rentals features including messaging, real-time calling, home services, Smart Home Match and property-viewing safety support.",
    "/features",
    body,
    {
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Home", item: SITE + "/" },
        { "@type": "ListItem", position: 2, name: "Features", item: SITE + "/features" },
      ],
    }
  );
}

function contentPage(p) {
  if (p[0] === "/features") return featurePage();
  const body =
    '<div class="breadcrumbs"><a href="/">Home</a> / <b>' +
    esc(p[1]) +
    '</b></div><section class="content-hero"><p class="eyebrow">FAXTON RENTALS</p><h1>' +
    esc(p[1]) +
    '</h1><p class="intro">' +
    esc(p[3]) +
    '</p></section><section class="content-body"><article class="article">' +
    p[4] +
    '</article><aside class="article-aside"><h3>Start your next home search</h3><p>Explore published rental homes or open Faxton Rentals to create an account.</p><a class="btn" href="/properties">Browse homes ↗</a><p><a class="text-link" href="/app/#/signup">Create a Faxton account ↗</a></p></aside></section>';
  return page(p[1] + " | Faxton Rentals", p[2], p[0], body, {
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: SITE + "/" },
      { "@type": "ListItem", position: 2, name: p[1], item: SITE + p[0] },
    ],
  });
}
function card(l) {
  const path = "/properties/" + urlSlug(l),
    photo = l.thumb || l.images[0] || "",
    room = facts(l).join(" · ") || "Rental home";
  return (
    '<article class="property-card"><a href="' +
    esc(path) +
    '"><div class="property-image">' +
    (photo
      ? '<img src="' +
        esc(photo) +
        '" alt="' +
        esc(l.title) +
        " in " +
        esc(location(l)) +
        '" loading="lazy">'
      : '<div class="no-photo">Property photos not yet added</div>') +
    '</div><div class="property-body"><p class="property-area">' +
    esc(location(l)) +
    "</p><h3>" +
    esc(l.title) +
    '</h3><p class="property-meta">' +
    esc(room) +
    '</p><div class="property-price"><b>' +
    (l.price > 0 ? cash(l.price) : "Price on request") +
    "</b><span>View details ↗</span></div></div></a></article>"
  );
}
function propertySchema(l, url) {
  const x = {
    "@type": /house|duplex|detached|terrace|villa|bungalow/i.test(l.type) ? "House" : "Apartment",
    name: l.title,
    url,
    description: brief(l.desc || l.title + " for rent in " + location(l), 450),
    address: {
      "@type": "PostalAddress",
      addressLocality: l.city || l.area || undefined,
      addressRegion: l.state || undefined,
      addressCountry: "NG",
    },
    image: [l.thumb].concat(l.images).filter(Boolean).slice(0, 8),
  };
  if (l.beds != null) x.numberOfBedrooms = l.beds;
  if (l.baths != null) x.numberOfBathroomsTotal = l.baths;
  if (l.sqm) x.floorSize = { "@type": "QuantitativeValue", value: l.sqm, unitCode: "MTK" };
  if (l.amenities.length)
    x.amenityFeature = l.amenities.map((name) => ({
      "@type": "LocationFeatureSpecification",
      name,
      value: true,
    }));
  if (l.price > 0)
    x.offers = {
      "@type": "Offer",
      price: l.price,
      priceCurrency: "NGN",
      availability: "https://schema.org/InStock",
      url,
    };
  return x;
}
function listingPage(l) {
  const slugName = urlSlug(l),
    path = "/properties/" + slugName,
    url = SITE + path,
    photos = [l.thumb]
      .concat(l.images)
      .filter((x, i, a) => x && a.indexOf(x) === i)
      .slice(0, 5);
  const gallery = photos.length
    ? '<div class="property-gallery">' +
      photos
        .map(
          (p, i) =>
            '<img src="' +
            esc(p) +
            '" alt="' +
            esc(l.title) +
            " property photo " +
            (i + 1) +
            '" ' +
            (i ? 'loading="lazy"' : 'fetchpriority="high"') +
            ">"
        )
        .join("") +
      "</div>"
    : '<div class="property-gallery"><div class="no-photo">Property photos have not been added yet.</div></div>';
  const desc = l.desc
    ? "<p>" + esc(l.desc) + "</p>"
    : "<p>Contact the property owner or agent through Faxton Rentals to ask about this home, its condition and rental terms.</p>";
  const amenities = l.amenities.length
    ? "<h2>Features and amenities</h2><ul>" +
      l.amenities.map((x) => "<li>" + esc(x) + "</li>").join("") +
      "</ul>"
    : "";
  const body =
    '<div class="breadcrumbs"><a href="/">Home</a> / <a href="/properties">Rental homes</a> / <b>' +
    esc(l.title) +
    '</b></div><section class="property-detail"><div class="property-top">' +
    gallery +
    '<div class="property-info"><span class="available-label">Published rental listing</span><h1>' +
    esc(l.title) +
    '</h1><p class="location">⌖ ' +
    esc(location(l)) +
    '</p><p class="price">' +
    (l.price > 0 ? cash(l.price) + " <small>as listed</small>" : "Price on request") +
    '</p><div class="meta">' +
    (facts(l)
      .map((x) => "<span>" + esc(x) + "</span>")
      .join("") || "<span>Rental property</span>") +
    '</div><div class="property-actions"><a class="btn" href="/app/#/home/' +
    encodeURIComponent(l.id) +
    '">Open in Faxton Rentals ↗</a><a class="btn btn-quiet" href="/properties">Browse more homes</a></div><p class="property-meta">Listing details are supplied by the property owner or agent and should be confirmed before a decision.</p></div></div><article class="property-description"><h2>About this property</h2>' +
    desc +
    amenities +
    '<div class="notice">Arrange a viewing and confirm the property, authority to let, all fees and the rental agreement before making a payment. Do not rely on photographs alone.</div></article></section>';
  return {
    slug: slugName,
    url,
    html: page(
      l.title + " for rent in " + location(l) + " | Faxton Rentals",
      brief(
        l.desc ||
          l.title +
            " for rent in " +
            location(l) +
            ". View property details and contact its listing representative through Faxton Rentals."
      ),
      path,
      body,
      propertySchema(l, url),
      photos[0] || "/img/og-image.jpg"
    ),
  };
}
async function writeRoute(path, html) {
  const clean = path.replace(/^\/+|\/+$/g, ""),
    dir = clean ? join(PUBLIC, clean) : PUBLIC;
  await mkdir(dir, { recursive: true });
  await writeFile(join(dir, "index.html"), html, "utf8");
}
async function main() {
  const ls = await listings();
  console.log("Faxton public site: " + ls.length + " active, available, non-demo listings.");
  const homeFile = join(PUBLIC, "index.html"),
    home = await readFile(homeFile, "utf8"),
    marker = /<!-- GENERATED_FEATURED_START -->[\s\S]*?<!-- GENERATED_FEATURED_END -->/;
  if (!marker.test(home)) throw new Error("Homepage featured-listing markers are missing.");
  const featured =
    ls.slice(0, 3).map(card).join("") ||
    '<article class="empty-property"><span class="empty-icon">⌂</span><h3>No published homes to feature yet</h3><p>Published rental listings will appear here as they become available.</p><a class="text-link" href="/app/#/signup">Join Faxton Rentals ↗</a></article>';
  await writeFile(
    homeFile,
    home.replace(
      marker,
      "<!-- GENERATED_FEATURED_START -->" + featured + "<!-- GENERATED_FEATURED_END -->"
    ),
    "utf8"
  );
  for (const p of pages) await writeRoute(p[0], contentPage(p));
  const dir = join(PUBLIC, "properties");
  await mkdir(dir, { recursive: true });
  for (const f of await readdir(dir))
    if (f.endsWith(".html") && f !== "index.html") await unlink(join(dir, f));
  const cards =
    ls.map(card).join("") ||
    '<div class="empty-property"><span class="empty-icon">⌂</span><h2>No published homes at the moment</h2><p>New listings appear here when owners or agents publish them.</p><a class="btn" href="/app/#/signup">Join Faxton Rentals ↗</a></div>';
  const dirBody =
    '<div class="breadcrumbs"><a href="/">Home</a> / <b>Rental homes</b></div><section class="content-hero"><p class="eyebrow">PROPERTY DIRECTORY</p><h1>Rental homes on Faxton Rentals.</h1><p class="intro">Browse currently published rental listings. Open a home to see available photos, location, price, features and ways to contact its representative.</p><p class="property-meta">' +
    ls.length +
    ' published listings in this directory.</p></section><section class="section" style="padding-top:12px"><div class="property-grid">' +
    cards +
    "</div></section>";
  const collection = {
    "@type": "CollectionPage",
    name: "Rental homes on Faxton Rentals",
    url: SITE + "/properties",
    mainEntity: {
      "@type": "ItemList",
      itemListElement: ls
        .slice(0, 100)
        .map((l, i) => ({
          "@type": "ListItem",
          position: i + 1,
          url: SITE + "/properties/" + urlSlug(l),
        })),
    },
  };
  await writeFile(
    join(dir, "index.html"),
    page(
      "Rental homes and apartments | Faxton Rentals",
      "Browse published rental homes on Faxton Rentals. Compare location, photos, pricing and property details, then contact the listing representative.",
      "/properties",
      dirBody,
      collection
    ),
    "utf8"
  );
  const paths = [
      "/",
      "/about",
      "/features",
      "/how-it-works",
      "/find-homes",
      "/properties",
      "/property-owners",
      "/agents",
      "/safety",
      "/contact",
      ...pages.filter((p) => p[0].startsWith("/guides/")).map((p) => p[0]),
    ],
    rows = paths.map((p) => "<url><loc>" + SITE + (p === "/" ? "/" : p) + "</loc></url>");
  for (const l of ls) {
    const item = listingPage(l);
    await writeFile(join(dir, item.slug + ".html"), item.html, "utf8");
    rows.push("<url><loc>" + item.url + "</loc></url>");
  }
  await writeFile(
    join(PUBLIC, "sitemap.xml"),
    '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
      rows.join("\n") +
      "\n</urlset>\n",
    "utf8"
  );
}
main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
