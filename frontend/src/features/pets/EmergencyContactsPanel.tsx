import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Phone, Plus, Trash2 } from 'lucide-react'
import { Alert, Badge, Button, Card, Input, Label } from '@/components/ui'
import { petsApi } from '@/features/pets/petsApi'
import { ApiError } from '@/types/auth'
import type { EmergencyContact } from '@/types/pet'

interface EmergencyContactsPanelProps {
  petId: string
  contacts: EmergencyContact[]
  disabled?: boolean
}

export function EmergencyContactsPanel({
  petId,
  contacts,
  disabled = false,
}: EmergencyContactsPanelProps) {
  const queryClient = useQueryClient()
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [priority, setPriority] = useState(contacts.length + 1)
  const [isPublic, setIsPublic] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [showForm, setShowForm] = useState(false)

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ['pet', petId] })
    queryClient.invalidateQueries({ queryKey: ['pets'] })
    queryClient.invalidateQueries({ queryKey: ['dashboard-summary'] })
  }

  const addMutation = useMutation({
    mutationFn: () =>
      petsApi.addContact(petId, {
        contact_name: name.trim(),
        phone: phone.trim(),
        priority: Number(priority) || 1,
        is_public: isPublic,
      }),
    onSuccess: () => {
      setName('')
      setPhone('')
      setPriority(contacts.length + 2)
      setIsPublic(false)
      setErrorMsg(null)
      setShowForm(false)
      invalidate()
    },
    onError: (err) => {
      setErrorMsg(err instanceof ApiError ? err.message : 'Unable to add emergency contact.')
    },
  })

  const togglePublicMutation = useMutation({
    mutationFn: (contact: EmergencyContact) =>
      petsApi.updateContact(petId, contact.id, { is_public: !contact.is_public }),
    onSuccess: invalidate,
    onError: (err) => {
      setErrorMsg(err instanceof ApiError ? err.message : 'Unable to update visibility.')
    },
  })

  const deleteMutation = useMutation({
    mutationFn: (contactId: string) => petsApi.deleteContact(petId, contactId),
    onSuccess: invalidate,
    onError: (err) => {
      setErrorMsg(err instanceof ApiError ? err.message : 'Unable to remove contact.')
    },
  })

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    setErrorMsg(null)
    if (name.trim().length < 2) {
      setErrorMsg('Contact name must be at least 2 characters.')
      return
    }
    if (phone.trim().length < 8) {
      setErrorMsg('Enter a valid mobile number.')
      return
    }
    addMutation.mutate()
  }

  return (
    <Card className="p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-[#171717]">Emergency Contacts</h2>
          <p className="mt-0.5 text-xs text-[#524E45]">
            Backup contacts ordered by priority. Public visibility defaults to off for privacy.
          </p>
        </div>
        {!disabled && !showForm && (
          <Button variant="outline" size="sm" onClick={() => setShowForm(true)}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            Add Contact
          </Button>
        )}
      </div>

      {errorMsg && (
        <Alert variant="error" className="mt-4">
          {errorMsg}
        </Alert>
      )}

      {showForm && !disabled && (
        <form
          onSubmit={handleSubmit}
          className="mt-4 space-y-3 rounded-xl border border-[#171717/20] bg-[#F3EBD8] p-4"
        >
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="space-y-1">
              <Label htmlFor="ec-name">Contact name</Label>
              <Input
                id="ec-name"
                placeholder="e.g. Priya Sharma"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="ec-phone">Phone number</Label>
              <Input
                id="ec-phone"
                type="tel"
                placeholder="+91 98765 43210"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="ec-priority">Priority (1 = highest)</Label>
              <Input
                id="ec-priority"
                type="number"
                min={1}
                max={20}
                value={priority}
                onChange={(e) => setPriority(Number(e.target.value))}
              />
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs text-[#524E45] cursor-pointer">
            <input
              type="checkbox"
              checked={isPublic}
              onChange={(e) => setIsPublic(e.target.checked)}
              className="h-4 w-4 rounded accent-[#164E41]"
            />
            Allow this backup contact to be shown on the public QR recovery page
          </label>

          <div className="flex gap-2">
            <Button type="submit" size="sm" isLoading={addMutation.isPending}>
              Save Contact
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                setShowForm(false)
                setErrorMsg(null)
              }}
            >
              Cancel
            </Button>
          </div>
        </form>
      )}

      {contacts.length === 0 ? (
        <p className="mt-4 rounded-xl border border-dashed border-[#171717/40] p-5 text-center text-sm text-[#524E45]">
          No emergency contacts added yet. Add a family member or trusted vet as backup.
        </p>
      ) : (
        <ul className="mt-4 divide-y divide-[#171717/20]">
          {contacts.map((contact) => (
            <li
              key={contact.id}
              className="flex flex-col justify-between gap-3 py-3.5 sm:flex-row sm:items-center"
            >
              <div className="flex items-start gap-3">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#FFD000/35] text-xs font-bold text-[#164E41]">
                  #{contact.priority}
                </span>
                <div>
                  <p className="text-sm font-semibold text-[#171717]">{contact.contact_name}</p>
                  <p className="mt-0.5 flex items-center gap-1.5 text-xs text-[#524E45]">
                    <Phone className="h-3 w-3" aria-hidden="true" />
                    {contact.phone}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={disabled || togglePublicMutation.isPending}
                  onClick={() => togglePublicMutation.mutate(contact)}
                  className="cursor-pointer disabled:cursor-not-allowed"
                  title="Click to toggle public visibility"
                >
                  <Badge variant={contact.is_public ? 'success' : 'neutral'}>
                    {contact.is_public ? 'Public' : 'Private'}
                  </Badge>
                </button>
                {!disabled && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    aria-label={`Remove ${contact.contact_name}`}
                    disabled={deleteMutation.isPending}
                    onClick={() => deleteMutation.mutate(contact.id)}
                  >
                    <Trash2 className="h-4 w-4 text-[#C91C18]" aria-hidden="true" />
                  </Button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}
