import { Link } from 'react-router-dom'
import {
  ArrowRight,
  Camera,
  Check,
  Eye,
  Flag,
  HeartHandshake,
  HeartPulse,
  Lock,
  MessageCircle,
  Phone,
  QrCode,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Wallet,
  X,
} from 'lucide-react'
import {
  EditorialPaw,
  OrganicBlob,
  SquiggleAccent,
  StarburstBadge,
  StickerLabel,
  WaveDivider,
} from '@/components/common/EditorialGraphics'
import { Badge, Button, Card } from '@/components/ui'
import { TagPreviewCanvas } from '@/features/studio/TagPreviewCanvas'

const ownerSteps = [
  {
    step: '01',
    title: 'FIND THEIR PERFECT TAG',
    description:
      'Browse our collection of waterproof polymer, acrylic, stainless steel and premium engraved tags. Choose a design, colour and style that suits your pet.',
    badgeBg: 'bg-[#FFD000] text-[#171717]',
    panelBg: 'bg-[#FFFDF7]',
    visual: 'materials' as const,
  },
  {
    step: '02',
    title: 'MAKE IT THEIRS',
    description:
      "Personalise the tag with your pet's name and selected design options. Each tag is linked to a unique QR identity.",
    badgeBg: 'bg-[#0868C5] text-[#F3EBD8]',
    panelBg: 'bg-[#FFD000]/30',
    visual: 'customizer' as const,
  },
  {
    step: '03',
    title: 'SET UP THEIR DIGITAL PROFILE',
    description:
      'Add your contact information, emergency contacts, medical details and handling instructions. Configure what a finder can see.',
    badgeBg: 'bg-[#FF9900] text-[#171717]',
    panelBg: 'bg-[#0868C5]/10',
    visual: 'privacy' as const,
  },
  {
    step: '04',
    title: "ATTACH IT AND YOU'RE READY",
    description:
      "Attach the tag to your pet's collar or harness. Their QR identity is ready to help someone identify them if they ever wander off.",
    badgeBg: 'bg-[#164E41] text-[#F3EBD8]',
    panelBg: 'bg-[#164E41]/10',
    visual: 'collar' as const,
  },
]

const finderStages = [
  {
    step: '01',
    title: 'A FINDER SPOTS YOUR PET',
    description:
      'Someone notices your dog or cat wandering without their owner and sees the Pawback tag.',
    icon: Eye,
    bg: 'bg-[#FFD000]',
    text: 'text-[#171717]',
    image: '/images/editorial/step-golden.jpg',
    imageAlt: 'Friendly golden retriever wearing a bright collar with a visible pet ID tag',
  },
  {
    step: '02',
    title: 'THEY SCAN THE QR CODE',
    description:
      "They open their phone camera, scan the tag and are taken directly to your pet's public digital profile. No app installation or registration required.",
    icon: Camera,
    bg: 'bg-[#0868C5]',
    text: 'text-[#F3EBD8]',
    isScanVisual: true,
  },
  {
    step: '03',
    title: 'THEY IDENTIFY YOUR PET',
    description:
      "They can see the permitted information you've shared, such as your pet's photograph, name, breed and important handling instructions.",
    icon: Smartphone,
    bg: 'bg-[#FFFDF7]',
    text: 'text-[#171717]',
    isMiniProfile: true,
  },
  {
    step: '04',
    title: 'THEY CONTACT YOU',
    description:
      'Depending on your privacy settings, they can use available contact options or submit a found-pet report.',
    icon: MessageCircle,
    bg: 'bg-[#FF9900]',
    text: 'text-[#171717]',
    image: '/images/editorial/step-tabby.jpg',
    imageAlt: 'Orange tabby cat wearing a collar and ID tag',
  },
  {
    step: '05',
    title: 'YOU WORK TOWARDS A REUNION',
    description: 'You and the finder can coordinate getting your pet safely back home.',
    icon: HeartHandshake,
    bg: 'bg-[#164E41]',
    text: 'text-[#F3EBD8]',
    image: '/images/editorial/story-indie.jpg',
    imageAlt: 'Happy pet owner hugging their dog after a safe reunion',
  },
]

const profileFeatures = [
  {
    title: 'Pet photograph and identification details',
    detail: 'Name, species, breed, approximate age, colour and distinguishing marks.',
  },
  {
    title: 'Owner contact options',
    detail: 'Opt-in Call Owner and WhatsApp Owner buttons — hide them anytime for privacy.',
  },
  {
    title: 'Emergency contacts',
    detail: 'Add backup family or friend contacts you choose to mark visible on the public page.',
  },
  {
    title: 'Allergies and medical warnings',
    detail: 'Surface vital health cautions right when a stranger cares for your pet.',
  },
  {
    title: 'Handling instructions',
    detail: 'Share shyness warnings or calming tips so finders approach safely.',
  },
  {
    title: 'Privacy-controlled information',
    detail: 'Toggle visibility per field — private notes and home addresses stay hidden.',
  },
  {
    title: 'Found-pet reporting',
    detail: 'Always-on privacy-safe form with optional, consent-based location sharing.',
  },
]

const controlBlocks = [
  {
    title: 'UPDATE ANYTIME',
    description:
      "Change your contact information without replacing the QR identity. Updating your pet's digital profile never requires buying a new physical tag.",
    icon: RefreshCw,
    bg: 'bg-[#FFD000]',
    text: 'text-[#171717]',
    iconBg: 'bg-[#171717] text-[#FFD000]',
  },
  {
    title: 'PRIVACY CONTROLS',
    description:
      'Choose which information is available to finders. Keep direct phone numbers hidden and rely on found-pet reports whenever you prefer.',
    icon: Lock,
    bg: 'bg-[#0868C5]',
    text: 'text-[#F3EBD8]',
    iconBg: 'bg-[#FFD000] text-[#171717]',
  },
  {
    title: 'UNIQUE QR IDENTITY',
    description:
      'Each tag links to its associated pet profile through a permanent, unique QR token — and lost tags can be revoked from your dashboard.',
    icon: QrCode,
    bg: 'bg-[#FF9900]',
    text: 'text-[#171717]',
    iconBg: 'bg-[#171717] text-[#F3EBD8]',
  },
  {
    title: 'NO RECURRING FEES',
    description:
      'No GPS hardware or monthly tracking subscription. Maintain your pet profile and recovery controls without ongoing tracking bills.',
    icon: Wallet,
    bg: 'bg-[#164E41]',
    text: 'text-[#F3EBD8]',
    iconBg: 'bg-[#FFD000] text-[#171717]',
  },
]

const doesList = [
  'Identifies your pet through a unique QR code.',
  'Gives finders access to permitted pet information.',
  'Helps finders contact owners.',
  'Supports found-pet reporting.',
  "Allows owners to maintain their pet's digital profile.",
]

const doesntList = [
  "Track your pet's live GPS location.",
  'Automatically detect when your pet goes missing.',
  'Guarantee that a missing pet will be recovered.',
  'Replace responsible supervision or microchipping.',
]

export function HowItWorksPage() {
  return (
    <div className="overflow-x-clip bg-[#F3EBD8] text-[#171717]">
      {/* ============ 1. DISTINCT PRODUCT EXPLAINER HERO ============ */}
      <section className="relative overflow-hidden border-b-2 border-[#171717] bg-[#0868C5] pb-16 pt-10 text-[#F3EBD8] sm:pb-20 sm:pt-14">
        <OrganicBlob
          fill="#FFD000"
          variant="b"
          className="animate-float-slow absolute -left-32 -top-28 h-[380px] w-[380px] opacity-25"
        />
        <OrganicBlob
          fill="#FF9900"
          variant="c"
          className="animate-float-reverse absolute -bottom-32 -right-24 h-[360px] w-[360px] opacity-80"
        />

        <div className="relative z-10 mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid items-center gap-10 lg:grid-cols-12">
            {/* Editorial stacked text */}
            <div className="lg:col-span-6">
              <StickerLabel className="bg-[#FFD000] text-[#171717]" rotate="-rotate-1">
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                HOW PAWBACK WORKS
              </StickerLabel>

              <h1 className="mt-6 font-editorial text-[clamp(2.9rem,6.5vw,5.6rem)] uppercase leading-[0.94] text-[#F3EBD8]">
                A TAG THAT DOES MORE THAN{' '}
                <span className="text-[#FFD000]">SAY THEIR NAME.</span>
              </h1>

              <div className="mt-4 inline-block">
                <p className="font-sans text-xl font-extrabold italic tracking-tight text-[#FFD000] sm:text-2xl">
                  One scan. One connection. A better chance of finding their way home.
                </p>
                <SquiggleAccent stroke="#FF9900" className="mt-1 h-4 w-56 sm:w-80" />
              </div>

              <p className="mt-4 max-w-xl text-base font-medium leading-relaxed text-[#F3EBD8]/90 sm:text-lg">
                Pawback combines a personalised physical QR tag with a digital pet profile, making
                it easier for someone who finds your missing pet to identify them and reach you.
              </p>

              <div className="mt-8 flex flex-wrap gap-4">
                <Link to="/products">
                  <Button variant="secondary" size="lg" className="px-8 py-4 text-sm">
                    EXPLORE OUR TAGS
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Button>
                </Link>
              </div>
            </div>

            {/* Distinct Dog & Cat Duo Collage wearing visible collars & QR tags */}
            <div className="relative lg:col-span-6">
              <div className="grid grid-cols-12 items-center gap-4">
                <div className="col-span-7 overflow-hidden rounded-[2.25rem] border-[3px] border-[#171717] bg-[#C91C18] shadow-editorial-lg -rotate-2 transition-transform duration-300 hover:rotate-0">
                  <img
                    src="/images/editorial/cta-labrador.jpg"
                    alt="Happy Labrador Retriever wearing a green collar with a gleaming circular Pawback tag"
                    className="aspect-[3/4] w-full object-cover"
                  />
                </div>
                <div className="col-span-5 space-y-4">
                  <div className="overflow-hidden rounded-[2rem] border-[3px] border-[#171717] bg-[#FFD000] shadow-editorial rotate-2 transition-transform duration-300 hover:rotate-0">
                    <img
                      src="/images/editorial/step-tabby.jpg"
                      alt="Orange tabby cat wearing a forest-green collar and shiny circular pet tag"
                      className="aspect-square w-full object-cover"
                    />
                  </div>
                  <div className="flex items-center justify-center rounded-[1.75rem] border-[3px] border-[#171717] bg-[#FFFDF7] p-3 shadow-editorial -rotate-1">
                    <TagPreviewCanvas
                      compact
                      shape="ROUND"
                      colourHex="#FFD000"
                      finish="Glossy"
                      petName="LUNA"
                      font="DM Sans"
                      decoration="paw"
                      qrTokenMasked="••••7H4Q"
                    />
                  </div>
                </div>
              </div>
              <StarburstBadge
                bg="#C91C18"
                text="#F3EBD8"
                className="absolute -bottom-5 -left-2 h-24 w-24 sm:-left-5"
              >
                <span className="text-[10px] leading-tight">
                  DOGS
                  <br />
                  &amp; CATS
                  <br />
                  WELCOME
                </span>
              </StarburstBadge>
            </div>
          </div>
        </div>
      </section>

      {/* ============ 2. FROM PURCHASE TO PROTECTION (OWNER JOURNEY) ============ */}
      <section className="relative bg-[#F3EBD8] py-20 sm:py-28">
        <EditorialPaw
          fill="#FF9900"
          className="absolute left-6 top-16 hidden h-24 w-24 -rotate-12 opacity-40 lg:block"
        />

        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-3xl">
            <StickerLabel className="bg-[#FFD000] text-[#171717]" rotate="rotate-1">
              FROM PURCHASE TO PROTECTION
            </StickerLabel>
            <h2 className="mt-5 font-editorial text-[clamp(2.6rem,6vw,4.9rem)] uppercase text-[#171717]">
              FOUR STEPS TO A <span className="text-[#164E41]">SMARTER PET ID.</span>
            </h2>
            <p className="mt-3 max-w-2xl text-base font-medium leading-relaxed text-[#524E45] sm:text-lg">
              Getting your pet protected is simple. Here&apos;s how your Pawback tag goes from our
              collection to their collar.
            </p>
          </div>

          <div className="mt-14 space-y-6">
            {ownerSteps.map((s, idx) => (
              <article
                key={s.step}
                className={`grid items-center gap-6 overflow-hidden rounded-[2rem] border-2 border-[#171717] p-5 shadow-editorial sm:p-8 lg:grid-cols-12 ${s.panelBg}`}
              >
                {/* Copy column (alternating sides for editorial rhythm) */}
                <div
                  className={`space-y-3 lg:col-span-6 ${idx % 2 === 1 ? 'lg:order-2' : 'lg:order-1'}`}
                >
                  <div className="inline-flex items-center gap-2.5">
                    <span
                      className={`inline-flex h-10 items-center justify-center rounded-full border-2 border-[#171717] px-4 font-editorial text-xl leading-none ${s.badgeBg}`}
                    >
                      STEP {s.step}
                    </span>
                  </div>
                  <h3 className="font-editorial text-3xl uppercase leading-[0.98] text-[#171717] sm:text-4xl">
                    {s.title}
                  </h3>
                  <p className="max-w-lg text-base font-medium leading-relaxed text-[#524E45]">
                    {s.description}
                  </p>
                </div>

                {/* Visual column */}
                <div className={`lg:col-span-6 ${idx % 2 === 1 ? 'lg:order-1' : 'lg:order-2'}`}>
                  {s.visual === 'materials' && (
                    <div className="grid grid-cols-4 gap-2.5">
                      {[
                        { src: '/images/tags/polymer.png', label: 'Polymer' },
                        { src: '/images/tags/acrylic.png', label: 'Acrylic' },
                        { src: '/images/tags/steel.png', label: 'Steel' },
                        { src: '/images/tags/premium.png', label: 'Engraved' },
                      ].map((t) => (
                        <div
                          key={t.src}
                          className="overflow-hidden rounded-2xl border-2 border-[#171717] bg-[#FFFDF7]"
                        >
                          <img
                            src={t.src}
                            alt={`${t.label} QR tag`}
                            className="aspect-square w-full object-cover"
                          />
                          <p className="border-t-2 border-[#171717] py-1 text-center text-[10px] font-extrabold uppercase tracking-wider text-[#171717]">
                            {t.label}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}

                  {s.visual === 'customizer' && (
                    <div className="flex flex-wrap items-center justify-center gap-4 rounded-3xl border-2 border-[#171717] bg-[#FFFDF7] p-5">
                      <TagPreviewCanvas
                        compact
                        shape="PAW"
                        colourHex="#FFD000"
                        finish="Glossy"
                        petName="MILO"
                        font="DM Sans"
                        decoration="none"
                        qrTokenMasked="••••8K2P"
                      />
                      <TagPreviewCanvas
                        compact
                        shape="SHIELD"
                        colourHex="#164E41"
                        finish="Brushed"
                        petName="COCOA"
                        font="Manrope"
                        decoration="paw"
                        qrTokenMasked="••••4R9M"
                      />
                    </div>
                  )}

                  {s.visual === 'privacy' && (
                    <div className="rounded-3xl border-2 border-[#171717] bg-[#FFFDF7] p-5 space-y-2.5">
                      <p className="text-xs font-extrabold uppercase tracking-wider text-[#0868C5]">
                        Owner Dashboard Controls
                      </p>
                      {[
                        { label: 'Public Photo & Breed', on: true },
                        { label: 'Allergies & Handling Tips', on: true },
                        { label: 'Direct Call / WhatsApp', on: true },
                        { label: 'Private Home Address', on: false },
                      ].map((row) => (
                        <div
                          key={row.label}
                          className="flex items-center justify-between rounded-xl border-2 border-[#171717]/15 bg-[#F3EBD8] px-3.5 py-2.5 text-sm font-bold text-[#171717]"
                        >
                          <span>{row.label}</span>
                          <span
                            className={`rounded-full border border-[#171717] px-2.5 py-0.5 text-[10px] font-extrabold uppercase ${
                              row.on
                                ? 'bg-[#164E41] text-[#F3EBD8]'
                                : 'bg-[#C91C18] text-[#F3EBD8]'
                            }`}
                          >
                            {row.on ? 'Visible' : 'Hidden'}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}

                  {s.visual === 'collar' && (
                    <div className="overflow-hidden rounded-3xl border-2 border-[#171717] bg-[#FFFDF7]">
                      <img
                        src="/images/editorial/persian-cat.jpg"
                        alt="Persian cat wearing a collar and shiny circular Pawback ID tag"
                        className="aspect-[16/9] w-full object-cover object-center"
                      />
                    </div>
                  )}
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* ============ 3. FIVE-STAGE FINDER & RECOVERY JOURNEY ============ */}
      <WaveDivider fill="#171717" />
      <section className="relative bg-[#171717] pb-24 pt-14 text-[#F3EBD8] sm:pb-28 sm:pt-18">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-3xl">
            <StickerLabel className="bg-[#C91C18] text-[#F3EBD8]" rotate="-rotate-1">
              WHEN SOMEONE FINDS YOUR PET
            </StickerLabel>
            <h2 className="mt-5 font-editorial text-[clamp(2.6rem,6vw,5rem)] uppercase leading-[0.95] text-[#FFD000]">
              HERE&apos;S WHERE ONE LITTLE SCAN MAKES A BIG DIFFERENCE.
            </h2>
            <p className="mt-4 max-w-2xl text-base font-medium leading-relaxed text-[#F3EBD8]/85 sm:text-lg">
              If your pet ever wanders off, their Pawback tag helps a stranger become someone who
              can help bring them home.
            </p>
          </div>

          <div className="mt-14 grid gap-6 md:grid-cols-2 lg:grid-cols-5">
            {finderStages.map((stage) => {
              const Icon = stage.icon
              return (
                <article
                  key={stage.step}
                  className={`flex flex-col overflow-hidden rounded-[2rem] border-2 border-[#F3EBD8] ${stage.bg} ${stage.text}`}
                >
                  <div className="relative aspect-[4/3] overflow-hidden border-b-2 border-[#171717]">
                    {stage.isScanVisual ? (
                      <div className="relative flex h-full w-full items-center justify-center bg-[#064A8D] p-3">
                        <div className="relative flex h-full w-full items-center justify-center rounded-2xl border-2 border-[#FFD000]/60 bg-[#171717]/25">
                          <span className="absolute left-2 top-2 h-4 w-4 border-l-4 border-t-4 border-[#FFD000]" />
                          <span className="absolute right-2 top-2 h-4 w-4 border-r-4 border-t-4 border-[#FFD000]" />
                          <span className="absolute bottom-2 left-2 h-4 w-4 border-b-4 border-l-4 border-[#FFD000]" />
                          <span className="absolute bottom-2 right-2 h-4 w-4 border-b-4 border-r-4 border-[#FFD000]" />
                          <div className="flex flex-col items-center gap-1 rounded-xl border-2 border-[#171717] bg-[#FFFDF7] px-3 py-2 text-[#171717] shadow-editorial-sm">
                            <QrCode className="h-12 w-12 text-[#171717]" aria-hidden="true" />
                            <span className="rounded-full bg-[#FFD000] px-2 py-0.5 text-[9px] font-extrabold uppercase">
                              Open Profile ↗
                            </span>
                          </div>
                        </div>
                      </div>
                    ) : stage.isMiniProfile ? (
                      <div className="flex h-full w-full flex-col justify-between bg-[#F3EBD8] p-3 text-[#171717]">
                        <div className="flex items-center justify-between">
                          <span className="rounded-full bg-[#C91C18] px-2 py-0.5 text-[9px] font-extrabold uppercase text-[#F3EBD8]">
                            Missing
                          </span>
                          <span className="text-[9px] font-extrabold uppercase text-[#524E45]">
                            Browser ID
                          </span>
                        </div>
                        <div className="flex items-center gap-2.5 rounded-xl border-2 border-[#171717] bg-[#FFFDF7] p-2">
                          <img
                            src="/images/editorial/step-golden.jpg"
                            alt="Representative profile thumbnail"
                            className="h-11 w-11 rounded-lg border border-[#171717] object-cover"
                          />
                          <div className="min-w-0">
                            <p className="truncate font-editorial text-lg leading-none">BRUNO</p>
                            <p className="truncate text-[10px] font-bold text-[#524E45]">
                              Dog • Friendly, shy
                            </p>
                          </div>
                        </div>
                        <div className="grid grid-cols-2 gap-1.5 text-[9px] font-extrabold uppercase">
                          <span className="rounded-full bg-[#164E41] py-1 text-center text-[#F3EBD8]">
                            Call
                          </span>
                          <span className="rounded-full border border-[#171717] bg-[#FFD000] py-1 text-center text-[#171717]">
                            Found Form
                          </span>
                        </div>
                      </div>
                    ) : (
                      <img
                        src={stage.image}
                        alt={stage.imageAlt}
                        className="h-full w-full object-cover"
                      />
                    )}
                    <span className="absolute left-3 top-3 rounded-full border-2 border-[#171717] bg-[#171717] px-2.5 py-0.5 font-editorial text-base leading-none text-[#FFD000]">
                      {stage.step}
                    </span>
                  </div>

                  <div className="flex flex-1 flex-col p-4">
                    <div className="mb-2 inline-flex h-8 w-8 items-center justify-center rounded-full border-2 border-[#171717] bg-[#FFFDF7] text-[#171717]">
                      <Icon className="h-4 w-4" aria-hidden="true" />
                    </div>
                    <h3 className="font-editorial text-xl uppercase leading-tight">{stage.title}</h3>
                    <p className="mt-2 text-xs font-medium leading-relaxed opacity-90">
                      {stage.description}
                    </p>
                  </div>
                </article>
              )
            })}
          </div>
        </div>
      </section>
      <WaveDivider fill="#171717" flip />

      {/* ============ 4. DIGITAL PET PROFILE SHOWCASE ============ */}
      <section className="relative bg-[#F3EBD8] py-20 sm:py-28">
        <div className="mx-auto grid max-w-7xl items-center gap-12 px-4 sm:px-6 lg:grid-cols-12 lg:px-8">
          {/* Representative Phone Mockup matching actual PublicPetPage.tsx */}
          <div className="mx-auto w-full max-w-sm lg:col-span-5">
            <div className="rounded-[2.75rem] border-[4px] border-[#171717] bg-[#171717] p-3 shadow-editorial-lg">
              <div className="mx-auto mb-2.5 h-1.5 w-16 rounded-full bg-[#F3EBD8]/30" />
              <div className="overflow-hidden rounded-[2rem] bg-[#F3EBD8] text-[#171717]">
                {/* Header matching PublicPetPage */}
                <div className="flex items-center justify-between border-b-2 border-[#171717]/15 bg-[#FFFDF7] px-4 py-2.5">
                  <span className="font-editorial text-base tracking-wide text-[#171717]">
                    PAWBACK
                  </span>
                  <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#524E45]">
                    Pet ID Card
                  </span>
                </div>

                <div className="space-y-3 p-3.5">
                  {/* Missing Banner */}
                  <div className="rounded-2xl border-2 border-[#171717] bg-[#C91C18] px-3 py-2 text-[#F3EBD8]">
                    <p className="text-[10px] font-extrabold uppercase tracking-wider">
                      Missing Pet — Please Help
                    </p>
                    <p className="text-[11px] leading-snug opacity-95">
                      Shy around loud noises. Please contact my family right away.
                    </p>
                  </div>

                  {/* Pet Card */}
                  <div className="overflow-hidden rounded-2xl border-2 border-[#171717] bg-[#FFFDF7]">
                    <img
                      src="/images/editorial/step-golden.jpg"
                      alt="Representative Pawback public pet ID card photograph"
                      className="aspect-[16/10] w-full object-cover"
                    />
                    <div className="space-y-2.5 p-3">
                      <div className="flex items-center justify-between gap-2">
                        <p className="font-editorial text-2xl leading-none text-[#171717]">BRUNO</p>
                        <Badge variant="danger">Missing</Badge>
                      </div>
                      <p className="text-[11px] font-medium text-[#524E45]">
                        Dog • Golden Retriever • Male • 3 yrs
                      </p>
                      <div className="grid grid-cols-2 gap-2 text-[10px] font-extrabold uppercase">
                        <span className="inline-flex items-center justify-center gap-1 rounded-full bg-[#164E41] py-2 text-[#F3EBD8]">
                          <Phone className="h-3 w-3" aria-hidden="true" />
                          Call Owner
                        </span>
                        <span className="inline-flex items-center justify-center gap-1 rounded-full bg-[#164E41] py-2 text-[#F3EBD8]">
                          <MessageCircle className="h-3 w-3" aria-hidden="true" />
                          WhatsApp
                        </span>
                      </div>
                      <div className="flex items-center justify-center gap-1.5 rounded-full border-2 border-[#171717] bg-[#FFD000] py-2 text-[10px] font-extrabold uppercase text-[#171717]">
                        <Flag className="h-3 w-3" aria-hidden="true" />
                        I Have Found This Pet
                      </div>
                    </div>
                  </div>

                  {/* Medical & Handling */}
                  <div className="space-y-1.5 rounded-2xl border-2 border-[#171717] bg-[#FFFDF7] p-3 text-[11px]">
                    <div className="flex items-start gap-1.5">
                      <HeartPulse
                        className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#C91C18]"
                        aria-hidden="true"
                      />
                      <div>
                        <p className="text-[9px] font-extrabold uppercase tracking-wider text-[#C91C18]">
                          Medical Warning
                        </p>
                        <p className="font-medium text-[#171717]">
                          Allergic to chicken. Takes daily thyroid tablet.
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
              <p className="mt-2.5 text-center text-[10px] font-bold uppercase tracking-wider text-[#F3EBD8]/70">
                Representative public profile preview
              </p>
            </div>
          </div>

          {/* Feature explanations */}
          <div className="space-y-6 lg:col-span-7">
            <div>
              <StickerLabel className="bg-[#0868C5] text-[#F3EBD8]" rotate="rotate-1">
                DIGITAL PET PROFILE
              </StickerLabel>
              <h2 className="mt-5 font-editorial text-[clamp(2.6rem,5.5vw,4.6rem)] uppercase text-[#171717]">
                MORE THAN A NAME <span className="text-[#C91C18]">AND A PHONE NUMBER.</span>
              </h2>
              <p className="mt-3 max-w-xl text-base font-medium leading-relaxed text-[#524E45] sm:text-lg">
                Your pet&apos;s QR tag opens a digital identity designed to give finders the
                information they need.
              </p>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              {profileFeatures.map((f) => (
                <div
                  key={f.title}
                  className="flex items-start gap-3 rounded-2xl border-2 border-[#171717] bg-[#FFFDF7] p-4 shadow-editorial-sm"
                >
                  <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 border-[#171717] bg-[#FFD000] text-[#171717]">
                    <Check className="h-3.5 w-3.5" strokeWidth={3} aria-hidden="true" />
                  </span>
                  <div>
                    <h3 className="text-sm font-extrabold text-[#171717]">{f.title}</h3>
                    <p className="mt-0.5 text-xs font-medium leading-relaxed text-[#524E45]">
                      {f.detail}
                    </p>
                  </div>
                </div>
              ))}
            </div>

            <Card className="border-[#164E41] bg-[#164E41] p-5 text-[#F3EBD8] shadow-editorial">
              <div className="flex items-start gap-3">
                <ShieldCheck className="mt-0.5 h-6 w-6 shrink-0 text-[#FFD000]" aria-hidden="true" />
                <div>
                  <p className="font-editorial text-xl uppercase tracking-wide text-[#FFD000]">
                    YOU CONTROL YOUR PET&apos;S PUBLIC INFORMATION.
                  </p>
                  <p className="mt-1 text-sm font-medium text-[#F3EBD8]/90">
                    Private notes and sensitive home details are not automatically exposed to people
                    scanning the QR code.
                  </p>
                </div>
              </div>
            </Card>
          </div>
        </div>
      </section>

      {/* ============ 5. YOUR TAG, YOUR CONTROL ============ */}
      <section className="border-y-2 border-[#171717] bg-[#FFFDF7] py-20 sm:py-24">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-3xl">
            <StickerLabel className="bg-[#FFD000] text-[#171717]" rotate="-rotate-1">
              YOUR TAG, YOUR CONTROL
            </StickerLabel>
            <h2 className="mt-5 font-editorial text-[clamp(2.6rem,5.8vw,4.8rem)] uppercase text-[#171717]">
              LIFE CHANGES. <span className="text-[#0868C5]">THEIR ID DOESN&apos;T HAVE TO.</span>
            </h2>
          </div>

          <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {controlBlocks.map((b) => {
              const Icon = b.icon
              return (
                <article
                  key={b.title}
                  className={`flex flex-col rounded-[2rem] border-2 border-[#171717] p-6 shadow-editorial ${b.bg} ${b.text}`}
                >
                  <span
                    className={`inline-flex h-12 w-12 items-center justify-center rounded-2xl border-2 border-[#171717] ${b.iconBg}`}
                  >
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <h3 className="mt-5 font-editorial text-2xl uppercase leading-none">{b.title}</h3>
                  <p className="mt-3 text-sm font-medium leading-relaxed opacity-90">
                    {b.description}
                  </p>
                </article>
              )
            })}
          </div>
        </div>
      </section>

      {/* ============ 6. WHAT PAWBACK IS AND ISN'T ============ */}
      <section className="bg-[#F3EBD8] py-20 sm:py-28">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <div className="text-center">
            <StickerLabel className="bg-[#C91C18] text-[#F3EBD8]">
              CLEAR &amp; HONEST
            </StickerLabel>
            <h2 className="mt-5 font-editorial text-[clamp(2.6rem,6vw,4.8rem)] uppercase text-[#171717]">
              SMART IDENTIFICATION.{' '}
              <span className="text-[#C91C18]">NOT SATELLITE TRACKING.</span>
            </h2>
          </div>

          <div className="mt-12 grid gap-7 md:grid-cols-2">
            {/* DOES */}
            <div className="rounded-[2.25rem] border-[3px] border-[#171717] bg-[#164E41] p-7 text-[#F3EBD8] shadow-editorial-lg sm:p-9">
              <div className="inline-flex items-center gap-2 rounded-full border-2 border-[#171717] bg-[#FFD000] px-4 py-1 text-xs font-extrabold uppercase tracking-wider text-[#171717]">
                <Check className="h-4 w-4" strokeWidth={3} aria-hidden="true" />
                WHAT PAWBACK DOES
              </div>
              <ul className="mt-6 space-y-4">
                {doesList.map((item) => (
                  <li key={item} className="flex items-start gap-3 text-base font-bold">
                    <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 border-[#171717] bg-[#FFD000] text-[#171717]">
                      <Check className="h-3.5 w-3.5" strokeWidth={3} aria-hidden="true" />
                    </span>
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            {/* DOESN'T DO */}
            <div className="rounded-[2.25rem] border-[3px] border-[#171717] bg-[#FFFDF7] p-7 text-[#171717] shadow-editorial-lg sm:p-9">
              <div className="inline-flex items-center gap-2 rounded-full border-2 border-[#171717] bg-[#C91C18] px-4 py-1 text-xs font-extrabold uppercase tracking-wider text-[#F3EBD8]">
                <X className="h-4 w-4" strokeWidth={3} aria-hidden="true" />
                WHAT PAWBACK DOESN&apos;T DO
              </div>
              <ul className="mt-6 space-y-4">
                {doesntList.map((item) => (
                  <li key={item} className="flex items-start gap-3 text-base font-bold text-[#171717]">
                    <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 border-[#171717] bg-[#FCE5E4] text-[#C91C18]">
                      <X className="h-3.5 w-3.5" strokeWidth={3} aria-hidden="true" />
                    </span>
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </section>

      {/* ============ 7. FINAL PURCHASE CTA ============ */}
      <section className="relative overflow-hidden border-t-2 border-[#171717] bg-[#FFD000] py-20 text-[#171717] sm:py-24">
        <OrganicBlob
          fill="#FF9900"
          variant="a"
          className="absolute -right-24 -top-24 h-[380px] w-[380px] opacity-80"
        />
        <div className="relative z-10 mx-auto max-w-4xl px-4 text-center sm:px-6">
          <StickerLabel className="bg-[#FFFDF7] text-[#171717]" rotate="rotate-1">
            GET THEM PROTECTED
          </StickerLabel>
          <h2 className="mt-6 font-editorial text-[clamp(2.8rem,6.5vw,5.4rem)] uppercase leading-[0.95] text-[#171717]">
            READY FOR THEIR NEXT ADVENTURE?
          </h2>
          <p className="mt-2 font-editorial text-2xl uppercase text-[#C91C18] sm:text-4xl">
            MAKE SURE THEY HAVE A WAY HOME.
          </p>
          <p className="mx-auto mt-4 max-w-xl text-base font-semibold leading-relaxed text-[#171717]/85 sm:text-lg">
            Choose a personalised Pawback QR tag and give your favourite companion an identity that
            goes wherever they do.
          </p>
          <div className="mt-8 flex flex-wrap items-center justify-center gap-4">
            <Link to="/products">
              <Button size="lg" variant="primary" className="px-9 py-4 text-base">
                SHOP ALL QR TAGS
                <ArrowRight className="h-5 w-5" aria-hidden="true" />
              </Button>
            </Link>
          </div>
        </div>
      </section>
    </div>
  )
}
