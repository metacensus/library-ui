/** A table's fields' names for display, in their order: each without a
 *  leading `<table>.` where something remains after it, unless that would read
 *  as another field's display name or another field's whole name, where it
 *  keeps its whole name. A name led by another table's name is unchanged. */
export function fieldDisplayNames(
  table: string,
  fields: readonly string[],
): string[] {
  const prefix = `${table}.`
  const names = fields.map((field) => ({
    field,
    stripped:
      field.length > prefix.length && field.startsWith(prefix)
        ? field.slice(prefix.length)
        : field,
  }))
  return names.map(({ field, stripped }, i) =>
    names.some(
      (other, j) =>
        j !== i && (other.stripped === stripped || other.field === stripped),
    )
      ? field
      : stripped,
  )
}
