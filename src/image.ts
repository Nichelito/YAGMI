// Pictures are kept inside the app, so they are made small first. That also makes them work offline.
const WIDEST = 1600, HEAVIEST = 350_000, GIF_LIMIT = 3_000_000

const read = (b: Blob) => new Promise<string>((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result as string); r.onerror = () => no(r.error); r.readAsDataURL(b) })
/** Shrinks a picture to a light JPG. A small animated GIF is kept as it is. */
export async function shrink(file: Blob): Promise<string> {
  if (!file.type.startsWith('image/')) throw new Error('This is not a picture. Use a JPG, PNG or GIF.')
  if (file.type === 'image/gif' && file.size <= GIF_LIMIT) return read(file)
  let picture: ImageBitmap
  try { picture = await createImageBitmap(file) } catch { throw new Error('This picture could not be read. Try a JPG or PNG.') }
  const canvas = document.createElement('canvas'), paint = canvas.getContext('2d')!
  let scale = Math.min(1, WIDEST / Math.max(picture.width, picture.height)), quality = 0.82
  for (;;) {
    canvas.width = Math.max(1, Math.round(picture.width * scale)); canvas.height = Math.max(1, Math.round(picture.height * scale))
    paint.fillStyle = '#fff'; paint.fillRect(0, 0, canvas.width, canvas.height)
    paint.drawImage(picture, 0, 0, canvas.width, canvas.height)
    const out = await new Promise<Blob | null>(ok => canvas.toBlob(ok, 'image/jpeg', quality))
    if (!out) throw new Error('This picture could not be made smaller.')
    if (out.size <= HEAVIEST || quality < 0.5) return read(out)
    quality -= 0.12; scale *= 0.88
  }
}
/** Downloads a picture from a web address. Many sites don't let other pages do that. */
export async function download(address: string): Promise<string> {
  let url: URL
  try { url = new URL(address.trim()) } catch { throw new Error('This is not a web address.') }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') throw new Error('This is not a web address.')
  const blocked = new Error('That site does not let other pages download its pictures. Right-click the picture there, choose “Copy image”, then paste it here with Ctrl+V.')
  let blob: Blob
  try {
    const answer = await fetch(url, { mode: 'cors', credentials: 'omit', referrerPolicy: 'no-referrer' })
    if (!answer.ok) throw blocked
    blob = await answer.blob()
  } catch { throw blocked }
  return shrink(blob)
}
