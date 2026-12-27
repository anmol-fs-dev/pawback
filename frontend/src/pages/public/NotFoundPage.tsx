import { Link } from 'react-router-dom'
import { Compass } from 'lucide-react'
import { Button, Card } from '@/components/ui'

export function NotFoundPage() {
  return (
    <div className="flex min-h-[70vh] items-center justify-center p-6">
      <Card className="max-w-md p-8 text-center">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-[#FFD000/35] text-[#164E41]">
          <Compass className="h-6 w-6" aria-hidden="true" />
        </div>
        <h1 className="text-2xl font-extrabold text-[#171717]">Page not found</h1>
        <p className="mt-2 text-sm text-[#524E45]">
          The page you are looking for doesn’t exist or may have moved.
        </p>
        <Link to="/" className="mt-6 inline-block">
          <Button>Back to Home</Button>
        </Link>
      </Card>
    </div>
  )
}
