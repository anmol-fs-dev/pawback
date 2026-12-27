import { useState } from 'react'
import { Link } from 'react-router-dom'
import {
  AlertTriangle,
  ArrowRight,
  ChevronDown,
  Gift,
  KeyRound,
  PawPrint,
  ScanLine,
  ShieldCheck,
  Store,
} from 'lucide-react'
import {
  OrganicBlob,
  StickerLabel,
} from '@/components/common/EditorialGraphics'
import { Button } from '@/components/ui'
import { usePageMeta } from '@/lib/usePageMeta'

const activationSteps = [
  {
    step: '01',
    title: 'Scan your tag.',
    description:
      'For unclaimed tags only: scan the QR code printed on your Pawback tag with your smartphone camera, or start manually using the serial number on your card.',
    icon: ScanLine,
    bg: 'bg-[#FFD000] text-[#171717]',
    rot: '-rotate-1',
  },
  {
    step: '02',
    title: 'Reveal the one-time activation code concealed inside the package.',
    description:
      'Peel or scratch the tamper-evident panel on the card inside your sealed package and enter the 8-character code on the verification screen.',
    icon: KeyRound,
    bg: 'bg-[#FF9900] text-[#171717]',
    rot: 'rotate-1',
  },
  {
    step: '03',
    title: 'Create your account, add your pet and activate the tag.',
    description:
      "Sign in or create your Pawback account, add your pet's details and privacy settings, and turn your unclaimed tag into a live digital ID.",
    icon: PawPrint,
    bg: 'bg-[#164E41] text-[#F3EBD8]',
    rot: '-rotate-1',
  },
]

const audienceItems = [
  {
    label: 'Bought in a store',
    question: 'Bought from a participating pet store?',
    answer: 'Activate your tag here — no online checkout required.',
    icon: Store,
    badgeBg: 'bg-[#FFD000] text-[#171717]',
  },
  {
    label: 'Received as a gift',
    question: 'Received a Pawback tag as a gift?',
    answer: 'Activate it using the concealed code inside the package.',
    icon: Gift,
    badgeBg: 'bg-[#FF9900] text-[#171717]',
  },
  {
    label: 'Bought online — setting up later',
    question: 'Bought online and chose setup later?',
    answer: "You can activate it whenever you're ready.",
    icon: KeyRound,
    badgeBg: 'bg-[#0868C5] text-[#F3EBD8]',
  },
]

const securityNotes = [
  'The activation code is concealed inside the package and never printed on the outside of the tag.',
  'The activation code is completely separate from the public QR code on the tag.',
  'Do not purchase a package with a damaged, opened or exposed security seal.',
  'Each activation code can only be used once and is permanently erased after activation.',
  'Keep the activation card safely until your tag activation is completely finished.',
]

const activationFaqs: Array<{ q: string; a: string; link?: { to: string; label: string } }> = [
  {
    q: 'I purchased my tag from a physical store. Can I activate it here?',
    a: 'Yes. Unclaimed tags bought from participating pet stores, clinics or partners use this exact activation process with no online checkout required. Scan the QR code on the tag or click Activate Your Tag and enter your serial number and concealed one-time code.',
  },
  {
    q: 'I received a Pawback tag as a gift. How do I activate it?',
    a: "Gift tags ship completely unclaimed — the buyer's phone number and account details are never attached. Scan the QR code on your tag (or choose Activate Your Tag), enter the concealed activation code inside the package, and sign in or create your own Pawback account to link your pet.",
  },
  {
    q: 'I purchased online and selected setup later. How do I activate it?',
    a: 'Your tag stays reserved and unclaimed under your account until you are ready. When the package arrives, scan the QR code on the tag (or open My Pawback Tags in your dashboard), enter the concealed one-time activation code from the inside card, and link your pet profile.',
    link: { to: '/dashboard/tags', label: 'Open My Pawback Tags' },
  },
  {
    q: 'I already activated my tag. Do I need to do anything here?',
    a: 'No — if you linked your pet profile during online checkout or already completed activation, you are all set. You do not need to enter an activation code again. Head to your dashboard anytime to edit your pet profile, contacts or privacy controls.',
    link: { to: '/dashboard', label: 'Go to Dashboard' },
  },
  {
    q: 'Do I have to activate my tag immediately?',
    a: 'No. Unclaimed tags stay safely inactive until you are ready. Buy it now, carry it home, or save it for later — then activate it whenever it suits you.',
  },
  {
    q: 'Where can I find my activation code?',
    a: 'Your one-time 8-character activation code is printed on the card sealed inside your Pawback package beneath a tamper-evident peel or scratch label. It is never printed on the physical tag itself or encoded inside the QR code.',
  },
  {
    q: 'What if my activation code has already been used?',
    a: 'Every activation code is strictly single-use and is permanently erased from our database once a tag is activated. Already-active tags cannot be claimed again. If a package appeared sealed yet reports as already claimed, contact support with your tag serial number.',
    link: { to: '/contact', label: 'Contact Support' },
  },
  {
    q: 'What if I lose my activation card?',
    a: 'For security, Pawback stores only a one-way cryptographic hash of each activation code — never the plaintext code. We cannot retrieve or re-display a lost activation code. Keep your card until activation is complete, or contact support with your serial number or order reference for guidance.',
    link: { to: '/contact', label: 'Reach Out to Support' },
  },
  {
    q: 'Can I activate multiple tags?',
    a: 'Yes. You can activate as many unclaimed Pawback tags as you need under one account — for different pets, or spare tags for the same pet. Manage every owned tag inside My Pawback Tags in your dashboard.',
    link: { to: '/dashboard/tags', label: 'View My Pawback Tags' },
  },
  {
    q: 'What happens after activation?',
    a: "Your tag switches immediately from unclaimed to active, and its one-time activation code is permanently erased. Scanning the QR code will now open your pet's public digital ID showing only the details and contact buttons you opted to share.",
  },
]

export function ActivateHelpPage() {
  usePageMeta(
    'Tag Activation Help — Claim Your Unclaimed Tag | PAWBACK',
    'Got an unclaimed Pawback tag from a participating store, as a gift, or bought online to set up later? Activate it here with your concealed one-time code.',
  )

  const [openFaq, setOpenFaq] = useState<number>(0)

  return (
    <div className="overflow-x-clip bg-[#F3EBD8] text-[#171717]">
      {/* ============ HERO ============ */}
      <section className="relative overflow-hidden border-b-2 border-[#171717] bg-[#FFD000] py-14 sm:py-20">
        <OrganicBlob
          fill="#FF9900"
          variant="b"
          className="pointer-events-none absolute -right-28 -top-24 h-[420px] w-[420px] opacity-75"
        />
        <OrganicBlob
          fill="#C91C18"
          variant="a"
          className="pointer-events-none absolute -bottom-28 -left-24 h-[260px] w-[260px] opacity-90"
        />

        <div className="relative z-10 mx-auto grid max-w-7xl items-center gap-10 px-4 sm:px-6 lg:grid-cols-12 lg:px-8">
          <div className="space-y-5 lg:col-span-7">
            <StickerLabel className="bg-[#FFFDF7] text-[#171717]">
              <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
              TAG ACTIVATION HELP
            </StickerLabel>

            <h1 className="font-editorial text-[clamp(2.8rem,6.4vw,5.4rem)] uppercase leading-[0.94] text-[#171717]">
              GOT A PAWBACK TAG?
              <br />
              <span className="text-[#C91C18]">LET&apos;S MAKE IT YOURS.</span>
            </h1>

            <p className="max-w-xl text-base font-semibold leading-relaxed text-[#171717]/85 sm:text-lg">
              Whether you picked one up at a pet store, received it as a gift, or bought it online
              to activate later, you&apos;re in the right place.
            </p>

            <div className="flex flex-wrap gap-2.5 pt-1" aria-label="Who this page is for">
              {audienceItems.map(({ label, icon: Icon, badgeBg }) => (
                <span
                  key={label}
                  className={`inline-flex items-center gap-1.5 rounded-full border-2 border-[#171717] px-3.5 py-1.5 text-xs font-extrabold uppercase tracking-wider shadow-[2px_2px_0_0_#171717] ${badgeBg}`}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  {label}
                </span>
              ))}
            </div>

            <div className="flex flex-wrap gap-3 pt-2">
              <Link to="/activate/start">
                <Button size="lg" variant="primary" className="px-8">
                  ACTIVATE YOUR TAG
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Button>
              </Link>
              <Link to="/how-it-works">
                <Button size="lg" variant="outline" className="bg-[#FFFDF7]">
                  HOW IT WORKS
                </Button>
              </Link>
            </div>
          </div>

          <div className="relative grid grid-cols-2 gap-4 lg:col-span-5">
            <div className="-rotate-2 overflow-hidden rounded-[2rem] border-2 border-[#171717] bg-[#FFFDF7] shadow-editorial">
              <img
                src="/images/tags/polymer.png"
                alt="Waterproof polymer Pawback QR tag"
                className="aspect-square w-full object-cover"
              />
            </div>
            <div className="mt-6 rotate-2 overflow-hidden rounded-[2rem] border-2 border-[#171717] bg-[#164E41] shadow-editorial">
              <img
                src="/images/tags/premium.png"
                alt="Premium engraved metal Pawback QR tag"
                className="aspect-square w-full object-cover"
              />
            </div>
          </div>
        </div>
      </section>

      {/* ============ IS THIS PAGE FOR YOU? ============ */}
      <section className="border-b-2 border-[#171717] bg-[#FFFDF7] py-12 sm:py-14">
        <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8 space-y-6">
          <div className="text-center sm:text-left">
            <h2 className="font-editorial text-[clamp(2rem,4vw,3rem)] uppercase leading-tight text-[#171717]">
              Is this page for you?
            </h2>
            <p className="mt-2 text-base font-semibold text-[#524E45]">
              This page is for Pawback tags that haven&apos;t been activated yet.
            </p>
          </div>

          <ul className="grid gap-4 md:grid-cols-3">
            {audienceItems.map(({ question, answer, icon: Icon, badgeBg }) => (
              <li
                key={question}
                className="flex flex-col gap-2.5 rounded-2xl border-2 border-[#171717] bg-[#F3EBD8] p-5"
              >
                <span
                  className={`inline-flex h-9 w-9 items-center justify-center rounded-xl border-2 border-[#171717] ${badgeBg}`}
                >
                  <Icon className="h-4 w-4" aria-hidden="true" />
                </span>
                <p className="text-sm font-extrabold text-[#171717]">{question}</p>
                <p className="text-sm font-medium text-[#524E45]">{answer}</p>
              </li>
            ))}
          </ul>

          <div className="flex flex-col items-start justify-between gap-3 rounded-2xl border-2 border-[#164E41] bg-[#164E41]/10 px-5 py-4 sm:flex-row sm:items-center">
            <p className="text-sm font-semibold text-[#171717]">
              <strong>Already activated your tag during checkout?</strong> You&apos;re all set.
              Visit your dashboard to manage your pet&apos;s profile.
            </p>
            <Link to="/dashboard" className="shrink-0">
              <Button variant="outline" size="sm" className="bg-[#FFFDF7]">
                Go to Dashboard
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Button>
            </Link>
          </div>
        </div>
      </section>

      {/* ============ 3 ACTIVATION STEPS ============ */}
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-24 lg:px-8">
        <div className="max-w-3xl">
          <StickerLabel className="bg-[#0868C5] text-[#F3EBD8]" rotate="rotate-1">
            For Unclaimed Tags Only
          </StickerLabel>
          <h2 className="mt-4 font-editorial text-[clamp(2.4rem,5vw,4.4rem)] uppercase text-[#171717]">
            From Sealed Package to Active ID.
          </h2>
          <p className="mt-3 text-base font-medium text-[#524E45] sm:text-lg">
            If your tag is still unclaimed, follow these three steps with the concealed card inside
            your package. Online orders already linked to a pet during checkout do not need these
            steps.
          </p>
        </div>

        <div className="mt-10 grid gap-6 md:grid-cols-3">
          {activationSteps.map(({ step, title, description, icon: Icon, bg, rot }) => (
            <article
              key={step}
              className={`rounded-[2rem] border-2 border-[#171717] p-7 shadow-editorial transition-transform duration-200 hover:rotate-0 ${bg} ${rot}`}
            >
              <div className="flex items-center justify-between">
                <span className="font-editorial text-4xl leading-none opacity-90">{step}</span>
                <span className="flex h-11 w-11 items-center justify-center rounded-2xl border-2 border-[#171717] bg-[#FFFDF7] text-[#171717]">
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </span>
              </div>
              <h3 className="mt-6 font-editorial text-2xl uppercase leading-tight">{title}</h3>
              <p className="mt-3 text-sm font-medium leading-relaxed opacity-90">{description}</p>
            </article>
          ))}
        </div>

        <div className="mt-10 text-center">
          <Link to="/activate/start">
            <Button size="lg" variant="primary" className="px-9">
              ACTIVATE YOUR TAG
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Button>
          </Link>
        </div>
      </section>

      {/* ============ PACKAGING SECURITY INFO ============ */}
      <section className="border-y-2 border-[#171717] bg-[#164E41] py-16 text-[#F3EBD8] sm:py-20">
        <div className="mx-auto grid max-w-7xl items-center gap-10 px-4 sm:px-6 lg:grid-cols-12 lg:px-8">
          <div className="space-y-4 lg:col-span-5">
            <StickerLabel className="bg-[#FFD000] text-[#171717]" rotate="-rotate-2">
              <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
              Packaging Security
            </StickerLabel>
            <h2 className="font-editorial text-[clamp(2.4rem,4.8vw,4rem)] uppercase leading-[0.96]">
              Check the Seal <span className="text-[#FFD000]">Before You Activate.</span>
            </h2>
            <p className="text-sm font-medium leading-relaxed text-[#F3EBD8]/85 sm:text-base">
              Every Pawback tag keeps its public scan URL strictly separate from its concealed
              one-time activation credential so nobody can hijack an unclaimed tag from a shelf
              display.
            </p>
          </div>

          <div className="lg:col-span-7">
            <ul className="space-y-3 rounded-[2rem] border-2 border-[#171717] bg-[#FFFDF7] p-6 text-[#171717] shadow-editorial sm:p-8">
              {securityNotes.map((note) => (
                <li key={note} className="flex items-start gap-3 text-sm font-semibold sm:text-base">
                  <ShieldCheck
                    className="mt-0.5 h-5 w-5 shrink-0 text-[#164E41]"
                    aria-hidden="true"
                  />
                  <span>{note}</span>
                </li>
              ))}
            </ul>
            <p className="mt-3 text-xs text-[#F3EBD8]/75">
              Note: Possession of an activation code lets you link an unclaimed tag — it does not
              itself serve as proof of retail purchase.
            </p>
          </div>
        </div>
      </section>

      {/* ============ ACTIVATION FAQ ============ */}
      <section id="activation-faq" className="mx-auto max-w-4xl px-4 py-16 sm:px-6 sm:py-24">
        <div className="text-center">
          <StickerLabel className="bg-[#0868C5] text-[#F3EBD8]">Activation FAQ</StickerLabel>
          <h2 className="mt-4 font-editorial text-[clamp(2.4rem,5.4vw,4.4rem)] uppercase text-[#171717]">
            Quick Answers Before You Scan.
          </h2>
        </div>

        <div className="mt-10 space-y-3.5">
          {activationFaqs.map(({ q, a, link }, idx) => {
            const isOpen = openFaq === idx
            return (
              <div
                key={q}
                className={`overflow-hidden rounded-3xl border-2 border-[#171717] transition-all duration-200 ${
                  isOpen ? 'bg-[#FFFDF7] shadow-editorial' : 'bg-[#FFFDF7]/75 hover:bg-[#FFFDF7]'
                }`}
              >
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() => setOpenFaq(isOpen ? -1 : idx)}
                  className="flex w-full cursor-pointer items-center justify-between gap-4 px-6 py-5 text-left"
                >
                  <span className="text-base font-extrabold text-[#171717] sm:text-lg">{q}</span>
                  <span
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full border-2 border-[#171717] transition-transform duration-300 ${
                      isOpen ? 'rotate-180 bg-[#FFD000]' : 'bg-[#F3EBD8]'
                    }`}
                  >
                    <ChevronDown className="h-4 w-4 text-[#171717]" aria-hidden="true" />
                  </span>
                </button>
                <div className={`accordion-panel ${isOpen ? 'is-open' : ''}`}>
                  <div className="accordion-inner">
                    <div className="space-y-3 border-t-2 border-[#171717]/15 px-6 py-5 text-sm font-medium leading-relaxed text-[#524E45] sm:text-base">
                      <p>{a}</p>
                      {link && (
                        <Link
                          to={link.to}
                          className="inline-flex items-center gap-1 text-xs font-extrabold uppercase tracking-wider text-[#164E41] underline underline-offset-4 hover:text-[#C91C18]"
                        >
                          {link.label}
                          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                        </Link>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      </section>
    </div>
  )
}
