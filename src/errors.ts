export type ElysiumErrorOptions = ErrorOptions & {
  /** The file in the docs folder the problem is in, as its message names it. */
  path?: string
}

/** A problem in the site: a page, a template, a link or the config. */
export class ElysiumError extends Error {
  override name = 'ElysiumError'
  /**
   * The file in the docs folder the problem is in, such as `guide/setup.md`,
   * so a tool can point at it without reading the message.
   */
  readonly path: string | undefined

  constructor(message: string, options: ElysiumErrorOptions = {}) {
    const { path, ...rest } = options
    super(message, rest)
    this.path = path
  }
}
