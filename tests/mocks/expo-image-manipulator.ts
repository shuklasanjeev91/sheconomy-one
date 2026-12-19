export const SaveFormat = { JPEG: 'jpeg', PNG: 'png', WEBP: 'webp' }

export async function manipulateAsync(uri: string) {
  return { uri, width: 1, height: 1 }
}

export default { manipulateAsync, SaveFormat }
