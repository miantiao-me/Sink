import { DeleteLinkSchema } from '#shared/schemas/link'

defineRouteMeta({
  openAPI: {
    description: 'Delete a short link',
    security: [{ bearerAuth: [] }],
    requestBody: {
      required: true,
      content: {
        'application/json': {
          schema: {
            type: 'object',
            required: ['slug'],
            properties: {
              slug: { type: 'string', description: 'The slug of the link to delete' },
              deleteAssets: { type: 'boolean', default: false, description: 'Also delete uploaded R2 images under this slug' },
            },
          },
        },
      },
    },
  },
})

export default eventHandler(async (event) => {
  assertLinkWritesAllowed(event, 'delete')
  const { slug, deleteAssets } = await readValidatedBody(event, DeleteLinkSchema.parse)
  await removeLink(event, slug, { deleteAssets })
})
