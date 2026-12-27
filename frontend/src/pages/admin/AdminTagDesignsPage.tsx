import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Plus } from 'lucide-react'
import { Alert, Badge, Button, Card, Input, Label } from '@/components/ui'
import { ErrorState, LoadingState } from '@/components/common/StateViews'
import { adminApi } from '@/features/admin/adminApi'
import { studioApi } from '@/features/studio/studioApi'
import { useAuth } from '@/features/auth/AuthContext'
import { formatINR } from '@/types/admin'
import { ApiError } from '@/types/auth'
import type { TagDesign, TagShape } from '@/types/studio'

const ALL_SHAPES: TagShape[] = ['ROUND', 'BONE', 'SHIELD', 'PAW', 'HEXAGON', 'MILITARY']

export function AdminTagDesignsPage() {
  const { user } = useAuth()
  const qc = useQueryClient()
  const isAdmin = user?.role === 'ADMIN'

  const [showCreate, setShowCreate] = useState(false)
  const [productId, setProductId] = useState('')
  const [name, setName] = useState('')
  const [slug, setSlug] = useState('')
  const [description, setDescription] = useState('')
  const [baseShape, setBaseShape] = useState<TagShape>('ROUND')
  const [colour, setColour] = useState('Sage Green')
  const [colourHex, setColourHex] = useState('#5C8D76')
  const [finish, setFinish] = useState('Matte')
  const [extraInr, setExtraInr] = useState('0')

  const [variantDesignId, setVariantDesignId] = useState<string | null>(null)
  const [vColour, setVColour] = useState('')
  const [vHex, setVHex] = useState('#164E41')
  const [vFinish, setVFinish] = useState('Matte')
  const [vShape, setVShape] = useState<TagShape>('ROUND')
  const [vExtra, setVExtra] = useState('20')

  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const { data: products } = useQuery({
    queryKey: ['admin-products'],
    queryFn: () => adminApi.listProducts(),
  })

  const { data: designs, isLoading, isError, refetch } = useQuery({
    queryKey: ['admin-tag-designs'],
    queryFn: () => studioApi.adminListDesigns(),
  })

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ['admin-tag-designs'] })
    qc.invalidateQueries({ queryKey: ['tag-designs'] })
    qc.invalidateQueries({ queryKey: ['tag-categories'] })
  }

  const createMutation = useMutation({
    mutationFn: () =>
      studioApi.adminCreateDesign({
        product_id: productId || products?.[0]?.id || '',
        name: name.trim(),
        slug: slug.trim().toLowerCase(),
        description: description.trim(),
        base_shape: baseShape,
        is_active: true,
        display_order: (designs?.length ?? 0) + 1,
        template_configuration: {
          dimensions_mm: '35 × 35 mm',
          max_name_length: 16,
          supports_phone: true,
          supports_message: true,
          fonts: ['Manrope', 'Inter', 'Playfair Display'],
          decorations: ['none', 'paw', 'heart', 'bone', 'star'],
          qr_placement: 'center',
        },
        variants: [
          {
            colour: colour.trim(),
            colour_hex: colourHex,
            finish: finish.trim(),
            shape: baseShape,
            additional_price_paise: Math.round(Number(extraInr) * 100) || 0,
            is_available: true,
          },
        ],
      }),
    onSuccess: () => {
      setShowCreate(false)
      setName('')
      setSlug('')
      setDescription('')
      setErrorMsg(null)
      invalidate()
    },
    onError: (err) => setErrorMsg(err instanceof ApiError ? err.message : 'Unable to create design.'),
  })

  const toggleMutation = useMutation({
    mutationFn: (d: TagDesign) => studioApi.adminUpdateDesign(d.id, { is_active: !d.is_active }),
    onSuccess: invalidate,
    onError: (err) => setErrorMsg(err instanceof ApiError ? err.message : 'Unable to update design.'),
  })

  const addVariantMutation = useMutation({
    mutationFn: (designId: string) =>
      studioApi.adminAddVariant(designId, {
        colour: vColour.trim(),
        colour_hex: vHex,
        finish: vFinish.trim(),
        shape: vShape,
        additional_price_paise: Math.round(Number(vExtra) * 100) || 0,
        is_available: true,
      }),
    onSuccess: () => {
      setVariantDesignId(null)
      setVColour('')
      setErrorMsg(null)
      invalidate()
    },
    onError: (err) => setErrorMsg(err instanceof ApiError ? err.message : 'Unable to add variant.'),
  })

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-[#171717]">Tag Designs</h1>
          <p className="mt-1 text-sm text-[#524E45]">
            Manage design templates, supported shapes, colour swatches, finishes, and surcharges.
          </p>
        </div>
        {isAdmin && (
          <Button size="sm" onClick={() => setShowCreate((v) => !v)}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            New Design Template
          </Button>
        )}
      </div>

      {errorMsg && <Alert variant="error">{errorMsg}</Alert>}

      {showCreate && isAdmin && (
        <Card className="p-6 space-y-4">
          <h2 className="text-base font-bold text-[#171717]">Create Tag Design Template</h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <div className="space-y-1">
              <Label>Material product</Label>
              <select
                className="flex h-11 w-full rounded-xl border border-[#171717/40] bg-white px-3 text-sm"
                value={productId || products?.[0]?.id || ''}
                onChange={(e) => setProductId(e.target.value)}
              >
                {products?.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({formatINR(p.price_paise)})
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <Label>Design name</Label>
              <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Emerald Crest" />
            </div>
            <div className="space-y-1">
              <Label>Slug</Label>
              <Input value={slug} onChange={(e) => setSlug(e.target.value)} placeholder="emerald-crest" />
            </div>
            <div className="space-y-1">
              <Label>Base shape</Label>
              <select
                className="flex h-11 w-full rounded-xl border border-[#171717/40] bg-white px-3 text-sm"
                value={baseShape}
                onChange={(e) => setBaseShape(e.target.value as TagShape)}
              >
                {ALL_SHAPES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <Label>Initial colour</Label>
              <div className="flex gap-2">
                <Input value={colour} onChange={(e) => setColour(e.target.value)} />
                <input
                  type="color"
                  value={colourHex}
                  onChange={(e) => setColourHex(e.target.value)}
                  className="h-11 w-12 rounded-xl border border-[#171717/40] cursor-pointer"
                />
              </div>
            </div>
            <div className="space-y-1">
              <Label>Finish &amp; Extra (INR)</Label>
              <div className="flex gap-2">
                <Input value={finish} onChange={(e) => setFinish(e.target.value)} placeholder="Matte" />
                <Input
                  type="number"
                  min={0}
                  value={extraInr}
                  onChange={(e) => setExtraInr(e.target.value)}
                  className="w-24"
                />
              </div>
            </div>
          </div>
          <div className="space-y-1">
            <Label>Description</Label>
            <textarea
              rows={2}
              className="w-full rounded-xl border border-[#171717/40] bg-white px-3.5 py-2 text-sm"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>
          <div className="flex gap-2">
            <Button size="sm" isLoading={createMutation.isPending} onClick={() => createMutation.mutate()}>
              Create Design
            </Button>
            <Button variant="ghost" size="sm" onClick={() => setShowCreate(false)}>
              Cancel
            </Button>
          </div>
        </Card>
      )}

      {isLoading && <LoadingState label="Loading tag designs…" />}
      {isError && <ErrorState message="Could not load designs." onRetry={() => refetch()} />}

      {designs && (
        <div className="space-y-3">
          {designs.map((d) => (
            <Card key={d.id} className="p-5 space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="font-bold text-[#171717]">{d.name}</h2>
                    <Badge variant={d.is_active ? 'success' : 'neutral'}>
                      {d.is_active ? 'Active' : 'Hidden'}
                    </Badge>
                    <Badge variant="default">{d.base_shape}</Badge>
                  </div>
                  <p className="text-xs text-[#524E45]">
                    {d.product_name} • From {formatINR(d.starting_price_paise)} •{' '}
                    {d.variants.length} variant(s)
                  </p>
                </div>
                {isAdmin && (
                  <div className="flex gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setVariantDesignId(variantDesignId === d.id ? null : d.id)
                        setVShape(d.base_shape)
                      }}
                    >
                      + Variant
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => toggleMutation.mutate(d)}
                      disabled={toggleMutation.isPending}
                    >
                      {d.is_active ? 'Hide' : 'Activate'}
                    </Button>
                  </div>
                )}
              </div>

              <div className="flex flex-wrap gap-1.5">
                {d.variants.slice(0, 10).map((v) => (
                  <span
                    key={v.id}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[#171717/20] bg-[#F3EBD8] px-2.5 py-0.5 text-[11px]"
                  >
                    <span
                      className="h-2.5 w-2.5 rounded-full border border-black/10"
                      style={{ backgroundColor: v.colour_hex }}
                    />
                    {v.colour} • {v.finish} • {v.shape}
                    {v.additional_price_paise > 0 ? ` (+${formatINR(v.additional_price_paise)})` : ''}
                  </span>
                ))}
                {d.variants.length > 10 && (
                  <span className="text-[11px] text-[#524E45] self-center">
                    +{d.variants.length - 10} more
                  </span>
                )}
              </div>

              {variantDesignId === d.id && isAdmin && (
                <div className="grid gap-2.5 rounded-xl bg-[#F3EBD8] p-4 sm:grid-cols-5">
                  <Input placeholder="Colour name" value={vColour} onChange={(e) => setVColour(e.target.value)} />
                  <input
                    type="color"
                    value={vHex}
                    onChange={(e) => setVHex(e.target.value)}
                    className="h-11 w-full rounded-xl border border-[#171717/40] cursor-pointer"
                  />
                  <Input placeholder="Finish" value={vFinish} onChange={(e) => setVFinish(e.target.value)} />
                  <select
                    className="h-11 rounded-xl border border-[#171717/40] bg-white px-2 text-xs"
                    value={vShape}
                    onChange={(e) => setVShape(e.target.value as TagShape)}
                  >
                    {ALL_SHAPES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                  <div className="flex gap-2">
                    <Input
                      type="number"
                      min={0}
                      placeholder="Extra ₹"
                      value={vExtra}
                      onChange={(e) => setVExtra(e.target.value)}
                    />
                    <Button
                      size="sm"
                      isLoading={addVariantMutation.isPending}
                      onClick={() => addVariantMutation.mutate(d.id)}
                    >
                      Add
                    </Button>
                  </div>
                </div>
              )}
            </Card>
          ))}
        </div>
      )}
    </div>
  )
}
