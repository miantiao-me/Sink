import { defineMiddleware } from 'nitro'
import { createError, getHeader, getRequestURL } from 'nitro/h3'

import { getRuntimeConfig } from '../config/runtime'
import {
  isCloudflareAccessRequestAllowed,
  mapCloudflareAccessIdentity,
  verifyCloudflareAccess,
} from '../utils/cloudflare-access'
import { timingSafeStringEqual } from '../utils/link-password'
import { isAdmin } from '../utils/ownership'

const ADMIN_ONLY_ROUTES = /^\/api\/(?:backup|link\/migration\/run|link\/owner|link\/owners)\/?$/

export default defineMiddleware(async (event) => {
  const pathname = event.url.pathname
  if (!pathname.startsWith('/api/')) return

  // Public read-only runtime configuration endpoint for the SPA frontend.
  if ((event.req.method === 'GET' || event.req.method === 'HEAD') && pathname === '/api/config')
    return

  const token = getHeader(event, 'Authorization')?.replace(/^Bearer\s+/, '')
  const expectedToken = getRuntimeConfig(event).siteToken
  if (token && expectedToken && (await timingSafeStringEqual(token, expectedToken))) {
    event.context.authMethod = 'site-token'
    event.context.userID = 'root'
    event.context.userEmail = `root@${getRequestURL(event).hostname}`
    return
  }

  const accessIdentity = await verifyCloudflareAccess(event)
  if (accessIdentity) {
    if (isCloudflareAccessRequestAllowed(event)) {
      Object.assign(
        event.context,
        mapCloudflareAccessIdentity(accessIdentity, getRequestURL(event).hostname),
      )
      if (ADMIN_ONLY_ROUTES.test(pathname) && !isAdmin(event)) {
        throw createError({
          status: 403,
          statusText: 'Forbidden',
        })
      }
      return
    }

    throw createError({
      status: 403,
      statusText: 'Forbidden',
    })
  }

  throw createError({
    status: 401,
    statusText: token && token.length < 8 ? 'Token is too short' : 'Unauthorized',
    headers: { 'WWW-Authenticate': 'Bearer' },
  })
})
