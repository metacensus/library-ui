import { organizationJsonLdScript } from '../organization/serialize.js'

/** The organization's JSON-LD, as a script for the page's `<head>`. */
export function OrganizationJsonLd() {
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: organizationJsonLdScript() }}
    />
  )
}
