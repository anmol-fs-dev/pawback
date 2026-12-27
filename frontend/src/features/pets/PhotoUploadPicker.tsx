import { useEffect, useRef, useState } from 'react'
import { Camera, Upload, X } from 'lucide-react'
import { Button } from '@/components/ui'

interface PhotoUploadPickerProps {
  existingUrl?: string | null
  selectedFile: File | null
  onFileChange: (file: File | null) => void
  error?: string | null
  disabled?: boolean
  compact?: boolean
}

const MAX_SIZE_BYTES = 5 * 1024 * 1024
const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp']

export function PhotoUploadPicker({
  existingUrl,
  selectedFile,
  onFileChange,
  error,
  disabled = false,
  compact = false,
}: PhotoUploadPickerProps) {
  const inputRef = useRef<HTMLInputElement>(null)
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const [localError, setLocalError] = useState<string | null>(null)

  useEffect(() => {
    if (!selectedFile) {
      setPreviewUrl(null)
      return
    }
    const url = URL.createObjectURL(selectedFile)
    setPreviewUrl(url)
    return () => URL.revokeObjectURL(url)
  }, [selectedFile])

  const handleSelect = (file: File | undefined) => {
    setLocalError(null)
    if (!file) return
    if (!ALLOWED_TYPES.includes(file.type)) {
      setLocalError('Please choose a JPEG, PNG, or WebP photograph.')
      return
    }
    if (file.size > MAX_SIZE_BYTES) {
      setLocalError('Image must be 5 MB or smaller.')
      return
    }
    onFileChange(file)
  }

  const displayUrl = previewUrl || existingUrl || null
  const shownError = localError || error

  return (
    <div className="space-y-2">
      <div
        className={`flex flex-col items-center gap-4 rounded-2xl border border-dashed p-5 transition-colors sm:flex-row ${
          shownError
            ? 'border-[#C91C18] bg-[#FCE5E4]/30'
            : 'border-[#171717/40] bg-[#F3EBD8]/70 hover:border-[#0868C5]'
        }`}
      >
        <div
          className={`relative flex shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-[#171717/20] bg-white ${
            compact ? 'h-20 w-20' : 'h-28 w-28'
          }`}
        >
          {displayUrl ? (
            <img
              src={displayUrl}
              alt="Pet photo preview"
              className="h-full w-full object-cover"
            />
          ) : (
            <Camera className="h-8 w-8 text-[#524E45]/60" aria-hidden="true" />
          )}
        </div>

        <div className="flex-1 text-center sm:text-left">
          <p className="text-sm font-semibold text-[#171717]">
            {displayUrl ? 'Update pet photograph' : 'Upload a clear pet photograph'}
          </p>
          <p className="mt-1 text-xs text-[#524E45]">
            JPEG, PNG, or WebP up to 5 MB. Automatically optimized to WebP with EXIF/GPS metadata
            stripped before saving to Supabase Storage.
          </p>
          <div className="mt-3 flex flex-wrap justify-center gap-2 sm:justify-start">
            <input
              ref={inputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="hidden"
              disabled={disabled}
              onChange={(e) => {
                handleSelect(e.target.files?.[0])
                e.target.value = ''
              }}
            />
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={disabled}
              onClick={() => inputRef.current?.click()}
            >
              <Upload className="h-4 w-4" aria-hidden="true" />
              {selectedFile ? 'Choose different photo' : 'Select Photo'}
            </Button>
            {selectedFile && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={disabled}
                onClick={() => {
                  setLocalError(null)
                  onFileChange(null)
                }}
              >
                <X className="h-4 w-4" aria-hidden="true" />
                Remove
              </Button>
            )}
          </div>
          {selectedFile && (
            <p className="mt-1.5 text-xs font-medium text-[#0868C5]">{selectedFile.name}</p>
          )}
        </div>
      </div>
      {shownError && <p className="text-xs font-medium text-[#C91C18]">{shownError}</p>}
    </div>
  )
}
