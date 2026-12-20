import { createFileRoute } from '@tanstack/react-router'
import { auth } from '#/lib/auth'
import { handleAuthRequest } from '#/lib/auth-errors'

export const Route = createFileRoute('/api/auth/$')({
  server: {
    handlers: {
      GET: ({ request }) => handleAuthRequest(auth.handler, request),
      POST: ({ request }) => handleAuthRequest(auth.handler, request),
    },
  },
})
