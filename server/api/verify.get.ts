import { defineHandler, defineRouteMeta } from 'nitro'
import { createError } from 'nitro/h3'

import { getRuntimeConfig } from '../config/runtime'
import { isCloudflareAccessConfigured } from '../utils/cloudflare-access'
import { isAdmin } from '../utils/ownership'

defineRouteMeta({
  openAPI: {
    description: 'Verify the current authentication method',
    responses: {
      200: {
        description: 'The authentication credentials are valid',
      },
      default: {
        description: 'The authentication credentials are invalid',
      },
    },
  },
})

export default defineHandler((event) => {
  const authMethod: unknown = event.context.authMethod
  const userID: unknown = event.context.userID
  const userEmail: unknown = event.context.userEmail
  if (
    (authMethod !== 'site-token' &&
      authMethod !== 'access-user' &&
      authMethod !== 'access-service') ||
    typeof userID !== 'string' ||
    !userID ||
    typeof userEmail !== 'string' ||
    !userEmail
  ) {
    throw createError({
      status: 401,
      statusText: 'Unauthorized',
    })
  }

  const { cfAccessTeamDomain, cfAccessAud, disableOg, redirectWithQuery } = getRuntimeConfig(event)

  return {
    name: 'Sink',
    url: 'https://sink.cool',
    authMethod,
    userID,
    userEmail,
    accessEnabled: isCloudflareAccessConfigured(cfAccessTeamDomain, cfAccessAud),
    isAdmin: isAdmin(event),
    disableOg: Boolean(disableOg),
    redirectWithQuery: Boolean(redirectWithQuery),
  }
})
