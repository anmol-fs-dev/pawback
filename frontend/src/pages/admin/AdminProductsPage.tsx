import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Plus } from 'lucide-react'
import { Alert, Badge, Button, Card, Input, Label } from '@/components/ui'
import { ErrorState, LoadingState } from '@/components/common/StateViews'
import { adminApi } from '@/features/admin/adminApi'
import { useAuth } from '@/features/auth/AuthContext'
import { formatINR, type Product } from '@/types/admin'
import { ApiError } from '@/types/auth'

export function AdminProductsPage() {
  const { user } = useAuth()
  const qc = useQueryClient()
  const isAdmin = user?.role === 'ADMIN'

  const [showCreate, setShowCreate] = useState(false)
  const [slug, setSlug] = useState('')
  const [name, setName] = useState('')
  const [material, setMaterial] = useState('')
  const [priceInr, setPriceInr] = useState('199')
  const [stock, setStock] = useState('100')
  const [description, setDescription] = useState('')
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const { data: products, isLoading, isError, refetch } = useQuery({
    queryKey: ['admin-products'],
    queryFn: () => adminApi.listProducts(),
  })

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ['admin-products'] })
    qc.invalidateQueries({ queryKey: ['public-products'] })
    qc.invalidateQueries({ queryKey: ['admin-dashboard'] })
  }

  const createMutation = useMutation({
    mutationFn: () =>
      adminApi.createProduct({
        slug: slug.trim().toLowerCase(),
        name: name.trim(),
        material: material.trim(),
        description: description.trim(),
        price_paise: Math.round(Number(priceInr) * 100),
        stock_quantity: Number(stock) || 0,
        is_active: true,
        display_order: (products?.length ?? 0) + 1,
      }),
    onSuccess: () => {
      setShowCreate(false)
      setSlug('')
      setName('')
      setMaterial('')
      setDescription('')
      setErrorMsg(null)
      invalidate()
    },
    onError: (err) => setErrorMsg(err instanceof ApiError ? err.message : 'Unable to create product.'),
  })

  const toggleMutation = useMutation({
    mutationFn: (product: Product) =>
      adminApi.updateProduct(product.id, { is_active: !product.is_active }),
    onSuccess: invalidate,
    onError: (err) => setErrorMsg(err instanceof ApiError ? err.message : 'Unable to update product.'),
  })

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-[#171717]">Products Catalogue</h1>
          <p className="mt-1 text-sm text-[#524E45]">
            Prices are stored in paise and displayed in INR. Payment checkout is deferred.
          </p>
        </div>
        {isAdmin && (
          <Button size="sm" onClick={() => setShowCreate((v) => !v)}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            Add Product
          </Button>
        )}
      </div>

      {errorMsg && <Alert variant="error">{errorMsg}</Alert>}

      {showCreate && isAdmin && (
        <Card className="p-6 space-y-4">
          <h2 className="text-base font-bold text-[#171717]">New QR Tag Product</h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <div className="space-y-1">
              <Label htmlFor="p-name">Name</Label>
              <Input id="p-name" value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="p-slug">Slug (lowercase-hyphens)</Label>
              <Input
                id="p-slug"
                placeholder="brass-engraved-tag"
                value={slug}
                onChange={(e) => setSlug(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="p-mat">Material</Label>
              <Input id="p-mat" value={material} onChange={(e) => setMaterial(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="p-price">Price (INR)</Label>
              <Input
                id="p-price"
                type="number"
                min={0}
                value={priceInr}
                onChange={(e) => setPriceInr(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="p-stock">Stock quantity</Label>
              <Input
                id="p-stock"
                type="number"
                min={0}
                value={stock}
                onChange={(e) => setStock(e.target.value)}
              />
            </div>
          </div>
          <div className="space-y-1">
            <Label htmlFor="p-desc">Description</Label>
            <textarea
              id="p-desc"
              rows={2}
              className="w-full rounded-xl border border-[#171717/40] bg-white px-3.5 py-2 text-sm"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>
          <div className="flex gap-2">
            <Button
              size="sm"
              isLoading={createMutation.isPending}
              onClick={() => createMutation.mutate()}
            >
              Create Product
            </Button>
            <Button variant="ghost" size="sm" onClick={() => setShowCreate(false)}>
              Cancel
            </Button>
          </div>
        </Card>
      )}

      {isLoading && <LoadingState label="Loading products…" />}
      {isError && <ErrorState message="Could not load products." onRetry={() => refetch()} />}

      {products && (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#171717/20] bg-[#F3EBD8] text-xs font-semibold uppercase tracking-wider text-[#524E45]">
                <tr>
                  <th className="px-5 py-3.5">Product</th>
                  <th className="px-5 py-3.5">Material</th>
                  <th className="px-5 py-3.5">Price</th>
                  <th className="px-5 py-3.5">Stock</th>
                  <th className="px-5 py-3.5">Status</th>
                  {isAdmin && <th className="px-5 py-3.5 text-right">Action</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#171717/20]">
                {products.map((product) => (
                  <tr key={product.id} className="hover:bg-[#F3EBD8]/60">
                    <td className="px-5 py-3.5">
                      <p className="font-semibold text-[#171717]">{product.name}</p>
                      <p className="font-mono text-[11px] text-[#524E45]">{product.slug}</p>
                    </td>
                    <td className="px-5 py-3.5 text-[#524E45]">{product.material}</td>
                    <td className="px-5 py-3.5 font-semibold text-[#164E41]">
                      {formatINR(product.price_paise)}
                    </td>
                    <td className="px-5 py-3.5 text-[#524E45]">{product.stock_quantity}</td>
                    <td className="px-5 py-3.5">
                      <Badge variant={product.is_active ? 'success' : 'neutral'}>
                        {product.is_active ? 'Active' : 'Hidden'}
                      </Badge>
                    </td>
                    {isAdmin && (
                      <td className="px-5 py-3.5 text-right">
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={toggleMutation.isPending}
                          onClick={() => toggleMutation.mutate(product)}
                        >
                          {product.is_active ? 'Hide' : 'Activate'}
                        </Button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  )
}
