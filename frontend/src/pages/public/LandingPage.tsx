import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import {
  ArrowRight,
  Check,
  ChevronDown,
  Gift,
  KeyRound,
  Lock,
  Palette,
  PhoneOff,
  RefreshCw,
  ShieldAlert,
  Sparkles,
  Store,
  Tag,
} from 'lucide-react'
import {
  DashedTrail,
  HandDrawnArrow,
  HandwrittenNote,
  OrganicBlob,
  SparkleStar,
  SquiggleAccent,
  StarburstBadge,
  StickerLabel,
  TapeStrip,
} from '@/components/common/EditorialGraphics'
import {
  FloatingSticker,
  InteractiveQrDemo,
  PawTrail,
  PetMascot,
  RollingTennisBall,
} from '@/components/common/InteractiveBrand'
import {
  AnimatedTicker,
  OrganicSectionTransition,
  ParallaxFrame,
  ScrollReveal,
} from '@/components/common/MotionSystem'
import { Button } from '@/components/ui'
import { studioApi } from '@/features/studio/studioApi'
import { usePageMeta } from '@/lib/usePageMeta'
import { formatINR } from '@/types/admin'

const journeyStages = [
  {
    step: '01',
    title: 'TAG YOUR PET.',
    caption: 'clip on in seconds',
    description:
      'Pick a personalised Pawback tag and clip it onto their collar or harness. Each tag carries a unique QR identity.',
    image: '/images/editorial/journey-clip.jpg',
    imageAlt: 'Close-up of fingers clipping a matte yellow-and-black ID tag onto a blue dog collar',
    accentBg: 'bg-[#FFD000] text-[#171717]',
    cardRot: '-rotate-2',
    tapeClass: '-top-3 left-6 -rotate-6',
    reveal: 'slide-left' as const,
  },
  {
    step: '02',
    title: 'SOMEONE FINDS THEM.',
    caption: 'out on an adventure',
    description:
      'A neighbour or passerby notices your curious dog or cat exploring without you and spots the tag on their collar.',
    image: '/images/editorial/journey-explore.jpg',
    imageAlt: 'Curious tricolor Beagle exploring along a leafy neighborhood sidewalk',
    accentBg: 'bg-[#FF9900] text-[#171717]',
    cardRot: 'rotate-1',
    tapeClass: '-top-3 right-6 rotate-3',
    reveal: 'fade-up' as const,
  },
  {
    step: '03',
    title: 'THEY SCAN THE TAG.',
    caption: 'no app needed',
    description:
      'One quick scan with a smartphone camera opens your pet’s digital ID directly in their browser — no signup required.',
    image: '/images/editorial/journey-scan.jpg',
    imageAlt: 'Bystander crouching outdoors holding a smartphone camera near a dog collar tag',
    accentBg: 'bg-[#0868C5] text-[#F3EBD8]',
    cardRot: '-rotate-1',
    tapeClass: '-top-3 left-8 rotate-2',
    hasViewfinder: true,
    hasScanDemo: true,
    reveal: 'scale-settle' as const,
  },
  {
    step: '04',
    title: 'YOU RECONNECT.',
    caption: 'best feeling ever',
    description:
      'They see your permitted contact options or send a found-pet report so you can bring your companion home.',
    image: '/images/editorial/journey-reunion.jpg',
    imageAlt: 'Joyful pet owner laughing and hugging their fluffy dog in golden-hour park sunlight',
    accentBg: 'bg-[#164E41] text-[#F3EBD8]',
    cardRot: 'rotate-2',
    tapeClass: '-top-3 right-8 -rotate-3',
    reveal: 'slide-right' as const,
  },
]

const whyItems = [
  {
    title: 'NO GPS HARDWARE',
    description: 'No batteries, tracking devices or complicated installations.',
    icon: PhoneOff,
    pill: 'bg-[#FFD000] text-[#171717]',
  },
  {
    title: 'NO MONTHLY SUBSCRIPTION',
    description: 'Pay for your tag without recurring tracking fees.',
    icon: Tag,
    pill: 'bg-[#FF9900] text-[#171717]',
  },
  {
    title: 'PERSONALISED DESIGNS',
    description: 'Choose colours, shapes and styles that suit your pet.',
    icon: Palette,
    pill: 'bg-[#0868C5] text-[#F3EBD8]',
  },
  {
    title: 'EDITABLE DIGITAL ID',
    description: 'Update your contact details without replacing the QR identity.',
    icon: RefreshCw,
    pill: 'bg-[#F3EBD8] text-[#171717]',
  },
  {
    title: 'PRIVACY-FIRST CONTACT',
    description: 'Control which information finders can see.',
    icon: Lock,
    pill: 'bg-[#C91C18] text-[#F3EBD8]',
  },
  {
    title: 'EMERGENCY PET INFORMATION',
    description: 'Share important medical and handling instructions.',
    icon: ShieldAlert,
    pill: 'bg-[#171717] text-[#FFD000]',
  },
]

const productShowcaseMeta: Array<{
  slug: string
  fallbackName: string
  tagline: string
  bg: string
  tagBg: string
  text?: string
  image: string
  layout: 'wide' | 'tall'
  mood: string
  hoverCue: string
}> = [
  {
    slug: 'basic-waterproof-qr-tag',
    fallbackName: 'Waterproof Polymer',
    tagline: 'Lightweight and affordable — built for daily zoomies, puddles, and muddy parks.',
    bg: 'bg-[#FFD000]',
    tagBg: 'bg-[#171717] text-[#FFD000]',
    image: '/images/tags/polymer.png',
    layout: 'wide',
    mood: 'Everyday pick',
    hoverCue: 'Made for little explorers',
  },
  {
    slug: 'acrylic-qr-tag',
    fallbackName: 'Acrylic',
    tagline: 'Colourful and customisable with crisp, glossy edges.',
    bg: 'bg-[#0868C5]',
    tagBg: 'bg-[#FFD000] text-[#171717]',
    text: 'text-[#F3EBD8]',
    image: '/images/tags/acrylic.png',
    layout: 'tall',
    mood: 'Bold colour pops',
    hoverCue: 'Find their colour',
  },
  {
    slug: 'stainless-steel-qr-tag',
    fallbackName: 'Stainless Steel',
    tagline: 'Durable and timeless for rough-and-tumble explorers.',
    bg: 'bg-[#FF9900]',
    tagBg: 'bg-[#171717] text-[#F3EBD8]',
    image: '/images/tags/steel.png',
    layout: 'tall',
    mood: 'Tough brushed finish',
    hoverCue: 'Pick their style',
  },
  {
    slug: 'premium-engraved-metal-tag',
    fallbackName: 'Premium Engraved Metal',
    tagline: 'For a more refined finish — black & gold precision-marked collar hardware.',
    bg: 'bg-[#164E41]',
    tagBg: 'bg-[#FFD000] text-[#171717]',
    text: 'text-[#F3EBD8]',
    image: '/images/tags/premium.png',
    layout: 'wide',
    mood: 'Signature heirloom',
    hoverCue: 'Their tag, their personality',
  },
]

const faqs = [
  {
    q: 'How does the Pawback QR tag work?',
    a: "Each physical Pawback tag carries a unique QR code linked to your pet's digital recovery profile. When someone scans the tag with a smartphone camera, it opens your pet's public profile so they can identify your pet, view care notes and reach you.",
  },
  {
    q: 'Does the person finding my pet need an app?',
    a: 'No. Scanning the QR code opens your pet’s profile directly in their phone browser. No app installation or finder account is required.',
  },
  {
    q: 'Is Pawback a GPS tracker?',
    a: 'No. Pawback is a QR-based pet identification and recovery tag. It has no GPS hardware, live location tracking or batteries to charge.',
  },
  {
    q: 'What information appears when someone scans the tag?',
    a: "Finders see your pet's photo, name, species and any details you choose to make public — such as medical notes, allergies, handling tips and permitted contact buttons (call, WhatsApp or a privacy-safe found-pet report).",
  },
  {
    q: 'Can I customise the tag?',
    a: 'Yes. Pick your material, design template, shape, colour, finish, typography and optional decorative icon inside our custom tag studio, and preview it live with your pet’s real QR code before ordering.',
  },
  {
    q: 'Does every physical tag have a unique QR code?',
    a: "Yes. Every tag is linked to a unique, permanent QR token generated specifically for your pet's profile.",
  },
  {
    q: 'Can I update my contact details later?',
    a: 'Yes. Update your phone number, emergency contacts, medical notes or privacy settings anytime in your dashboard — your existing tag keeps linking to the updated profile without replacement.',
  },
  {
    q: 'What happens if my tag gets damaged or lost?',
    a: 'You can revoke a lost tag immediately from your dashboard so it stops exposing your pet’s profile, and order a replacement physical tag linked to your pet’s identity.',
  },
  {
    q: 'Are there any monthly subscription charges?',
    a: 'No. You pay for your physical tag without any recurring GPS or tracking subscription fees.',
  },
  {
    q: 'Can I use Pawback for cats and other pets?',
    a: 'Absolutely. Pawback tags are made for dogs, cats and other companion animals, with lightweight materials and multiple sizes/shapes to suit collars and harnesses.',
  },
]

const tickerRowTop = [
  'NO GPS NEEDED.',
  'MADE FOR PETS.',
  'PERSONALISE THEIR TAG.',
  'ONE SCAN AWAY FROM HOME.',
  'NO MONTHLY FEES.',
  'DOGS, CATS & ALL PETS.',
]

const tickerRowBottom = [
  'WATERPROOF POLYMER',
  'COLOURFUL ACRYLIC',
  'STAINLESS STEEL',
  'ENGRAVED METAL',
  'UNIQUE QR ID INCLUDED',
  'PRIVACY FIRST',
]

export function LandingPage() {
  usePageMeta(
    'PAWBACK — Personalised QR Pet ID Tags | Online & Participating Stores',
    'Smart personalised QR collar tags for dogs, cats and companion pets. Buy online now and activate later, give as a gift, or activate a participating store tag with one simple scan.',
  )
  const [openFaq, setOpenFaq] = useState<number>(0)
  const [activeStage, setActiveStage] = useState<string | null>(null)

  const { data: categories } = useQuery({
    queryKey: ['tag-categories'],
    queryFn: () => studioApi.listCategories(),
    staleTime: 5 * 60 * 1000,
  })

  const categoryBySlug = new Map((categories ?? []).map((cat) => [cat.slug, cat]))

  return (
    <div className="relative overflow-x-clip bg-[#F3EBD8] text-[#171717]">
      {/* Single continuous dog-walking paw trail down the right outer margin */}
      <PawTrail />
      {/* ============ 1. HERO (SEQUENCED MOUNT ENTRANCE) ============ */}
      <section data-paw-bg="cream" className="relative bg-[#F3EBD8] pb-24 pt-10 sm:pb-28 sm:pt-12 lg:pt-14">
        {/* Isolated decorative backdrop layer — cannot clip text or buttons */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-0 overflow-hidden"
        >
          <OrganicBlob
            fill="#C91C18"
            variant="b"
            className="animate-float-reverse absolute -bottom-32 -left-24 h-[240px] w-[240px] opacity-95 sm:h-[320px] sm:w-[320px]"
          />
          <ScrollReveal
            immediate
            variant="pop"
            delayMs={480}
            className="absolute right-[44%] top-12 hidden lg:block"
          >
            <SparkleStar fill="#0868C5" className="h-10 w-10 rotate-12" />
          </ScrollReveal>
          <ScrollReveal
            immediate
            variant="pop"
            delayMs={560}
            className="absolute bottom-14 right-[46%] hidden lg:block"
          >
            <span className="block h-7 w-7 rounded-full border-2 border-[#171717] bg-[#FF9900]" />
          </ScrollReveal>
        </div>

        <div className="relative z-10 mx-auto grid max-w-7xl items-center gap-10 px-4 sm:px-6 lg:grid-cols-12 lg:gap-10 lg:px-8">
          {/* Left Typography Sequence */}
          <div className="lg:col-span-7">
            <ScrollReveal immediate variant="pop" delayMs={40}>
              <StickerLabel className="bg-[#FFD000] text-[#171717]">
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                PERSONALISED QR PET TAGS
              </StickerLabel>
            </ScrollReveal>

            <h1 className="mt-6 font-editorial text-[clamp(3rem,7.8vw,6.8rem)] uppercase text-[#171717]">
              <ScrollReveal immediate variant="clip-up" delayMs={110}>
                <span className="block">THEY WANDER.</span>
              </ScrollReveal>
              <ScrollReveal immediate variant="clip-up" delayMs={210}>
                <span className="block text-[#C91C18]">WE HELP THEM</span>
              </ScrollReveal>
              <ScrollReveal immediate variant="clip-up" delayMs={310}>
                <span className="block">FIND THEIR WAY HOME.</span>
              </ScrollReveal>
            </h1>

            <ScrollReveal immediate variant="fade-up" delayMs={380}>
              <div className="mt-4 inline-block">
                <p className="font-sans text-xl font-extrabold italic tracking-tight text-[#164E41] sm:text-2xl">
                  A little tag. A big way home.
                </p>
                <SquiggleAccent stroke="#FF9900" className="mt-1 h-4 w-52 sm:w-72" />
              </div>

              <p className="mt-4 max-w-xl text-base font-medium leading-relaxed text-[#171717]/85 sm:text-lg">
                Meet the personalised QR collar tag that gives your dog or cat a digital identity.
                If someone finds them, one quick scan helps them identify your pet and reach you.
              </p>
            </ScrollReveal>

            <ScrollReveal immediate variant="fade-up" delayMs={470}>
              <div className="mt-8 flex flex-wrap items-center gap-4">
                <Link to="/products">
                  <Button size="lg" variant="primary" className="px-8 py-4 text-sm">
                    SHOP QR TAGS
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Button>
                </Link>
                <Link to="/how-it-works">
                  <Button size="lg" variant="secondary" className="px-7 py-4 text-sm">
                    HOW IT WORKS
                  </Button>
                </Link>
              </div>

              <div className="mt-7 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs font-extrabold uppercase tracking-[0.12em] text-[#171717]">
                <span className="inline-flex items-center gap-1.5">
                  <Check className="h-4 w-4 text-[#164E41]" strokeWidth={3} aria-hidden="true" />
                  PERSONALISED DESIGNS
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Check className="h-4 w-4 text-[#164E41]" strokeWidth={3} aria-hidden="true" />
                  NO GPS REQUIRED
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Check className="h-4 w-4 text-[#164E41]" strokeWidth={3} aria-hidden="true" />
                  NO MONTHLY FEES
                </span>
              </div>
            </ScrollReveal>
          </div>

          {/* Right Unified Multi-Pet Artwork: yellow halo circle locked directly behind the photo */}
          <div className="relative mx-auto w-full max-w-[400px] px-3 py-6 sm:max-w-[460px] sm:px-4 sm:py-8 lg:col-span-5 lg:max-w-none lg:px-2 lg:py-6">
            {/* Intentional yellow circular halo framing the photograph at every breakpoint */}
            <div
              aria-hidden="true"
              data-paw-blob="yellow"
              className="animate-float-slow pointer-events-none absolute -right-1 top-3 z-0 aspect-square w-[94%] rounded-full bg-[#FFD000] sm:-right-4 sm:top-4 sm:w-[98%] lg:-right-6 lg:top-3 lg:w-[104%]"
            />
            <span
              aria-hidden="true"
              className="pointer-events-none absolute bottom-5 left-1 z-0 h-14 w-14 rounded-full bg-[#0868C5] opacity-90 sm:-left-2 sm:bottom-6 sm:h-16 sm:w-16"
            />
            <span
              aria-hidden="true"
              className="pointer-events-none absolute right-8 top-0 z-0 h-5 w-5 rounded-full bg-[#FF9900] sm:right-6 sm:-top-2 sm:h-6 sm:w-6"
            />

            <ScrollReveal immediate variant="scale-settle" delayMs={220} className="relative z-10">
              <div className="blob-frame relative overflow-hidden border-[3px] border-[#171717] bg-[#FFD000] shadow-editorial-lg transition-transform duration-500 hover:scale-[1.02]">
                <img
                  src="/images/editorial/hero-dog-cat-trail.jpg"
                  alt="Friendly golden-brown Indie dog wearing a forest-green collar and round brass ID tag walking side by side with an orange tabby cat wearing a cobalt-blue collar and brass tag toward the camera along a sunlit woodland path"
                  fetchPriority="high"
                  className="aspect-[3/4] w-full object-cover object-[50%_46%] transition-transform duration-700 hover:scale-105"
                />
              </div>
            </ScrollReveal>

            {/* Playful mascot peeking cheerfully beside hero frame */}
            <ScrollReveal
              immediate
              variant="pop"
              delayMs={640}
              className="absolute -bottom-2 -left-2 z-20 hidden sm:block lg:-bottom-3 lg:-left-5"
            >
              <PetMascot mood="peek" className="h-20 w-20 -rotate-12" />
            </ScrollReveal>

            <ScrollReveal
              immediate
              variant="pop"
              delayMs={540}
              className="pointer-events-none absolute -top-5 right-3 z-20 hidden sm:block lg:-top-7 lg:right-0"
            >
              <div className="flex flex-col items-end">
                <HandwrittenNote className="rotate-6 text-[#C91C18]">
                  always on the move!
                </HandwrittenNote>
                <HandDrawnArrow stroke="#171717" className="-mt-1 mr-4 h-9 w-16 rotate-12" />
              </div>
            </ScrollReveal>

            <ScrollReveal
              immediate
              variant="pop"
              delayMs={520}
              className="absolute -left-1 top-3 z-20 sm:-left-4 sm:top-5 lg:-left-7"
            >
              <StarburstBadge
                bg="#C91C18"
                text="#F3EBD8"
                className="h-20 w-20 transition-transform duration-300 hover:scale-110 sm:h-26 sm:w-26 lg:h-28 lg:w-28"
              >
                <span className="text-[10px] leading-tight sm:text-[11px]">
                  NO
                  <br />
                  GPS
                  <br />
                  FEES!
                </span>
              </StarburstBadge>
            </ScrollReveal>

            <ScrollReveal
              immediate
              variant="fade-up"
              delayMs={580}
              className="absolute -bottom-4 right-1 z-20 sm:-bottom-5 sm:-right-1 lg:-bottom-6 lg:-right-2"
            >
              <div className="-rotate-2 rounded-2xl border-2 border-[#171717] bg-[#FFFDF7] px-3.5 py-2 shadow-editorial-sm transition-transform duration-200 hover:rotate-0 sm:px-4 sm:py-2.5">
                <TapeStrip className="-top-3 left-6 h-5 w-16 -rotate-3" />
                <p className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-[#0868C5]">
                  Unique QR ID included
                </p>
                <p className="font-editorial text-lg uppercase text-[#171717] sm:text-xl">
                  No app needed.
                </p>
              </div>
            </ScrollReveal>
          </div>
        </div>
      </section>

      {/* ============ 2. DUAL ALTERNATING BRAND TICKER ============ */}
      <div data-paw-bg="dark" className="border-y-2 border-[#171717]">
        <AnimatedTicker
          items={tickerRowTop}
          direction="left"
          separatorColor="#FF9900"
          className="bg-[#171717] py-3 text-[#FFD000]"
        />
        <AnimatedTicker
          items={tickerRowBottom}
          direction="right"
          separatorColor="#FFD000"
          className="border-t-2 border-[#171717] bg-[#164E41] py-2.5 text-[#F3EBD8]"
        />
      </div>

      {/* ============ 3. RECOVERY JOURNEY (STAGGERED + QR DEMO) ============ */}
      <section id="how-it-works" data-paw-bg="cream" className="relative bg-[#F3EBD8] py-20 sm:py-28">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
            <div className="max-w-3xl">
              <ScrollReveal variant="pop">
                <StickerLabel className="bg-[#0868C5] text-[#F3EBD8]" rotate="rotate-1">
                  THE RECOVERY JOURNEY
                </StickerLabel>
              </ScrollReveal>
              <ScrollReveal variant="clip-up" delayMs={80}>
                <h2 className="mt-5 font-editorial text-[clamp(2.8rem,6.5vw,5.4rem)] uppercase text-[#171717]">
                  LOST? <span className="text-[#C91C18]">LET&apos;S GET THEM HOME.</span>
                </h2>
              </ScrollReveal>
              <ScrollReveal variant="fade-up" delayMs={160}>
                <p className="mt-3 max-w-xl text-base font-bold text-[#164E41] sm:text-lg">
                  Every Pawback tag includes a unique QR ID and access to the digital pet recovery
                  profile.
                </p>
              </ScrollReveal>
            </div>
            <Link
              to="/how-it-works"
              className="inline-flex shrink-0 items-center gap-1.5 text-xs font-extrabold uppercase tracking-[0.14em] text-[#171717] underline decoration-2 underline-offset-4 hover:text-[#C91C18]"
            >
              See the full guide
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>

          {/* Staggered Storyboard Frames — balanced heights with connectors strictly behind cards */}
          <div className="relative mt-12 grid items-stretch gap-10 md:grid-cols-2 lg:grid-cols-4 lg:gap-6">
            {journeyStages.map((stage, idx) => {
              const isHighlighted = activeStage === stage.step
              return (
              <ScrollReveal
                key={stage.step}
                variant={stage.reveal}
                delayMs={idx * 80}
                className={`relative flex flex-col ${idx % 2 === 1 ? 'lg:pt-8' : 'lg:pb-8'}`}
              >
                {idx < journeyStages.length - 1 && (
                  <DashedTrail
                    stroke={isHighlighted ? '#C91C18' : '#171717'}
                    className={`pointer-events-none absolute -right-6 z-0 hidden h-8 w-8 transition-all duration-300 lg:block ${
                      isHighlighted ? 'translate-x-1 opacity-100' : 'opacity-40'
                    } ${idx % 2 === 0 ? 'top-24' : 'top-36 -scale-y-100'}`}
                  />
                )}

                <article
                  onMouseEnter={() => setActiveStage(stage.step)}
                  onMouseLeave={() => setActiveStage(null)}
                  onClick={() => setActiveStage(isHighlighted ? null : stage.step)}
                  className={`group relative z-10 flex h-full cursor-pointer flex-col rounded-[1.75rem] border-2 border-[#171717] bg-[#FFFDF7] p-3 pb-6 transition-all duration-300 hover:-translate-y-1.5 hover:rotate-0 ${
                    isHighlighted ? 'rotate-0 -translate-y-1.5 shadow-editorial-lg' : `${stage.cardRot} shadow-editorial`
                  }`}
                >
                  <TapeStrip className={stage.tapeClass} />

                  <div className="relative aspect-[4/3] shrink-0 overflow-hidden rounded-[1.2rem] border-2 border-[#171717]">
                    <img
                      src={stage.image}
                      alt={stage.imageAlt}
                      loading="lazy"
                      decoding="async"
                      className={`h-full w-full object-cover transition-transform duration-500 group-hover:scale-105 ${
                        stage.step === '04' ? 'object-top' : 'object-center'
                      }`}
                    />
                    {stage.hasViewfinder && (
                      <div aria-hidden="true" className="pointer-events-none absolute inset-4">
                        <span className="absolute left-0 top-0 h-5 w-5 border-l-4 border-t-4 border-[#FFD000]" />
                        <span className="absolute right-0 top-0 h-5 w-5 border-r-4 border-t-4 border-[#FFD000]" />
                        <span className="absolute bottom-0 left-0 h-5 w-5 border-b-4 border-l-4 border-[#FFD000]" />
                        <span className="absolute bottom-0 right-0 h-5 w-5 border-b-4 border-r-4 border-[#FFD000]" />
                      </div>
                    )}
                    <span
                      className={`absolute left-3 top-3 rounded-full border-2 border-[#171717] px-3 py-1 font-editorial text-lg leading-none transition-transform duration-200 ${
                        isHighlighted ? 'scale-110' : 'group-hover:scale-110'
                      } ${stage.accentBg}`}
                    >
                      {stage.step}
                    </span>
                  </div>

                  <div className="mt-4 flex flex-1 flex-col px-2">
                    <HandwrittenNote className="text-[#0868C5]">{stage.caption}</HandwrittenNote>
                    <h3 className="mt-1 font-editorial text-2xl uppercase leading-none text-[#171717] sm:text-3xl">
                      {stage.title}
                    </h3>
                    <p className="mt-2.5 text-sm font-medium leading-relaxed text-[#524E45]">
                      {stage.description}
                    </p>
                  </div>
                </article>
              </ScrollReveal>
              )
            })}
          </div>

          {/* Interactive QR Recovery Demonstration (illustrative sample only) */}
          <ScrollReveal variant="fade-up" delayMs={140} className="mt-12 flex justify-center">
            <InteractiveQrDemo />
          </ScrollReveal>
        </div>
      </section>

      {/* ============ 4. GREEN BENEFITS (SWOOP TRANSITION + PARALLAX COLLAGE) ============ */}
      <OrganicSectionTransition variant="swoop" fill="#164E41" />
      <section
        id="why-pawback"
        data-paw-bg="green"
        className="relative bg-[#164E41] pb-28 pt-14 text-[#F3EBD8] sm:pb-32 sm:pt-18"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-0 overflow-hidden"
        >
          <OrganicBlob
            fill="#FFD000"
            variant="c"
            className="animate-float-slow absolute -right-40 top-10 h-[420px] w-[420px] opacity-15"
          />
          <SparkleStar
            fill="#FF9900"
            className="animate-spin-slow absolute left-8 top-14 hidden h-8 w-8 lg:block"
          />
        </div>

        <div className="relative z-10 mx-auto grid max-w-7xl gap-14 px-4 sm:px-6 lg:grid-cols-12 lg:items-center lg:px-8">
          <div className="relative lg:col-span-5">
            <ScrollReveal variant="pop">
              <StickerLabel className="bg-[#FF9900] text-[#171717]">WHY PAWBACK</StickerLabel>
            </ScrollReveal>
            <h2 className="mt-5 font-editorial text-[clamp(3rem,6.5vw,5.4rem)] uppercase text-[#F3EBD8]">
              <ScrollReveal variant="clip-up" delayMs={60}>
                <span className="block">LESS WORRY.</span>
              </ScrollReveal>
              <ScrollReveal variant="clip-up" delayMs={140}>
                <span className="block">
                  <span className="text-[#FFD000]">MORE</span> WAGGING.
                </span>
              </ScrollReveal>
            </h2>

            <div className="mt-6 flex items-center justify-end gap-1 max-w-sm">
              <HandDrawnArrow stroke="#FFD000" flip className="h-8 w-14 rotate-45" />
              <HandwrittenNote className="rotate-2 text-[#FFD000]">
                zero interest in GPS
              </HandwrittenNote>
            </div>

            <ParallaxFrame offset={12} className="relative mt-2 max-w-sm pb-8 pr-6">
              <div className="relative -rotate-2 overflow-hidden rounded-[2.25rem] border-[3px] border-[#F3EBD8] bg-[#FFFDF7] shadow-[8px_8px_0_0_#FFD000]">
                <img
                  src="/images/editorial/why-unimpressed-cat.jpg"
                  alt="Fluffy tabby cat sitting inside a cardboard box looking suspicious and mildly unimpressed"
                  loading="lazy"
                  decoding="async"
                  className="aspect-[3/4] w-full object-cover object-top"
                />
              </div>

              <div className="absolute bottom-0 right-0 w-32 rotate-6 overflow-hidden rounded-2xl border-[3px] border-[#171717] bg-[#FFFDF7] shadow-editorial transition-transform duration-300 hover:rotate-0 sm:w-36">
                <TapeStrip className="-top-2.5 left-5 h-4 w-14 -rotate-6" />
                <img
                  src="/images/tags/acrylic.png"
                  alt="Close-up of glossy personalised acrylic QR pet tags"
                  loading="lazy"
                  decoding="async"
                  className="aspect-square w-full object-cover"
                />
              </div>
            </ParallaxFrame>
          </div>

          <div className="lg:col-span-7">
            <ScrollReveal variant="fade-up" delayMs={120}>
              <p className="max-w-xl border-l-4 border-[#FFD000] pl-5 text-lg font-bold leading-relaxed text-[#F3EBD8]/95 sm:text-xl">
                Every Pawback tag includes a unique QR ID and access to the digital pet recovery
                profile. No GPS hardware. No monthly subscription.
              </p>
            </ScrollReveal>

            <div className="mt-10 grid gap-x-10 gap-y-8 sm:grid-cols-2">
              {whyItems.map(({ title, description, icon: Icon, pill }, idx) => (
                <ScrollReveal key={title} variant="fade-up" delayMs={80 * idx}>
                  <div className="flex flex-col border-t-2 border-[#F3EBD8]/25 pt-5">
                    <div className="flex items-center gap-3">
                      <span
                        className={`inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border-2 border-[#171717] ${pill}`}
                      >
                        <Icon className="h-5 w-5" aria-hidden="true" />
                      </span>
                      <h3 className="font-editorial text-2xl uppercase leading-none text-[#F3EBD8]">
                        {title}
                      </h3>
                    </div>
                    <p className="mt-3 text-sm font-medium leading-relaxed text-[#F3EBD8]/80">
                      {description}
                    </p>
                  </div>
                </ScrollReveal>
              ))}
            </div>
          </div>
        </div>
      </section>
      <OrganicSectionTransition variant="scallop" fill="#164E41" flip />

      {/* ============ 5. PHYSICAL TAG COLLECTION (STAGGERED PRODUCT LOOKBOOK) ============ */}
      <section id="tags" data-paw-bg="cream" className="relative bg-[#F3EBD8] py-20 sm:py-28">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col justify-between gap-6 md:flex-row md:items-end">
            <div className="max-w-3xl">
              <ScrollReveal variant="pop" className="flex items-center gap-3">
                <StickerLabel className="bg-[#C91C18] text-[#F3EBD8]" rotate="-rotate-1">
                  THE TAG COLLECTION
                </StickerLabel>
                <RollingTennisBall />
              </ScrollReveal>
              <ScrollReveal variant="clip-up" delayMs={80}>
                <h2 className="mt-5 font-editorial text-[clamp(2.8rem,6.5vw,5.4rem)] uppercase text-[#171717]">
                  GOOD-LOOKING TAGS.{' '}
                  <span className="text-[#0868C5]">SERIOUS PEACE OF MIND.</span>
                </h2>
              </ScrollReveal>
              <ScrollReveal variant="fade-up" delayMs={150}>
                <p className="mt-4 max-w-xl text-lg font-semibold text-[#171717]/85">
                  Because identification should look as good as your favourite little troublemaker.
                </p>
              </ScrollReveal>
            </div>
            <Link to="/products" className="shrink-0">
              <Button variant="secondary" size="lg">
                SHOP ALL TAGS
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Button>
            </Link>
          </div>

          <div className="mt-14 grid gap-7 md:grid-cols-12">
            {productShowcaseMeta.map((item, idx) => {
              const liveCat = categoryBySlug.get(item.slug)
              const displayName = liveCat?.name ?? item.fallbackName
              const displayPrice = liveCat ? formatINR(liveCat.starting_price_paise) : null
              const displayImg = liveCat?.image_url || item.image
              const designCount = liveCat?.design_count
              const material = liveCat?.material
              const isWide = item.layout === 'wide'

              return (
                <ScrollReveal
                  key={item.slug}
                  variant="fade-up"
                  delayMs={idx * 90}
                  className={isWide ? 'md:col-span-7' : 'md:col-span-5'}
                >
                  <Link
                    to="/products"
                    className={`group flex h-full flex-col overflow-hidden rounded-[2.25rem] border-[3px] border-[#171717] shadow-editorial transition-all duration-300 hover:-translate-y-1.5 hover:shadow-editorial-lg ${item.bg} ${item.text ?? 'text-[#171717]'} ${
                      isWide ? 'sm:flex-row' : ''
                    }`}
                  >
                    <div
                      className={`relative overflow-hidden bg-[#FFFDF7] ${
                        isWide
                          ? 'aspect-[4/3] border-b-[3px] border-[#171717] sm:aspect-auto sm:w-[54%] sm:border-b-0 sm:border-r-[3px]'
                          : 'aspect-[4/3] border-b-[3px] border-[#171717]'
                      }`}
                    >
                      <img
                        src={displayImg}
                        alt={`${displayName} QR collar tag`}
                        loading="lazy"
                        decoding="async"
                        className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-105"
                      />
                      {displayPrice && (
                        <span
                          className={`tag-swing-on-hover absolute right-3.5 top-3.5 rounded-full border-2 border-[#171717] px-3 py-1 font-editorial text-lg leading-none ${item.tagBg}`}
                        >
                          From {displayPrice}
                        </span>
                      )}
                      {designCount !== undefined && (
                        <span className="absolute left-3.5 top-3.5 rounded-full border-2 border-[#171717] bg-[#FFFDF7] px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-[#171717]">
                          {designCount} designs
                        </span>
                      )}
                    </div>

                    <div className="flex flex-1 flex-col justify-between p-6">
                      <div>
                        <HandwrittenNote className="text-xl opacity-85">
                          {item.mood}
                        </HandwrittenNote>
                        {material && (
                          <p className="mt-1 text-[10px] font-extrabold uppercase tracking-[0.14em] opacity-75">
                            {material}
                          </p>
                        )}
                        <h3 className="mt-1.5 font-editorial text-3xl uppercase leading-none">
                          {displayName}
                        </h3>
                        <p className="mt-3 text-sm font-medium leading-relaxed opacity-90">
                          {item.tagline}
                        </p>
                      </div>

                      <div className="mt-6 space-y-2">
                        {liveCat && liveCat.available_finishes.length > 0 && (
                          <p className="text-[11px] font-bold opacity-80">
                            Finishes: {liveCat.available_finishes.slice(0, 3).join(' · ')}
                          </p>
                        )}
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider">
                            DESIGN YOUR TAG
                            <ArrowRight
                              className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-1.5"
                              aria-hidden="true"
                            />
                          </span>
                          <span className="hidden text-[10px] font-bold italic opacity-0 transition-opacity duration-200 group-hover:opacity-85 sm:inline">
                            {item.hoverCue}
                          </span>
                        </div>
                      </div>
                    </div>
                  </Link>
                </ScrollReveal>
              )
            })}
          </div>
        </div>
      </section>

      {/* ============ 6. BRAND STORY (BLOB-EDGE TRANSITION + CINEMATIC PARALLAX) ============ */}
      <OrganicSectionTransition variant="blob-edge" fill="#FFD000" className="-mb-px" />
      <section data-paw-bg="yellow" className="relative bg-[#FFD000] py-20 sm:py-28">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-0 overflow-x-clip"
        >
          <OrganicBlob
            fill="#FF9900"
            variant="a"
            className="animate-float-reverse absolute -left-24 top-4 h-[380px] w-[380px] opacity-65"
          />
        </div>
        <div className="relative z-10 mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid items-center gap-12 lg:grid-cols-12">
            <ParallaxFrame offset={12} className="relative pb-6 lg:col-span-7">
              <div className="overflow-hidden rounded-[2.5rem] border-[3px] border-[#171717] bg-[#F3EBD8] shadow-editorial-lg">
                <img
                  src="/images/editorial/story-candid-home.jpg"
                  alt="Smiling pet parent relaxing on a sunlit rug at home with a sleeping dog across their legs and a ginger cat lounging nearby"
                  loading="lazy"
                  decoding="async"
                  className="aspect-[4/3] w-full object-cover object-center transition-transform duration-700 hover:scale-[1.03]"
                />
              </div>

              <div className="absolute bottom-0 left-4 hidden w-28 -rotate-6 overflow-hidden rounded-2xl border-[3px] border-[#171717] bg-[#FFFDF7] shadow-editorial transition-transform duration-300 hover:rotate-0 sm:block sm:w-36">
                <TapeStrip className="-top-2.5 left-6 h-4 w-14 rotate-6" />
                <img
                  src="/images/tags/premium.png"
                  alt="Premium engraved metal collar tag detail"
                  loading="lazy"
                  decoding="async"
                  className="aspect-square w-full object-cover"
                />
              </div>
              <HandwrittenNote className="mt-4 block text-right text-[#164E41]">
                real homes, real reunions
              </HandwrittenNote>
            </ParallaxFrame>

            <ScrollReveal variant="slide-right" delayMs={120} className="lg:col-span-5">
              <StickerLabel className="bg-[#FFFDF7] text-[#171717]" rotate="rotate-1">
                OUR PROMISE
              </StickerLabel>
              <h2 className="mt-5 font-editorial text-[clamp(2.8rem,5.8vw,5rem)] uppercase text-[#171717]">
                THEY&apos;RE NOT JUST PETS.
                <br />
                <span className="text-[#C91C18]">THEY&apos;RE YOUR PEOPLE.</span>
              </h2>
              <p className="mt-6 text-lg font-semibold leading-relaxed text-[#171717]/90">
                The dog who follows you everywhere. The cat who thinks it owns the neighbourhood.
                The little companion who makes your house feel like home.
              </p>
              <p className="mt-4 text-base font-medium leading-relaxed text-[#171717]/85">
                They deserve more than an ordinary name tag. Give them a personalised identity that
                helps someone bring them back to you.
              </p>
              <div className="mt-8 flex flex-wrap gap-3">
                <Link to="/products">
                  <Button size="lg" variant="primary">
                    FIND THEIR PERFECT TAG
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Button>
                </Link>
              </div>
            </ScrollReveal>
          </div>
        </div>
      </section>
      <OrganicSectionTransition
        variant="wave"
        fill="#0868C5"
        className="-mb-px -mt-px bg-[#FFD000]"
      />

      {/* ============ 6B. ONLINE, GIFT & EXPANDING RETAIL AVAILABILITY ============ */}
      <section
        id="where-to-buy"
        data-paw-bg="blue"
        className="relative border-b-2 border-[#171717] bg-[#0868C5] py-20 text-[#F3EBD8] sm:py-24"
      >
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid items-end gap-8 lg:grid-cols-12">
            <div className="lg:col-span-7">
              <ScrollReveal variant="pop">
                <StickerLabel className="bg-[#FFD000] text-[#171717]" rotate="-rotate-1">
                  <Store className="h-3.5 w-3.5" aria-hidden="true" />
                  Online &amp; Expanding Retail
                </StickerLabel>
              </ScrollReveal>
              <ScrollReveal variant="clip-up" delayMs={80}>
                <h2 className="mt-5 font-editorial text-[clamp(2.8rem,6vw,5rem)] uppercase leading-[0.95]">
                  Pawback,{' '}
                  <span className="text-[#FFD000]">Wherever You Shop.</span>
                </h2>
              </ScrollReveal>
              <ScrollReveal variant="fade-up" delayMs={150}>
                <p className="mt-4 max-w-2xl text-base font-medium leading-relaxed text-[#F3EBD8]/90 sm:text-lg">
                  Get your Pawback tag online or pick one up from a participating pet store as our
                  retail rollout expands. Take it home, scan it and activate it whenever you&apos;re
                  ready.
                </p>
              </ScrollReveal>
            </div>
            <div className="flex flex-wrap gap-3 lg:col-span-5 lg:justify-end">
              <Link to="/products">
                <Button size="lg" variant="secondary">
                  Explore Tags
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Button>
              </Link>
              <Link to="/activate">
                <Button
                  size="lg"
                  variant="outline"
                  className="bg-[#FFFDF7] text-[#171717]"
                >
                  Activate Your Tag
                </Button>
              </Link>
            </div>
          </div>

          <div className="mt-12 grid gap-6 md:grid-cols-3">
            <div className="rounded-[2rem] border-2 border-[#171717] bg-[#FFFDF7] p-6 text-[#171717] shadow-editorial">
              <span className="inline-flex h-11 w-11 items-center justify-center rounded-2xl border-2 border-[#171717] bg-[#FFD000]">
                <KeyRound className="h-5 w-5" aria-hidden="true" />
              </span>
              <h3 className="mt-5 font-editorial text-2xl uppercase">Buy Now. Set Up Later.</h3>
              <p className="mt-2 text-sm font-medium leading-relaxed text-[#524E45]">
                Order online without creating a pet profile first. Every tag arrives with a
                concealed one-time activation code so setup waits until you&apos;re ready.
              </p>
            </div>

            <div className="rounded-[2rem] border-2 border-[#171717] bg-[#FFD000] p-6 text-[#171717] shadow-editorial">
              <span className="inline-flex h-11 w-11 items-center justify-center rounded-2xl border-2 border-[#171717] bg-[#FFFDF7]">
                <Gift className="h-5 w-5 text-[#C91C18]" aria-hidden="true" />
              </span>
              <h3 className="mt-5 font-editorial text-2xl uppercase">Made for Gifting.</h3>
              <p className="mt-2 text-sm font-medium leading-relaxed text-[#171717]/85">
                Mark any online tag as a gift — it stays strictly unclaimed with zero buyer contact
                details attached. The recipient activates it on their own account.
              </p>
            </div>

            <div className="rounded-[2rem] border-2 border-[#171717] bg-[#164E41] p-6 text-[#F3EBD8] shadow-editorial">
              <span className="inline-flex h-11 w-11 items-center justify-center rounded-2xl border-2 border-[#171717] bg-[#FF9900] text-[#171717]">
                <Store className="h-5 w-5" aria-hidden="true" />
              </span>
              <h3 className="mt-5 font-editorial text-2xl uppercase">
                Participating Stores{' '}
                <span className="text-[#FFD000]">(Expanding)</span>
              </h3>
              <p className="mt-2 text-sm font-medium leading-relaxed text-[#F3EBD8]/85">
                Physical retail availability is coming soon through participating pet stores and
                clinics. Store purchases use the exact same activation process — no online checkout
                needed.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* ============ 7. FAQ (CALM SMOOTH CSS-GRID ACCORDION) ============ */}
      <section id="faq" data-paw-bg="cream" className="relative bg-[#F3EBD8] py-20 sm:py-28">
        <SparkleStar
          fill="#FFD000"
          className="absolute left-12 top-20 hidden h-9 w-9 rotate-12 lg:block"
        />
        <div className="mx-auto max-w-4xl px-4 sm:px-6">
          <ScrollReveal variant="fade-up" className="text-center">
            <StickerLabel className="bg-[#0868C5] text-[#F3EBD8]">GOOD QUESTIONS</StickerLabel>
            <h2 className="mt-5 font-editorial text-[clamp(2.8rem,6vw,4.8rem)] uppercase text-[#171717]">
              GOOD QUESTIONS. <span className="text-[#164E41]">HONEST ANSWERS.</span>
            </h2>
          </ScrollReveal>

          <ScrollReveal variant="fade-up" delayMs={100} className="mt-12 space-y-4">
            {faqs.map(({ q, a }, idx) => {
              const isOpen = openFaq === idx
              return (
                <div
                  key={q}
                  className={`overflow-hidden rounded-3xl border-2 border-[#171717] transition-all duration-200 ${
                    isOpen ? 'bg-[#FFFDF7] shadow-editorial' : 'bg-[#FFFDF7]/70 hover:bg-[#FFFDF7]'
                  }`}
                >
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenFaq(isOpen ? -1 : idx)}
                    className="flex w-full cursor-pointer items-center justify-between gap-4 px-6 py-5 text-left"
                  >
                    <span className="text-lg font-extrabold text-[#171717] sm:text-xl">{q}</span>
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
                      <div className="border-t-2 border-[#171717]/15 px-6 py-5 text-base font-medium leading-relaxed text-[#524E45]">
                        {a}
                      </div>
                    </div>
                  </div>
                </div>
              )
            })}
          </ScrollReveal>
        </div>
      </section>

      {/* ============ 8. FINAL CTA (DRAMATIC WAVE ENTRY + LINE REVEAL) ============ */}
      <OrganicSectionTransition variant="wave" fill="#C91C18" />
      <section data-paw-bg="red" className="relative bg-[#C91C18] py-20 text-[#F3EBD8] sm:py-28">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-0 overflow-hidden"
        >
          <div
            data-paw-blob="yellow"
            className="animate-float-slow absolute -bottom-36 -right-24 h-[420px] w-[420px] opacity-90"
          >
            <OrganicBlob fill="#FFD000" variant="c" className="h-full w-full" />
          </div>
        </div>
        <div className="relative z-10 mx-auto grid max-w-7xl items-center gap-12 px-4 sm:px-6 lg:grid-cols-12 lg:px-8">
          <div className="lg:col-span-6">
            <ScrollReveal variant="pop">
              <StickerLabel className="bg-[#FFD000] text-[#171717]" rotate="-rotate-2">
                UNIQUE QR ID INCLUDED
              </StickerLabel>
            </ScrollReveal>
            <h2 className="mt-6 font-editorial text-[clamp(3rem,6.8vw,5.6rem)] uppercase leading-[0.94] text-[#F3EBD8]">
              <ScrollReveal variant="clip-up" delayMs={70}>
                <span className="block">THEY&apos;RE WORTH FINDING.</span>
              </ScrollReveal>
              <ScrollReveal variant="clip-up" delayMs={170}>
                <span className="block text-[#FFD000]">MAKE SURE THEY</span>
              </ScrollReveal>
              <ScrollReveal variant="clip-up" delayMs={270}>
                <span className="block">CAN FIND YOU.</span>
              </ScrollReveal>
            </h2>
            <ScrollReveal variant="fade-up" delayMs={340}>
              <p className="mt-5 max-w-lg text-base font-medium text-[#F3EBD8]/90 sm:text-lg">
                Give your pet a personalised QR identification tag. Choose their design and get them
                ready for every adventure.
              </p>
              <div className="mt-8 flex flex-wrap gap-4">
                <Link to="/products">
                  <Button size="lg" variant="secondary" className="px-9 py-4 text-base">
                    SHOP PAWBACK TAGS
                    <ArrowRight className="h-5 w-5" aria-hidden="true" />
                  </Button>
                </Link>
                <Link to="/products#design-gallery">
                  <Button
                    size="lg"
                    variant="outline"
                    className="bg-[#FFFDF7] px-7 py-4 text-sm text-[#171717]"
                  >
                    EXPLORE DESIGNS
                  </Button>
                </Link>
              </div>
            </ScrollReveal>
          </div>

          <div className="relative mx-auto w-full max-w-md pt-6 lg:col-span-6 lg:pt-0">
            <div className="mb-2 flex items-center justify-between sm:mb-3">
              <ScrollReveal variant="pop" delayMs={240} className="pointer-events-none">
                <HandwrittenNote className="-rotate-3 text-[#FFD000]">
                  ready for walkies?
                </HandwrittenNote>
              </ScrollReveal>
              <FloatingSticker kind="bone" className="h-7 w-14 rotate-12" />
            </div>

            <ScrollReveal variant="scale-settle" delayMs={140}>
              <div className="arch-frame overflow-hidden border-[3px] border-[#171717] bg-[#F3EBD8] shadow-editorial-lg">
                <img
                  src="/images/editorial/cta-overhead-flatlay.jpg"
                  alt="Overhead view of a playful dog looking straight up from a woven rug wearing a tomato-red collar and silver tag beside a leash and yellow ball"
                  loading="lazy"
                  decoding="async"
                  className="aspect-[4/3] w-full object-cover object-center transition-transform duration-700 hover:scale-105"
                />
              </div>
            </ScrollReveal>

            <ScrollReveal
              variant="pop"
              delayMs={320}
              className="absolute -bottom-5 left-2 z-20 hidden sm:block"
            >
              <PetMascot mood="wink" className="h-20 w-20 -rotate-6" />
            </ScrollReveal>

            <ScrollReveal
              variant="pop"
              delayMs={320}
              className="absolute -bottom-5 right-1 z-20 sm:-right-4"
            >
              <StarburstBadge bg="#0868C5" text="#F3EBD8" className="h-24 w-24">
                <span className="text-[11px] leading-tight">
                  FOR
                  <br />
                  ALL
                  <br />
                  PETS
                </span>
              </StarburstBadge>
            </ScrollReveal>
          </div>
        </div>
      </section>
    </div>
  )
}
