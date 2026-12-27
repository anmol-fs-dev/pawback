import React from 'react'
import { AlertTriangle, RefreshCw } from 'lucide-react'
import { Button, Card } from '@/components/ui'

interface ErrorBoundaryState {
  hasError: boolean
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = { hasError: false }

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true }
  }

  componentDidCatch(error: Error) {
    console.error('Unhandled UI error:', error)
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-[#F3EBD8] p-6">
          <Card className="max-w-md p-8 text-center">
            <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-[#FCE5E4] text-[#C91C18]">
              <AlertTriangle className="h-6 w-6" aria-hidden="true" />
            </div>
            <h1 className="text-xl font-bold text-[#171717]">Something went wrong</h1>
            <p className="mt-2 text-sm text-[#524E45]">
              An unexpected display error occurred. Please reload the page to continue.
            </p>
            <Button className="mt-6" onClick={() => window.location.reload()}>
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              Reload page
            </Button>
          </Card>
        </div>
      )
    }
    return this.props.children
  }
}
