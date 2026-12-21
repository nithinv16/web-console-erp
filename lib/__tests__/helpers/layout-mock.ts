/**
 * jsdom does no layout: offsetWidth/offsetHeight are always 0 and getBoundingClientRect()
 * returns an empty rect, so code that treats "zero size" as "not rendered" sees every
 * element as invisible.
 *
 * `installLayoutMock()` gives every connected element a fixed box unless it, or an
 * ancestor, is not rendered (display:none, the `hidden` attribute, or detached from the
 * document). Elements can override the size with `data-test-width` / `data-test-height`.
 * Call it in beforeAll/beforeEach and call the returned function (or
 * `uninstallLayoutMock()`) to restore jsdom's behaviour.
 */

const DEFAULT_SIZE = { width: 100, height: 20 }

function isRendered(el: Element): boolean {
  if (!el.isConnected) return false
  let current: Element | null = el
  while (current) {
    if ((current as HTMLElement).hidden) return false
    const style = current.ownerDocument?.defaultView?.getComputedStyle(current)
    if (style && style.display === 'none') return false
    current = current.parentElement
  }
  return true
}

function sizeOf(el: Element): { width: number; height: number } {
  if (!isRendered(el)) return { width: 0, height: 0 }
  const w = el.getAttribute('data-test-width')
  const h = el.getAttribute('data-test-height')
  return {
    width: w !== null ? Number(w) : DEFAULT_SIZE.width,
    height: h !== null ? Number(h) : DEFAULT_SIZE.height,
  }
}

type Restore = () => void
let activeRestore: Restore | null = null

export function installLayoutMock(): Restore {
  if (activeRestore) return activeRestore
  const proto = HTMLElement.prototype
  const elementProto = Element.prototype
  const saved = {
    offsetWidth: Object.getOwnPropertyDescriptor(proto, 'offsetWidth'),
    offsetHeight: Object.getOwnPropertyDescriptor(proto, 'offsetHeight'),
    getBoundingClientRect: Object.getOwnPropertyDescriptor(elementProto, 'getBoundingClientRect'),
    getClientRects: Object.getOwnPropertyDescriptor(elementProto, 'getClientRects'),
  }

  Object.defineProperty(proto, 'offsetWidth', {
    configurable: true,
    get(this: HTMLElement) { return sizeOf(this).width },
  })
  Object.defineProperty(proto, 'offsetHeight', {
    configurable: true,
    get(this: HTMLElement) { return sizeOf(this).height },
  })
  Object.defineProperty(elementProto, 'getBoundingClientRect', {
    configurable: true,
    writable: true,
    value(this: Element) {
      const { width, height } = sizeOf(this)
      return { x: 0, y: 0, top: 0, left: 0, right: width, bottom: height, width, height, toJSON() { return this } }
    },
  })
  Object.defineProperty(elementProto, 'getClientRects', {
    configurable: true,
    writable: true,
    value(this: Element) {
      const { width, height } = sizeOf(this)
      const rects = width || height ? [(this as Element).getBoundingClientRect()] : []
      return Object.assign(rects, { item: (i: number) => rects[i] ?? null })
    },
  })

  activeRestore = () => {
    for (const [key, desc] of Object.entries(saved)) {
      const target = key.startsWith('offset') ? proto : elementProto
      if (desc) Object.defineProperty(target, key, desc)
      else delete (target as any)[key]
    }
    activeRestore = null
  }
  return activeRestore
}

export function uninstallLayoutMock(): void {
  activeRestore?.()
}
