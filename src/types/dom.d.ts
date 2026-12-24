// Cloudflare HTMLRewriter's global Element.append shadows the inherited DOM overload.
interface Element {
  append(node: Node): void
}
