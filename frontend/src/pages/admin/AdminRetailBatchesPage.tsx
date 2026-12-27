import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { AlertTriangle, Boxes, Download, Store } from 'lucide-react'
import { Alert, Badge, Button, Card, Input, Label } from '@/components/ui'
import { ErrorState, LoadingState } from '@/components/common/StateViews'
import { activationApi } from '@/features/activation/activationApi'
import { useAuth } from '@/features/auth/AuthContext'
import { triggerBlobDownload } from '@/features/qr/qrApi'
import { studioApi } from '@/features/studio/studioApi'
import { ApiError } from '@/types/auth'
import { formatDateTime } from '@/lib/utils'

export function AdminRetailBatchesPage() {
  const { user } = useAuth()
  const qc = useQueryClient()
  const isAdmin = user?.role === 'ADMIN'

  const [batchName, setBatchName] = useState('')
  const [productId, setProductId] = useState('')
  const [designId, setDesignId] = useState('')
  const [quantity, setQuantity] = useState(20)
  const [salesChannel, setSalesChannel] = useState<'RETAIL' | 'PARTNER'>('RETAIL')
  const [allocatedPartner, setAllocatedPartner] = useState('')
  const [internalNotes, setInternalNotes] = useState('')

  const [allocBatchId, setAllocBatchId] = useState<string | null>(null)
  const [allocPartner, setAllocPartner] = useState('')
  const [allocNotes, setAllocNotes] = useState('')

  const [feedback, setFeedback] = useState<string | null>(null)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const { data: batches, isLoading, isError, refetch } = useQuery({
    queryKey: ['admin-retail-batches'],
    queryFn: () => activationApi.adminListBatches(),
  })

  const { data: categories } = useQuery({
    queryKey: ['tag-categories'],
    queryFn: () => studioApi.listCategories(),
  })

  const { data: designs } = useQuery({
    queryKey: ['tag-designs', 'admin-batches'],
    queryFn: () => studioApi.listDesigns(),
  })

  const filteredDesigns = (designs ?? []).filter((d) => !productId || d.product_id === productId)

  const generateMutation = useMutation({
    mutationFn: () =>
      activationApi.adminGenerateBatchZip({
        batch_name: batchName.trim(),
        product_id: productId || categories?.[0]?.product_id || '',
        design_id: designId || null,
        quantity,
        sales_channel: salesChannel,
        allocated_partner: allocatedPartner.trim() || undefined,
        internal_notes: internalNotes.trim() || undefined,
      }),
    onSuccess: ({ blob, filename }) => {
      triggerBlobDownload(blob, filename)
      setErrorMsg(null)
      setFeedback(
        `Batch generated and downloaded as ${filename}. Print and securely archive this ZIP now — plaintext claim codes are NEVER stored or re-exportable.`,
      )
      setBatchName('')
      setAllocatedPartner('')
      setInternalNotes('')
      qc.invalidateQueries({ queryKey: ['admin-retail-batches'] })
      qc.invalidateQueries({ queryKey: ['admin-qr-inventory'] })
    },
    onError: (err) => {
      setFeedback(null)
      setErrorMsg(err instanceof ApiError ? err.message : 'Unable to generate retail batch.')
    },
  })

  const allocateMutation = useMutation({
    mutationFn: () =>
      activationApi.adminAllocateBatch(allocBatchId!, {
        allocated_partner: allocPartner.trim(),
        internal_notes: allocNotes.trim() || undefined,
      }),
    onSuccess: (updated) => {
      setErrorMsg(null)
      setFeedback(`Allocated batch ${updated.batch_code} to ${updated.allocated_partner}.`)
      setAllocBatchId(null)
      setAllocPartner('')
      setAllocNotes('')
      qc.invalidateQueries({ queryKey: ['admin-retail-batches'] })
      qc.invalidateQueries({ queryKey: ['admin-qr-inventory'] })
    },
    onError: (err) => {
      setFeedback(null)
      setErrorMsg(err instanceof ApiError ? err.message : 'Unable to allocate batch.')
    },
  })

  const handleGenerate = (e: React.FormEvent) => {
    e.preventDefault()
    setErrorMsg(null)
    setFeedback(null)
    const resolvedProductId = productId || categories?.[0]?.product_id
    if (!batchName.trim() || !resolvedProductId) {
      setErrorMsg('Please enter a batch name and select a product material.')
      return
    }
    generateMutation.mutate()
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-editorial text-3xl uppercase text-[#171717]">Retail Batches</h1>
        <p className="mt-1 text-sm text-[#524E45]">
          Generate pre-minted offline retail/vet/rescue batches and download one-time print packs
          (Level-H QR SVGs with public URL only + CSV manifest + printable tamper-evident cards).
        </p>
      </div>

      {feedback && <Alert variant="success">{feedback}</Alert>}
      {errorMsg && <Alert variant="error">{errorMsg}</Alert>}

      {isAdmin && (
        <Card className="p-6 space-y-5">
          <div className="flex items-start gap-3 rounded-2xl border-2 border-[#C91C18] bg-[#FCE5E4] p-4 text-xs text-[#8C1310]">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
            <div>
              <strong>One-Time Secret Export:</strong> Plaintext claim codes are generated in memory
              and emitted <strong>only once</strong> inside the downloaded ZIP file. Pawback stores
              only keyed HMAC-SHA256 hashes — apply tamper-evident scratch/peel labels before retail
              distribution.
            </div>
          </div>

          <form onSubmit={handleGenerate} className="space-y-4">
            <div className="grid gap-4 md:grid-cols-3">
              <div className="space-y-1.5">
                <Label htmlFor="batch-name">Batch Name *</Label>
                <Input
                  id="batch-name"
                  placeholder="e.g. Indiranagar Pet Store Q1"
                  value={batchName}
                  onChange={(e) => setBatchName(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="batch-product">Product Material *</Label>
                <select
                  id="batch-product"
                  className="flex h-11 w-full rounded-xl border border-[#171717]/40 bg-white px-3 text-sm"
                  value={productId || categories?.[0]?.product_id || ''}
                  onChange={(e) => {
                    setProductId(e.target.value)
                    setDesignId('')
                  }}
                >
                  {categories?.map((c) => (
                    <option key={c.product_id} value={c.product_id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="batch-design">Design Template (optional)</Label>
                <select
                  id="batch-design"
                  className="flex h-11 w-full rounded-xl border border-[#171717]/40 bg-white px-3 text-sm"
                  value={designId}
                  onChange={(e) => setDesignId(e.target.value)}
                >
                  <option value="">Any design in material</option>
                  {filteredDesigns.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid gap-4 md:grid-cols-4">
              <div className="space-y-1.5">
                <Label htmlFor="batch-qty">Quantity (1–500) *</Label>
                <Input
                  id="batch-qty"
                  type="number"
                  min={1}
                  max={500}
                  value={quantity}
                  onChange={(e) => setQuantity(Math.min(500, Math.max(1, Number(e.target.value) || 1)))}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="batch-channel">Channel</Label>
                <select
                  id="batch-channel"
                  className="flex h-11 w-full rounded-xl border border-[#171717]/40 bg-white px-3 text-sm"
                  value={salesChannel}
                  onChange={(e) => setSalesChannel(e.target.value as 'RETAIL' | 'PARTNER')}
                >
                  <option value="RETAIL">Retail Store</option>
                  <option value="PARTNER">Vet / Groomer / Rescue</option>
                </select>
              </div>
              <div className="space-y-1.5 md:col-span-2">
                <Label htmlFor="batch-partner">Allocate to Partner Immediately (optional)</Label>
                <Input
                  id="batch-partner"
                  placeholder="Leave blank to keep AVAILABLE in warehouse"
                  value={allocatedPartner}
                  onChange={(e) => setAllocatedPartner(e.target.value)}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="batch-notes">Internal Notes</Label>
              <Input
                id="batch-notes"
                placeholder="Printing vendor, carton ID, or store contact"
                value={internalNotes}
                onChange={(e) => setInternalNotes(e.target.value)}
              />
            </div>

            <Button type="submit" size="lg" isLoading={generateMutation.isPending}>
              <Download className="h-4 w-4" aria-hidden="true" />
              Generate Batch &amp; Download One-Time ZIP
            </Button>
          </form>
        </Card>
      )}

      {allocBatchId && (
        <Card className="border-2 border-[#164E41] p-5 space-y-4">
          <h2 className="font-display text-lg font-extrabold text-[#171717]">
            Allocate Batch to Retail / Vet Partner
          </h2>
          <p className="text-xs text-[#524E45]">
            Moves AVAILABLE unclaimed tags in this batch to ALLOCATED without marking them SOLD.
          </p>
          <div className="grid gap-3 md:grid-cols-2">
            <div className="space-y-1">
              <Label htmlFor="alloc-partner">Partner Name *</Label>
              <Input
                id="alloc-partner"
                placeholder="e.g. Paws & Claws Vet Clinic"
                value={allocPartner}
                onChange={(e) => setAllocPartner(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="alloc-notes">Notes</Label>
              <Input
                id="alloc-notes"
                value={allocNotes}
                onChange={(e) => setAllocNotes(e.target.value)}
              />
            </div>
          </div>
          <div className="flex gap-2">
            <Button
              size="sm"
              isLoading={allocateMutation.isPending}
              disabled={allocPartner.trim().length < 2}
              onClick={() => allocateMutation.mutate()}
            >
              Confirm Allocation
            </Button>
            <Button variant="ghost" size="sm" onClick={() => setAllocBatchId(null)}>
              Cancel
            </Button>
          </div>
        </Card>
      )}

      {isLoading ? (
        <LoadingState label="Loading retail batches…" />
      ) : isError || !batches ? (
        <ErrorState message="Could not load retail batches." onRetry={() => refetch()} />
      ) : (
        <Card className="overflow-x-auto">
          <table className="w-full min-w-[780px] text-left text-xs">
            <thead className="border-b-2 border-[#171717] bg-[#FFD000]/40 uppercase tracking-wider text-[#171717]">
              <tr>
                <th className="px-4 py-3">Batch</th>
                <th className="px-4 py-3">Product / Design</th>
                <th className="px-4 py-3">Status / Partner</th>
                <th className="px-4 py-3">Unclaimed</th>
                <th className="px-4 py-3">Active</th>
                <th className="px-4 py-3">Allocated / Sold</th>
                <th className="px-4 py-3">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#171717]/10">
              {batches.map((b) => (
                <tr key={b.id} className="hover:bg-[#F3EBD8]/50">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-1.5 font-mono font-bold text-[#164E41]">
                      <Boxes className="h-3.5 w-3.5" aria-hidden="true" />
                      {b.batch_code}
                    </div>
                    <div className="font-semibold text-[#171717]">{b.batch_name}</div>
                    <div className="text-[11px] text-[#524E45]">{formatDateTime(b.created_at)}</div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="font-medium text-[#171717]">{b.product_name}</div>
                    <div className="text-[11px] text-[#524E45]">
                      {b.design_name ?? 'Any design'} • Qty {b.quantity}
                    </div>
                  </td>
                  <td className="px-4 py-3">
                    <Badge variant={b.batch_status === 'ALLOCATED' ? 'default' : 'neutral'}>
                      {b.batch_status}
                    </Badge>
                    <div className="mt-1 text-[11px] text-[#524E45]">
                      {b.allocated_partner ?? 'Warehouse (unallocated)'}
                    </div>
                  </td>
                  <td className="px-4 py-3 font-bold text-[#FF9900]">{b.unclaimed_count}</td>
                  <td className="px-4 py-3 font-bold text-[#164E41]">{b.active_count}</td>
                  <td className="px-4 py-3 text-[#171717]">
                    {b.allocated_count} alloc • {b.sold_count} sold
                  </td>
                  <td className="px-4 py-3">
                    {isAdmin && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          setAllocBatchId(b.id)
                          setAllocPartner(b.allocated_partner ?? '')
                          setAllocNotes(b.internal_notes ?? '')
                        }}
                      >
                        <Store className="h-3.5 w-3.5" aria-hidden="true" />
                        Allocate
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
              {batches.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-[#524E45]">
                    No retail batches generated yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </Card>
      )}
    </div>
  )
}
