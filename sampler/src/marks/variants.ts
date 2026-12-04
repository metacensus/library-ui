/** The variants and grounds every mark is shown in, and the props line they give. */
export const VARIANTS = ['auto', 'solid', 'reversed'] as const
export const GROUNDS = ['light', 'dark', 'brand'] as const
export const variantProp = `variant: ${VARIANTS.map((v) => `'${v}'`).join(' | ')}`
