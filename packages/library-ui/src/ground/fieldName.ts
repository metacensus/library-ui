/** A field's name for display: `field` without a leading `<table>.` where
 *  something remains after it. A name that is exactly `<table>.`, or that
 *  leads with another table's name, is returned unchanged. */
export function fieldDisplayName(table: string, field: string): string {
  const prefix = `${table}.`
  return field.length > prefix.length && field.startsWith(prefix)
    ? field.slice(prefix.length)
    : field
}
