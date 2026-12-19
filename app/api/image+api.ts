import { optimizeDisplayImage } from '~/lib/media/image-optimizer'

export async function GET(request: Request) {
  return optimizeDisplayImage(request)
}

export async function HEAD(request: Request) {
  const response = await optimizeDisplayImage(request)
  return new Response(null, {
    status: response.status,
    headers: response.headers,
  })
}
