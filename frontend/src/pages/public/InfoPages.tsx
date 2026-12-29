import { Link, useSearchParams } from 'react-router-dom'
import { Alert, Card } from '@/components/ui'
import { BUSINESS_INFO } from '@/lib/businessInfo'

function InfoShell({
  eyebrow,
  title,
  subtitle,
  children,
}: {
  eyebrow: string
  title: string
  subtitle: string
  children: React.ReactNode
}) {
  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-12 sm:px-6">
      <div>
        <p className="text-xs font-extrabold uppercase tracking-[0.16em] text-[#0868C5]">
          {eyebrow}
        </p>
        <h1 className="mt-2 font-editorial text-[clamp(2.2rem,5vw,3.6rem)] uppercase text-[#171717]">
          {title}
        </h1>
        <p className="mt-3 text-base font-medium text-[#524E45]">{subtitle}</p>
      </div>
      <Card className="space-y-5 p-6 text-sm leading-relaxed text-[#171717] sm:p-8">
        {children}
      </Card>
    </div>
  )
}

function PendingNote({ label }: { label: string }) {
  return (
    <Alert variant="warning" className="text-xs">
      <strong>Pending business configuration:</strong> {label} will be published here once confirmed
      by the Pawback team. Do not rely on placeholder values before launch.
    </Alert>
  )
}

export function AboutPage() {
  return (
    <InfoShell
      eyebrow="About Pawback"
      title="Personalised QR Tags Built for Real Adventures."
      subtitle="A modern pet identification and recovery brand for dogs, cats, and companion animals."
    >
      <p>
        Pawback designs and sells personalised physical QR collar tags linked to editable digital pet
        profiles. When someone finds a missing pet, they can scan the QR code with any smartphone
        camera — no app installation, no batteries, and no monthly GPS subscription fees.
      </p>
      <p>
        Every tag is made to order in your chosen material, shape, colour, and finish, and permanently
        linked to your pet&apos;s unique QR identity so you can update phone numbers, emergency
        contacts, or care notes anytime without replacing the physical tag.
      </p>
      <p className="font-bold text-[#164E41]">
        Important: Pawback is a QR-based pet identification platform — not a live GPS tracking
        device.
      </p>
      {!BUSINESS_INFO.legalEntityName && (
        <PendingNote label="Registered business entity name, operating city, and manufacturing studio details" />
      )}
      <div className="pt-2">
        <Link to="/products" className="font-extrabold text-[#164E41] underline">
          Explore our physical tag collection →
        </Link>
      </div>
    </InfoShell>
  )
}

export function ContactPage() {
  const [params] = useSearchParams()
  const orderRef = params.get('order')

  return (
    <InfoShell
      eyebrow="Customer Support"
      title="Need Help With a Tag or Order?"
      subtitle="Reach out for address corrections, defective tag replacements, or QR setup questions."
    >
      {orderRef && (
        <Alert variant="info" className="text-xs">
          Please reference order number <strong>{orderRef}</strong> when contacting support.
        </Alert>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="rounded-2xl border-2 border-[#171717]/15 bg-[#F3EBD8] p-4">
          <p className="text-xs font-extrabold uppercase tracking-wider text-[#524E45]">
            Support Email
          </p>
          <p className="mt-1 font-bold text-[#171717]">
            {BUSINESS_INFO.supportEmail ?? 'Pending official email setup'}
          </p>
        </div>
        <div className="rounded-2xl border-2 border-[#171717]/15 bg-[#F3EBD8] p-4">
          <p className="text-xs font-extrabold uppercase tracking-wider text-[#524E45]">
            Phone / WhatsApp
          </p>
          <p className="mt-1 font-bold text-[#171717]">
            {BUSINESS_INFO.supportPhone ?? 'Pending official support number'}
          </p>
        </div>
        <div className="rounded-2xl border-2 border-[#171717]/15 bg-[#F3EBD8] p-4">
          <p className="text-xs font-extrabold uppercase tracking-wider text-[#524E45]">
            Support Hours
          </p>
          <p className="mt-1 font-bold text-[#171717]">
            {BUSINESS_INFO.supportHours ?? 'Pending confirmation'}
          </p>
        </div>
        <div className="rounded-2xl border-2 border-[#171717]/15 bg-[#F3EBD8] p-4">
          <p className="text-xs font-extrabold uppercase tracking-wider text-[#524E45]">
            Registered Address
          </p>
          <p className="mt-1 font-bold text-[#171717]">
            {BUSINESS_INFO.businessAddress ?? 'Pending confirmation'}
          </p>
        </div>
      </div>
      {!BUSINESS_INFO.supportEmail && (
        <PendingNote label="Official support email, phone/WhatsApp channel, hours, and registered business address" />
      )}
    </InfoShell>
  )
}

export function PrivacyPolicyPage() {
  return (
    <InfoShell
      eyebrow="Legal & Privacy"
      title="Privacy Policy"
      subtitle="How Pawback collects, protects, and shares account, pet, and found-report data."
    >
      <section className="space-y-2">
        <h2 className="text-base font-extrabold text-[#171717]">1. What We Collect</h2>
        <p>
          We collect your account details (name, email, phone), pet profiles you choose to create,
          custom tag configurations, shipping address snapshots for orders, and payment reference IDs
          returned by Razorpay. We never store raw card numbers, CVVs, or UPI PINs on Pawback
          servers.
        </p>
      </section>
      <section className="space-y-2">
        <h2 className="text-base font-extrabold text-[#171717]">2. Public QR Profile Visibility</h2>
        <p>
          Scanning a Pawback QR tag only displays fields you explicitly permit (such as pet name,
          photo, handling/medical notes, and opt-in contact buttons). Internal account IDs, email
          addresses, and home shipping addresses are never shown on public QR pages. Optional phone
          numbers or text printed onto a physical tag are visible to anyone looking at the tag.
        </p>
      </section>
      <section className="space-y-2">
        <h2 className="text-base font-extrabold text-[#171717]">3. Found-Pet Reports</h2>
        <p>
          Finders can submit found-pet reports without creating an account. Location coordinates are
          strictly opt-in and only stored if the finder explicitly consents.
        </p>
      </section>
      <section className="space-y-2">
        <h2 className="text-base font-extrabold text-[#171717]">4. Payments &amp; Storage</h2>
        <p>
          Payments are processed through Razorpay Standard Checkout and verified server-side. Data is
          stored in PostgreSQL with row-level security enabled on domain tables.
        </p>
      </section>
      {!BUSINESS_INFO.legalEntityName && (
        <PendingNote label="Data controller legal entity name, registered address, grievance officer, and retention period" />
      )}
    </InfoShell>
  )
}

export function TermsPage() {
  return (
    <InfoShell
      eyebrow="Legal & Terms"
      title="Terms & Conditions"
      subtitle="Terms governing use of the Pawback platform and purchases of personalised QR tags."
    >
      <section className="space-y-2">
        <h2 className="text-base font-extrabold text-[#171717]">1. Service Nature</h2>
        <p>
          Pawback provides personalised physical QR identification tags and companion digital pet
          profiles. Pawback is <strong>not</strong> a GPS tracking device, does not monitor live
          location, and cannot guarantee recovery of a missing pet.
        </p>
      </section>
      <section className="space-y-2">
        <h2 className="text-base font-extrabold text-[#171717]">2. Personalisation Accuracy</h2>
        <p>
          Customers are responsible for reviewing pet name spelling, optional phone numbers, colours,
          finishes, and shipping addresses before completing payment.
        </p>
      </section>
      <section className="space-y-2">
        <h2 className="text-base font-extrabold text-[#171717]">3. Pricing &amp; Payment</h2>
        <p>
          All orders are prepaid via Razorpay (no Cash on Delivery). Final totals are calculated and
          verified server-side in INR before checkout opens. Orders enter the production queue only
          after verified payment capture.
        </p>
      </section>
      {!BUSINESS_INFO.legalEntityName && (
        <PendingNote label="Legal entity name, governing jurisdiction, GST treatment, and final legal review" />
      )}
    </InfoShell>
  )
}

export function ShippingPolicyPage() {
  return (
    <InfoShell
      eyebrow="Orders & Delivery"
      title="Shipping & Delivery Policy"
      subtitle="How personalised Pawback tags are manufactured, packed, and shipped across India."
    >
      <section className="space-y-2">
        <h2 className="text-base font-extrabold text-[#171717]">1. Processing &amp; Manufacturing</h2>
        <p>
          Every tag is made to order after payment capture is verified. Current configured lead
          time: <strong>{BUSINESS_INFO.manufacturingLeadTime}</strong>.
        </p>
      </section>
      <section className="space-y-2">
        <h2 className="text-base font-extrabold text-[#171717]">2. Shipping Charges</h2>
        <p>
          Shipping charges are calculated server-side and displayed clearly before checkout (currently
          ₹49 flat shipping on orders below ₹599, and free shipping on orders ₹599 and above).
        </p>
      </section>
      <section className="space-y-2">
        <h2 className="text-base font-extrabold text-[#171717]">3. Delivery Timelines</h2>
        <p>
          {BUSINESS_INFO.transitEstimate ??
            'Exact pan-India metro/non-metro courier transit timelines are pending confirmation by the Pawback team.'}
        </p>
      </section>
      {!BUSINESS_INFO.transitEstimate && (
        <PendingNote label="Confirmed courier partner, metro vs non-metro transit estimates, and tracking notification process" />
      )}
    </InfoShell>
  )
}

export function RefundPolicyPage() {
  return (
    <InfoShell
      eyebrow="Cancellations & Returns"
      title="Cancellation, Return & Refund Policy"
      subtitle="Clear expectations for custom made-to-order pet tags."
    >
      <section className="space-y-2">
        <h2 className="text-base font-extrabold text-[#171717]">1. Customised Items</h2>
        <p>
          Because every Pawback tag is personalised with your pet&apos;s name, selected design, and
          unique QR code, cancellation and return eligibility differs from standard off-the-shelf
          products.
        </p>
      </section>
      <section className="space-y-2">
        <h2 className="text-base font-extrabold text-[#171717]">
          2. Damaged, Defective, or Wrong Items
        </h2>
        <p>
          If your tag arrives damaged, misprinted, unscannable, or incorrect, contact support with
          your order number so our team can review and arrange a resolution.
        </p>
      </section>
      <section className="space-y-2">
        <h2 className="text-base font-extrabold text-[#171717]">3. Refund Processing</h2>
        <p>
          {BUSINESS_INFO.returnWindowNote ??
            'Exact cancellation cutoff window, defect-claim window, and bank refund timeline are pending confirmation by the Pawback team.'}
        </p>
      </section>
      {!BUSINESS_INFO.returnWindowNote && (
        <PendingNote label="Cancellation window before printing, defect-claim timeframe, and Razorpay refund turnaround days" />
      )}
    </InfoShell>
  )
}

const FAQ_ITEMS = [
  {
    q: 'Is Pawback a GPS tracker?',
    a: 'No. Pawback sells personalised physical QR collar tags linked to an editable digital pet profile. There is no GPS chip, no battery, and no monthly tracking subscription. Anyone who finds your pet can scan the QR code using any smartphone camera to view permitted details and reach you.',
  },
  {
    q: 'Does a finder need to install an app?',
    a: 'No app is required. Scanning the QR tag opens your pet’s public recovery page directly in the phone browser, where a finder can view permitted info and submit a found-pet report without creating an account.',
  },
  {
    q: 'Can I update my phone number without buying a new tag?',
    a: 'Yes. Every tag is linked to a permanent QR identity. You can update your contact details, privacy toggles, and emergency contacts anytime from your Pawback dashboard without replacing the physical tag.',
  },
  {
    q: 'What if I buy a tag as a gift, in a store, or want to set it up later?',
    a: 'Choose "Buy Now, Set Up Later" or "This is a gift" during checkout, or pick up a sealed Pawback package from a participating store. Unclaimed tags come with a concealed one-time activation code inside the package. Already activated your tag during checkout? You’re all set — go straight to your dashboard.',
  },
  {
    q: 'Is my private medical data or home address shown when someone scans the tag?',
    a: 'Never. Direct calling and WhatsApp buttons are off by default until you enable them. Your email, shipping address, private medical records, allergies, dietary notes, vaccinations, and uploaded documents are strictly private and never appear on public QR pages.',
  },
  {
    q: 'What is Pawback Health?',
    a: 'Pawback Health is included free inside your dashboard. Log vaccinations, deworming dates, reminders, allergies, conditions, and upload private PDF/JPG/PNG medical documents linked permanently to your pet’s Pawback Pet ID.',
  },
  {
    q: 'Do you accept Cash on Delivery?',
    a: 'No. Because every Pawback tag is personalised and made to order, all orders are prepaid securely via Razorpay Standard Checkout.',
  },
]

export function FaqPage() {
  return (
    <InfoShell
      eyebrow="Help & FAQs"
      title="Frequently Asked Questions"
      subtitle="Clear answers about Pawback QR tags, activation, privacy, and Pawback Health."
    >
      <div className="space-y-4">
        {FAQ_ITEMS.map((item) => (
          <details
            key={item.q}
            className="group rounded-2xl border-2 border-[#171717]/15 bg-[#F3EBD8]/70 p-4 open:bg-[#F3EBD8]"
          >
            <summary className="cursor-pointer list-none font-extrabold text-[#171717] flex items-center justify-between gap-3">
              <span>{item.q}</span>
              <span className="text-lg leading-none text-[#164E41] group-open:rotate-45 transition-transform">
                +
              </span>
            </summary>
            <p className="mt-2.5 text-sm leading-relaxed text-[#524E45]">{item.a}</p>
          </details>
        ))}
      </div>
      <div className="flex flex-wrap gap-4 pt-2 text-xs font-extrabold uppercase tracking-wider">
        <Link to="/activate" className="text-[#0868C5] underline">
          Tag Activation Help →
        </Link>
        <Link to="/how-it-works" className="text-[#164E41] underline">
          How Pawback Works →
        </Link>
        <Link to="/products" className="text-[#C91C18] underline">
          Shop QR Tags →
        </Link>
      </div>
    </InfoShell>
  )
}
