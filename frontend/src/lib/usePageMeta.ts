import { useEffect } from 'react'

export function usePageMeta(title: string, description: string) {
  useEffect(() => {
    const prevTitle = document.title
    document.title = title

    let meta = document.querySelector<HTMLMetaElement>('meta[name="description"]')
    const created = !meta
    const prevDesc = meta?.getAttribute('content') ?? ''
    if (!meta) {
      meta = document.createElement('meta')
      meta.setAttribute('name', 'description')
      document.head.appendChild(meta)
    }
    meta.setAttribute('content', description)

    return () => {
      document.title = prevTitle
      if (created && meta?.parentNode) {
        meta.parentNode.removeChild(meta)
      } else if (meta) {
        meta.setAttribute('content', prevDesc)
      }
    }
  }, [title, description])
}
