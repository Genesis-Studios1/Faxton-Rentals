# Faxton Rentals — Product, Communication & Monetization Blueprint

**Market:** Nigeria  
**Launch priority:** Long-term residential rentals  
**Source:** Product & Monetization Blueprint (Nigeria), supplied December 2026  
**Status:** Product direction and phased implementation plan; prices below are recommendations, not enabled payment configuration.

## 1. Product principles

- Launch with long-term rentals for direct landlords and real-estate agents.
- Add short-let bookings only after the long-term rental journey is stable.
- Keep property discovery free for renters.
- Make every charge visible before a renter commits.
- Prefer a reliable, low-bandwidth communication experience. Keep in-app messaging as the core channel; do not make native VoIP a launch dependency.
- Do not represent an application approval as an executed tenancy. An active tenancy begins only when the required agreement signatures are complete.
- Never treat a Firestore-only demo listing as a backend property. Backend-mode listings, applications, offers and agreements must share backend property/application identifiers.

## 2. Long-term rental communication

### Listing-pinned messaging

Each property conversation should retain a clear property context:

- Property image and title.
- Neighborhood/location.
- Rent amount and period (per year or per month).
- Application/viewing status.
- Contextual actions such as request a viewing, review an application, or inspect an offer.

Support photo sharing, read receipts, push notifications and quick replies where the current messaging stack supports them.

### Contact sharing and anti-bypass

The product blueprint recommends delaying phone/WhatsApp reveal until a viewing is booked or the renter activates an Inspection Pass. Before implementing this, define a transparent policy for legitimate contact sharing, support escalation and false positives.

Potential detection categories include phone numbers, bank account details and external links. Do not rely on a single regular expression as a security boundary; apply server-side validation and provide a safe appeal/support path. Do not silently discard messages.

### System activity cards

Use durable server-side events and notifications for meaningful workflow changes, for example:

- Viewing requested, confirmed, rescheduled or cancelled.
- Inspection Pass activated.
- Application approved or declined.
- Rental offer sent, countered or accepted.
- Agreement prepared, sent for signature and executed.

The event should be generated from the authoritative backend transaction, not inferred from a client-side button click.

## 3. Long-term rental monetization proposal

| Audience | Product | Proposed price / limit |
|---|---|---:|
| Renters | 7-day Inspection Pass, 3 viewings | ₦3,000 |
| Renters | 7-day Inspection Pass, 7 viewings | ₦5,000 |
| Direct landlords | Basic listing | Free, up to 3 active properties |
| Direct landlords | Optional tenant screening | ₦2,500 per check |
| Direct landlords | Featured listing boost | ₦2,000 per week |
| Agents | Starter | Free, up to 3 active listings |
| Agents | Verified Pro | ₦10,000/month; up to 30 listings, 3 boosts and verified badge |
| Agencies | Agency / Power | ₦25,000/month; unlimited listings, 10 boosts and lead requests |
| Agents and landlords | Pay-as-you-go boost | ₦2,000 for 3 days or ₦4,000 for 7 days |

### Launch guardrails

- Keep basic listings free during the initial supply-growth period.
- Do not charge a percentage of annual rent at launch; the blueprint identifies offline payment/contact bypass as a material risk.
- Make viewing eligibility, number of included viewings, expiry and refund conditions explicit before purchase.
- Refund or credit the Inspection Pass when a listing is verified as fake or already rented, using a documented review process.
- Verify direct-landlord claims before showing a direct-owner badge.
- Do not activate paid subscriptions, screening, boosts or Inspection Pass checkout until pricing, eligibility, refunds, receipts, reconciliation and support workflows are implemented and tested.
- The document's proposed ₦10,000 Pro tier and ₦25,000 Agency tier are launch recommendations, not current entitlements.

## 4. Short-let expansion — Phase 2

Short-lets are explicitly a later expansion, not part of the first long-term-rental launch.

| Fee | Proposed payer | Proposed rate |
|---|---|---:|
| Host service fee | Host / manager | 3.5% of booking subtotal |
| Guest booking fee | Guest | 4.5% of booking subtotal |
| Combined platform take | Both sides | 8.0% |
| Caution deposit | Guest | Refundable; no percentage fee (optional ₦500 administration fee proposed) |

The blueprint proposes escrow-style handling, guest check-in verification, automated access instructions and host payout 24 hours after check-in. These flows require a payment provider, a compliant funds-handling design, dispute handling, refund logic and reconciliation before they can be enabled.

### Arithmetic examples from the blueprint

- ₦120,000 booking subtotal: host fee ₦4,200; guest fee ₦5,400; combined platform fee ₦9,600.
- ₦240,000 booking subtotal: host fee ₦8,400; guest fee ₦10,800; combined platform fee ₦19,200.

Processing fees, applicable taxes, payout timing and escrow/legal arrangements must be verified before launch; example net-revenue figures are estimates, not guaranteed margins.

## 5. Phased rollout

### Phase 1 — Long-term rental launch

- Stabilize property publishing, search and filters.
- Complete viewing requests and scheduling.
- Complete application review and rental offers.
- Make approved applications visible to both the renter and property manager while clearly distinguishing them from executed tenancies.
- Complete agreement preparation, both-party signing, and active-tenancy visibility.
- Keep listing creation free while inventory grows.
- Add transparent move-in cost breakdowns and clear viewing rules.
- Continue using in-app messaging as the dependable default.

### Phase 1.5 — Trust and agent tools

- Add Inspection Pass purchase and usage tracking.
- Add verified-landlord / verified-agent checks.
- Add paid boosts and subscriptions only after entitlement enforcement and payment reconciliation are ready.
- Add tenant screening only with explicit consent, data minimization and a documented review process.
- Add server-generated status cards and push notifications.

### Phase 2 — Short-lets

- Add nightly/weekly inventory and availability calendars.
- Add booking checkout, refundable caution handling, cancellations and disputes.
- Add host/guest fee calculations and itemized receipts.
- Add payment-provider settlement, payout holds and reconciliation.
- Add check-in verification and post-payment access instructions.

## 6. Engineering acceptance criteria

- A property is discoverable only when its backend status and publication rules permit it.
- Admin listing filters must make all statuses discoverable; the default view must not hide published properties.
- An approved rental application appears in the renter's My Rentals and the manager's tenant workspace as **Agreement pending** until the agreement is executed.
- An executed agreement appears as **Active tenancy** and carries its authoritative rent period, amount, move-in date and lease term.
- A renter must never see another user's application, agreement, identity documents or payment records.
- An owner/manager must see only applications and agreements for properties they manage; authorized staff access must be explicit and audited.
- Empty, loading and error states must be distinct. API failures must not silently become a successful empty result.
- Duplicate submissions, retries and double-clicks must not create duplicate applications, offers, agreements, viewing requests or charges.
- All money values must be represented with currency and billing period; annual and monthly prices must never be mislabeled.
- Demo/seed content must be clearly marked and must not be mixed into production backend data.
- Payment and short-let features remain disabled until end-to-end tests cover success, failure, retry, refund, dispute and reconciliation paths.

## 7. Decisions still requiring product approval

1. Confirm whether Inspection Passes are required for every viewing or only for contact reveal / protected multi-viewing.
2. Confirm refund evidence and turnaround for fake or already-rented listings.
3. Confirm whether the free listing limits are three active properties for both direct landlords and agents.
4. Confirm verification requirements and renewal intervals for landlord/agent badges.
5. Confirm how to handle legitimate contact details in chat, support escalations and false-positive message blocks.
6. Confirm payment provider, processing-fee treatment, settlement schedule and legal structure before enabling short-let escrow or any paid product.

---
This roadmap records the supplied blueprint as product direction. It does not claim that any payment product, fee, escrow feature, verification service or contact restriction is live.
