export type PdfSource =
  | {
      url: string
      sha256: string
      /** `Authorization` only, which fetch drops at a cross-origin redirect. */
      headers?: () => HeadersInit | Promise<HeadersInit>
    }
  | {
      data: Uint8Array
      /** Hashed on open when absent. */
      sha256?: string
    }

/** Where a reader found an anchor in the file in hand. */
export type Landing = 'exact' | 'reanchored' | 'orphan'
