import { useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { ArrowRight, Palette, QrCode, ShieldCheck, Sparkles } from 'lucide-react'
import {
  OrganicBlob,
  StarburstBadge,
  StickerLabel,
} from '@/components/common/EditorialGraphics'
import { Button } from '@/components/ui'
import { EmptyState, ErrorState, LoadingState } from '@/components/common/StateViews'
import { studioApi } from '@/features/studio/studioApi'
import { TagPreviewCanvas } from '@/features/studio/TagPreviewCanvas'
import { usePageMeta } from '@/lib/usePageMeta'
import { formatINR } from '@/types/admin'

type SortOption = 'featured' | 'price_asc' | 'price_desc' | 'name_asc'

const CATEGORY_STYLES = [
  { bg: 'bg-[#FFD000]', text: 'text-[#171717]', badge: 'bg-[#171717] text-[#FFD000]', rot: '-rotate-1' },
  { bg: 'bg-[#0868C5]', text: 'text-[#F3EBD8]', badge: 'bg-[#FFD000] text-[#171717]', rot: 'rotate-1' },
  { bg: 'bg-[#FF9900]', text: 'text-[#171717]', badge: 'bg-[#171717] text-[#F3EBD8]', rot: '-rotate-1' },
  { bg: 'bg-[#164E41]', text: 'text-[#F3EBD8]', badge: 'bg-[#FFD000] text-[#171717]', rot: 'rotate-1' },
]

export function ProductsPage() {
  usePageMeta(
    'Shop Custom QR Pet ID Tags | PAWBACK',
    'Browse waterproof polymer, acrylic, stainless steel and engraved metal QR pet ID tags. Buy now and activate whenever you are ready, gift unclaimed, or activate a store tag.',
  )
  const galleryRef = useRef<HTMLElement>(null)
  const [selectedCategory, setSelectedCategory] = useState<string>('')
  const [selectedColour, setSelectedColour] = useState<string>('')
  const [sort, setSort] = useState<SortOption>('featured')

  const {
    data: categories,
    isLoading: catLoading,
    isError: catError,
    refetch: refetchCats,
  } = useQuery({
    queryKey: ['tag-categories'],
    queryFn: () => studioApi.listCategories(),
  })

  const {
    data: designs,
    isLoading: desLoading,
    isError: desError,
    refetch: refetchDesigns,
  } = useQuery({
    queryKey: ['tag-designs', { selectedCategory, selectedColour, sort }],
    queryFn: () =>
      studioApi.listDesigns({
        product_slug: selectedCategory || undefined,
        colour: selectedColour || undefined,
        sort,
      }),
  })

  const { data: allDesigns } = useQuery({
    queryKey: ['tag-designs-all'],
    queryFn: () => studioApi.listDesigns(),
  })

  const colourOptions = useMemo(() => {
    const map = new Map<string, string>()
    for (const d of allDesigns ?? []) {
      for (const v of d.variants) {
        if (v.is_available && !map.has(v.colour)) {
          map.set(v.colour, v.colour_hex)
        }
      }
    }
    return Array.from(map.entries()).map(([name, hex]) => ({ name, hex }))
  }, [allDesigns])

  const scrollToGallery = (slug?: string) => {
    if (slug !== undefined) {
      setSelectedCategory(slug)
    }
    galleryRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  return (
    <div className="overflow-x-clip bg-[#F3EBD8] text-[#171717]">
      {/* ============ EDITORIAL CATALOGUE HERO ============ */}
      <section className="relative overflow-hidden border-b-2 border-[#171717] bg-[#FFD000] py-14 sm:py-20">
        <OrganicBlob
          fill="#FF9900"
          variant="b"
          className="animate-float-slow absolute -right-28 -top-20 h-[440px] w-[440px] opacity-80"
        />
        <OrganicBlob
          fill="#C91C18"
          variant="a"
          className="absolute -bottom-28 -left-24 h-[260px] w-[260px] opacity-90"
        />

        <div className="relative z-10 mx-auto grid max-w-7xl items-center gap-10 px-4 sm:px-6 lg:grid-cols-12 lg:px-8">
          <div className="lg:col-span-6 space-y-5">
            <StickerLabel className="bg-[#FFFDF7] text-[#171717]">
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              Pawback Custom Tag Studio
            </StickerLabel>

            <h1 className="font-editorial text-[clamp(2.8rem,6.5vw,5.4rem)] uppercase leading-[0.94] text-[#171717]">
              Design Your Pet&apos;s{' '}
              <span className="text-[#C91C18]">Personalised</span>{' '}
              <span className="text-[#164E41]">QR Tag</span>
            </h1>

            <p className="max-w-xl text-base font-semibold leading-relaxed text-[#171717]/85 sm:text-lg">
              Choose your favourite style, personalise every detail and create a unique identity tag
              that helps bring your pet home.
            </p>

            <div className="flex flex-wrap gap-3 pt-2">
              <Button size="lg" variant="primary" onClick={() => scrollToGallery('')}>
                Start Designing
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Button>
              <Link to="/how-it-works">
                <Button variant="outline" size="lg" className="bg-[#FFFDF7]">
                  How It Works
                </Button>
              </Link>
            </div>

            <div className="flex flex-wrap gap-x-5 gap-y-2 pt-2 text-xs font-extrabold uppercase tracking-wider text-[#171717]">
              <span className="inline-flex items-center gap-1.5">
                <QrCode className="h-4 w-4 text-[#164E41]" aria-hidden="true" />
                Real permanent QR
              </span>
              <span className="inline-flex items-center gap-1.5">
                <Palette className="h-4 w-4 text-[#C91C18]" aria-hidden="true" />
                Live studio preview
              </span>
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="h-4 w-4 text-[#0868C5]" aria-hidden="true" />
                Scan-tested artwork
              </span>
            </div>
          </div>

          <div className="relative grid grid-cols-2 gap-4 lg:col-span-6">
            {[
              { src: '/images/tags/polymer.png', label: 'Polymer', bg: 'bg-[#FFFDF7]', rot: '-rotate-2' },
              { src: '/images/tags/acrylic.png', label: 'Acrylic', bg: 'bg-[#0868C5]', rot: 'rotate-2' },
              { src: '/images/tags/steel.png', label: 'Steel', bg: 'bg-[#FF9900]', rot: 'rotate-1' },
              { src: '/images/tags/premium.png', label: 'Engraved', bg: 'bg-[#164E41]', rot: '-rotate-1' },
            ].map((item) => (
              <div
                key={item.src}
                className={`group relative overflow-hidden rounded-[2rem] border-2 border-[#171717] shadow-editorial transition-transform duration-300 hover:rotate-0 ${item.bg} ${item.rot}`}
              >
                <img
                  src={item.src}
                  alt={item.label}
                  className="aspect-square w-full object-cover transition-transform duration-500 group-hover:scale-105"
                />
                <span className="absolute bottom-3 left-3 rounded-full border-2 border-[#171717] bg-[#FFD000] px-3 py-1 text-[10px] font-extrabold uppercase tracking-wider text-[#171717]">
                  {item.label}
                </span>
              </div>
            ))}
            <StarburstBadge
              bg="#C91C18"
              text="#F3EBD8"
              className="absolute -right-4 -top-6 hidden h-20 w-20 sm:inline-flex"
            >
              <span className="text-[10px] leading-tight">
                20+
                <br />
                STYLES
              </span>
            </StarburstBadge>
          </div>
        </div>
      </section>

      {/* ============ STEP 1: MATERIAL CATEGORIES ============ */}
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
          <div>
            <StickerLabel className="bg-[#0868C5] text-[#F3EBD8]" rotate="-rotate-1">
              Step 01 • Choose Material
            </StickerLabel>
            <h2 className="mt-4 font-editorial text-[clamp(2.4rem,5vw,4.2rem)] uppercase text-[#171717]">
              Four Crafted Materials.
            </h2>
          </div>
          <p className="text-xs font-extrabold uppercase tracking-wider text-[#524E45]">
            Live catalogue pricing • Activate anytime
          </p>
        </div>

            <div className="mt-6 flex flex-wrap items-center gap-3 rounded-2xl border-2 border-[#171717] bg-[#FFFDF7] px-5 py-4 text-xs shadow-editorial-sm sm:text-sm">
              <ShieldCheck className="h-5 w-5 shrink-0 text-[#164E41]" aria-hidden="true" />
              <p className="flex-1 font-medium text-[#171717]">
                <strong>Buy now. Activate whenever you&apos;re ready.</strong> Every in-stock
                Pawback tag comes with a one-time activation code — set up your pet&apos;s profile
                later, give it as a gift, or activate a participating store tag the exact same way.
              </p>
              <Link
                to="/activate"
                className="shrink-0 text-xs font-extrabold uppercase tracking-wider text-[#164E41] underline underline-offset-4 hover:text-[#C91C18]"
              >
                Activation help
              </Link>
            </div>

        {catLoading && <LoadingState label="Loading material categories…" />}
        {catError && (
          <ErrorState message="Unable to load material categories." onRetry={() => refetchCats()} />
        )}

        {categories && (
          <div className="mt-10 grid gap-7 sm:grid-cols-2 lg:grid-cols-4">
            {categories.map((cat, idx) => {
              const isSelected = selectedCategory === cat.slug
              const style = CATEGORY_STYLES[idx % CATEGORY_STYLES.length]
              return (
                <article
                  key={cat.product_id}
                  className={`group flex flex-col overflow-hidden rounded-[2rem] border-2 border-[#171717] transition-all duration-200 hover:-translate-y-1.5 hover:rotate-0 ${style.bg} ${style.text} ${style.rot} ${
                    isSelected ? 'shadow-editorial-lg ring-4 ring-[#171717]/20 rotate-0' : 'shadow-editorial'
                  }`}
                >
                  <div className="relative aspect-[4/3] overflow-hidden border-b-2 border-[#171717] bg-[#FFFDF7]">
                    {cat.image_url && (
                      <img
                        src={cat.image_url}
                        alt={cat.name}
                        className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                      />
                    )}
                    <span
                      className={`absolute right-3 top-3 rounded-full border-2 border-[#171717] px-3 py-0.5 text-[11px] font-extrabold uppercase tracking-wider ${style.badge}`}
                    >
                      {cat.design_count} {cat.design_count === 1 ? 'design' : 'designs'}
                    </span>
                  </div>

                  <div className="flex flex-1 flex-col p-5">
                    <h3 className="font-editorial text-2xl uppercase leading-tight">{cat.name}</h3>
                    <p className="mt-1 font-editorial text-xl leading-none opacity-95">
                      From {formatINR(cat.starting_price_paise)}
                    </p>
                    <p className="mt-2.5 flex-1 text-xs font-medium leading-relaxed opacity-85">
                      {cat.description}
                    </p>

                    {cat.available_finishes.length > 0 && (
                      <div className="mt-3 flex flex-wrap gap-1.5">
                        {cat.available_finishes.slice(0, 3).map((fin) => (
                          <span
                            key={fin}
                            className="rounded-full border border-[#171717]/40 bg-[#FFFDF7]/90 px-2.5 py-0.5 text-[10px] font-bold uppercase text-[#171717]"
                          >
                            {fin}
                          </span>
                        ))}
                      </div>
                    )}

                    <Button
                      variant={isSelected ? 'primary' : 'outline'}
                      size="sm"
                      className="mt-5 w-full bg-[#FFFDF7] text-[#171717] hover:bg-[#171717] hover:text-[#FFD000]"
                      onClick={() => scrollToGallery(cat.slug)}
                    >
                      Explore Designs
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Button>
                  </div>
                </article>
              )
            })}
          </div>
        )}
      </section>

      {/* ============ STEP 2: DESIGN GALLERY ============ */}
      <section
        ref={galleryRef}
        id="design-gallery"
        className="border-t-2 border-[#171717] bg-[#FFFDF7] scroll-mt-16"
      >
        <div className="mx-auto max-w-7xl space-y-8 px-4 py-16 sm:px-6 lg:px-8">
          <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
            <div>
              <StickerLabel className="bg-[#C91C18] text-[#F3EBD8]" rotate="rotate-1">
                Step 02 • Pick a Design
              </StickerLabel>
              <h2 className="mt-4 font-editorial text-[clamp(2.4rem,5vw,4.2rem)] uppercase text-[#171717]">
                {selectedCategory
                  ? categories?.find((c) => c.slug === selectedCategory)?.name ?? 'Design Gallery'
                  : 'All Tag Designs'}
              </h2>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <select
                aria-label="Filter by colour"
                className="h-11 rounded-full border-2 border-[#171717] bg-[#F3EBD8] px-4 text-xs font-extrabold uppercase tracking-wider text-[#171717]"
                value={selectedColour}
                onChange={(e) => setSelectedColour(e.target.value)}
              >
                <option value="">All colours</option>
                {colourOptions.map((c) => (
                  <option key={c.name} value={c.name}>
                    {c.name}
                  </option>
                ))}
              </select>

              <select
                aria-label="Sort designs"
                className="h-11 rounded-full border-2 border-[#171717] bg-[#F3EBD8] px-4 text-xs font-extrabold uppercase tracking-wider text-[#171717]"
                value={sort}
                onChange={(e) => setSort(e.target.value as SortOption)}
              >
                <option value="featured">Featured</option>
                <option value="price_asc">Price: Low to High</option>
                <option value="price_desc">Price: High to Low</option>
                <option value="name_asc">Name: A–Z</option>
              </select>
            </div>
          </div>

          {/* Category filter pills */}
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setSelectedCategory('')}
              className={`rounded-full border-2 border-[#171717] px-4 py-2 text-xs font-extrabold uppercase tracking-wider transition-all cursor-pointer ${
                selectedCategory === ''
                  ? 'bg-[#164E41] text-[#F3EBD8] shadow-editorial-sm'
                  : 'bg-[#F3EBD8] text-[#171717] hover:bg-[#FFD000]'
              }`}
            >
              All Materials
            </button>
            {categories?.map((cat) => (
              <button
                key={cat.slug}
                type="button"
                onClick={() => setSelectedCategory(cat.slug)}
                className={`rounded-full border-2 border-[#171717] px-4 py-2 text-xs font-extrabold uppercase tracking-wider transition-all cursor-pointer ${
                  selectedCategory === cat.slug
                    ? 'bg-[#164E41] text-[#F3EBD8] shadow-editorial-sm'
                    : 'bg-[#F3EBD8] text-[#171717] hover:bg-[#FFD000]'
                }`}
              >
                {cat.name}
              </button>
            ))}
          </div>

          {desLoading && <LoadingState label="Loading design templates…" />}
          {desError && (
            <ErrorState message="Unable to load tag designs." onRetry={() => refetchDesigns()} />
          )}

          {designs && designs.length === 0 && (
            <EmptyState
              title="No designs match your filters"
              description="Try clearing the colour or category filter to see every available style."
              action={
                <Button
                  variant="outline"
                  onClick={() => {
                    setSelectedCategory('')
                    setSelectedColour('')
                  }}
                >
                  Clear Filters
                </Button>
              }
            />
          )}

          {designs && designs.length > 0 && (
            <div className="grid grid-cols-2 gap-4 sm:gap-6 lg:grid-cols-4">
              {designs.map((design, idx) => {
                const firstVariant = design.variants.find((v) => v.is_available)
                const uniqueColours = Array.from(
                  new Map(
                    design.variants
                      .filter((v) => v.is_available)
                      .map((v) => [v.colour, v.colour_hex]),
                  ).entries(),
                )
                const stageBg = [
                  'bg-[#FFD000]/25',
                  'bg-[#0868C5]/12',
                  'bg-[#FF9900]/20',
                  'bg-[#164E41]/12',
                ][idx % 4]
                return (
                  <article
                    key={design.id}
                    className="group flex flex-col overflow-hidden rounded-[2rem] border-2 border-[#171717] bg-[#F3EBD8] shadow-editorial-sm transition-all duration-200 hover:-translate-y-1 hover:shadow-editorial"
                  >
                    <div
                      className={`relative flex items-center justify-center border-b-2 border-[#171717] p-4 sm:p-5 ${stageBg}`}
                    >
                      <TagPreviewCanvas
                        compact
                        shape={design.base_shape}
                        colourHex={firstVariant?.colour_hex ?? '#164E41'}
                        finish={firstVariant?.finish ?? 'Matte'}
                        petName="MILO"
                        font={design.template_configuration.fonts?.[0] ?? 'DM Sans'}
                        decoration={
                          design.template_configuration.decorations?.includes('paw') ? 'paw' : 'none'
                        }
                      />
                    </div>

                    <div className="flex flex-1 flex-col p-3.5 sm:p-5">
                      <p className="truncate text-[10px] font-extrabold uppercase tracking-wider text-[#0868C5]">
                        {design.product_name}
                      </p>
                      <h3 className="mt-1 font-editorial text-xl uppercase leading-tight text-[#171717] sm:text-2xl">
                        {design.name}
                      </h3>
                      <p className="mt-1.5 hidden flex-1 text-xs font-medium leading-relaxed text-[#524E45] sm:block">
                        {design.description}
                      </p>

                      {/* Bold visual colour swatches */}
                      <div className="mt-3 flex flex-wrap items-center gap-1.5">
                        {uniqueColours.slice(0, 6).map(([cName, cHex]) => (
                          <span
                            key={cName}
                            title={cName}
                            className="h-4.5 w-4.5 rounded-full border-2 border-[#171717]"
                            style={{ backgroundColor: cHex }}
                          />
                        ))}
                      </div>

                      <div className="mt-4 flex flex-col gap-2.5 border-t-2 border-[#171717]/15 pt-3">
                        <div className="flex items-center justify-between">
                          <span className="font-editorial text-2xl leading-none text-[#171717]">
                            {formatINR(design.starting_price_paise)}
                          </span>
                          <span className="rounded-full border border-[#171717]/30 bg-[#FFFDF7] px-2 py-0.5 text-[10px] font-extrabold uppercase text-[#524E45]">
                            {design.base_shape}
                          </span>
                        </div>
                        <Link to={`/customize/${design.id}`}>
                          <Button size="sm" variant="primary" className="w-full">
                            Select Design
                          </Button>
                        </Link>
                      </div>
                    </div>
                  </article>
                )
              })}
            </div>
          )}
        </div>
      </section>
    </div>
  )
}
