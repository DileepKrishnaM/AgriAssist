# Government Schemes backend (GS 1 and GS 2)

The module is an authenticated information catalog for Indian farmers. It stores scheme information and links to external application portals. It does not collect application information or fetch any submitted URLs. GS 2 supplies five unverified reference records for later review.

## Schema

| Fields | Rules |
| --- | --- |
| `name`, `slug`, `description` | Required. The slug is unique across all records, including soft-deleted records. Use lowercase letters, digits and single hyphens between words. |
| `shortName`, `shortDescription`, `department`, `helpline` | Optional text. |
| `governmentLevel`, `applicableStates` | `central` or `state`. A central scheme with `[]` is nationwide. A nonempty list limits either level to the listed jurisdictions. State schemes require at least one jurisdiction. Use the identifiers returned by the states endpoint, such as `IN-TS` for Telangana. |
| `category` | Required category identifier from the table below. |
| `benefits`, `eligibility`, `requiredDocuments`, `applicationProcess` | Lists of text. Application steps stay in the supplied order. |
| `officialWebsite`, `applicationUrl`, `sourceUrls` | The website is required. The application portal is optional. Use HTTP or HTTPS links without credentials and prefer HTTPS. Publication requires at least one source on a `.gov.in` or `.nic.in` host. |
| `applicationStartDate`, `applicationDeadline` | Optional. The deadline cannot precede the start. Admin input accepts `YYYY-MM-DD` in India Standard Time or an ISO timestamp with a timezone. A date-only start means the start of that day and a date-only deadline means the end of that day. Responses serialize dates as UTC timestamps. |
| `eligibilityRules` | Optional. Supported keys are `applicableStates`, `applicableCrops`, `minLandholdingHectares`, `maxLandholdingHectares`, `farmerCategories`, and `landOwnership`. Numeric bounds are nonnegative and ordered. Ownership accepts `owner`, `tenant`, `owner_or_tenant`, or `no_requirement`. Omitted criteria remain unknown. |
| `status`, `publishedAt`, `lastVerifiedAt`, `verifiedBy` | Status is `unverified` by default and can also be `active`, `inactive`, or `expired`. The timestamps and verifier record an explicit publication action. |
| `createdBy`, `updatedBy`, `deletedAt`, `createdAt`, `updatedAt` | Administrator references, soft-deletion timestamp and Mongoose timestamps. |

| Category identifier | Label |
| --- | --- |
| `income_support` | Income support |
| `crop_insurance` | Crop insurance |
| `agricultural_credit` | Agricultural credit |
| `subsidy` | Subsidy |
| `irrigation` | Irrigation |
| `equipment_machinery` | Equipment and machinery |
| `soil_health` | Soil health |
| `renewable_energy` | Renewable energy |
| `training_development` | Training and development |
| `other` | Other |

## Farmer API

All routes use the existing `Authorization: Bearer <token>` header. All successful responses include `success: true`.

| Method and path | Response fields |
| --- | --- |
| `GET /api/schemes` | `schemes` and `pagination` with `page`, `limit`, `total` and `totalPages` |
| `GET /api/schemes/categories` | `categories` as `{ id, label }` entries |
| `GET /api/schemes/states` | `states` as `{ id, label }` entries for all 36 jurisdictions |
| `GET /api/schemes/summary` | `summary` with `total`, `byCategory` and `byGovernmentLevel`. Includes zero counts and accepts the same filters as the list. |
| `GET /api/schemes/:id` | `scheme` for a valid, published MongoDB ObjectId |

List and summary filters are `search`, `category`, `governmentLevel` and `state`. A state selection includes nationwide central schemes and central or state schemes that list that jurisdiction. Search accepts up to 120 characters and matches whole terms across name, short name and description using MongoDB text search. Multiple terms use OR semantics. Punctuation is treated as a separator. There is no substring autocomplete.

List defaults to `page=1&limit=20&sort=name&order=asc`. Limit is capped at 100. Sort fields are `name`, `publishedAt`, `updatedAt` and `applicationDeadline`. An ObjectId tie-break keeps ordering stable for equal values. Missing deadlines sort first in ascending order. Empty results return an empty list with `total: 0` and `totalPages: 1`.

List, summary and detail expose only active, non-deleted schemes. Administrator IDs and deletion metadata are excluded. Active status means the catalog entry was published. It does not imply that applications are open, even when the deadline is absent. The listing remains visible after an application deadline until its catalog status changes.

Errors use `{ success: false, message }`. Invalid IDs or parameters return `400`. A valid but missing or unpublished scheme ID returns `404`.

## Management and verification

The administrative controller implements list, detail, create, partial update, verify and publish, status change, and soft delete. Admin list and detail include deleted records for review. Updates merge supplied eligibility-rule keys. Pass `null` to clear the rules, dates, or optional scalar fields, and `[]` to clear list fields.

Creation starts as `unverified`. The explicit verify action records the authenticated administrator and time and publishes the scheme. Any content change clears verification and publication metadata and returns the record to `unverified`. Changing status alone cannot move an unverified record directly to `active`. Unchanged, previously verified records may be returned to `active` from `inactive` or `expired`. Soft-deleted records are excluded from mutations. Duplicate slugs and concurrent write conflicts return `409`.

The official-source hostname check is a validation safeguard. The administrator still needs to review the supplied sources, confirm their relevance, and verify the scheme content. No verification dates or source records are populated automatically.

The existing application has an Admin role and Bearer authentication but no shared administrator authorization middleware. The admin handlers are unmounted and defensively require the authenticated database-backed Admin identity. Wiring the proposed `/api/admin/schemes` endpoints behind an established administrator route policy is a GS 5 dependency.

| Proposed admin route | Request and response |
| --- | --- |
| `GET /api/admin/schemes` | Same list parameters and response as the farmer list, with an optional `status` filter and full scheme records. |
| `GET /api/admin/schemes/:id` | Returns the full `scheme` record. |
| `POST /api/admin/schemes` | Accepts the schema's content fields and returns `201` with `scheme`. Status and audit fields are server-managed. |
| `PUT /api/admin/schemes/:id` | Accepts a partial object of content fields and returns the updated `scheme`. |
| `PATCH /api/admin/schemes/:id/status` | Accepts `{ status }` and returns the updated `scheme`. |
| `PATCH /api/admin/schemes/:id/verify` | No body required. Verifies and publishes, then returns the updated `scheme`. |
| `DELETE /api/admin/schemes/:id` | No body required. Returns the soft-deleted `scheme`. |

## MongoDB indexes and verification

The model declares a unique slug index, a text index over the three search fields, and compound indexes starting with `deletedAt` and `status`. The compound indexes cover name ordering, level and state applicability, category, and sorting by deadline, update time and publication time. The text index is required for requests with a search term. Ensure the declared indexes are provisioned before enabling search in an environment that disables Mongoose automatic index creation.

Automated checks use synthetic documents and stub database methods. Live MongoDB execution plans, index creation and HTTP integration have not been verified.

## GS 2 manual import

From `server`, run `node scripts/seedGovernmentSchemes.js --dry-run` to validate the JSON, normalized slug format, uniqueness, schema and source hosts offline. Omitting flags also validates offline. No URLs are fetched.

For manual import, supply `MONGO_URI` through the process environment for the intended database and run `node scripts/seedGovernmentSchemes.js --apply`. The script reads no configuration files for credentials. After validation it ensures a unique slug index, skips existing slugs including soft-deleted records, and inserts missing records individually. Index creation requires permission and unique existing slugs. Failures return a nonzero exit code and may leave successful inserts in place. Retry with the same slugs after resolving the failure.

PM-KISAN, PMFBY and KCC use the central empty state list. PMFBY coverage depends on notifications for crops, locations and seasons. Rythu Bharosa and Rythu Bima use Telangana (`IN-TS`). Rythu Bima provides life insurance and uses `other`. KCC and Rythu Bima use the supplied official references in the required website field. Application availability, amounts, detailed eligibility, documents, dates and application links remain unknown. All imports remain hidden from farmer reads pending GS 1 verification and publication.
